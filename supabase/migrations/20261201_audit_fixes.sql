-- 2026-12-01 · G-9, G-11..G-18 (BUG-AUDIT-2026-12-01).
-- Paste into the Supabase SQL editor once. Safe to run again. schema.sql already holds the same lines.

-- G-9: close both Assistant-to-Leader privilege escalation paths.
-- (a) set_member forbids any non-leader from setting role = 'admin' on anyone (including pending or self).
create or replace function public.set_member(p_user uuid, p_role text, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_m public.memberships; v_uid uuid := (select auth.uid()); v_was boolean; v_will boolean;
begin
  select * into v_m from public.memberships m where m.user_id = p_user;
  if not found or not public.church_admin_of(v_m.church_id) then raise exception 'church admins only' using errcode = '42501'; end if;
  -- hold the church row so two admins changing roles at the same moment cannot both pass the two-post check
  perform 1 from public.churches c where c.id = v_m.church_id for update;
  if p_role not in ('member', 'staff', 'admin') or p_status not in ('pending', 'approved') then raise exception 'Unknown role or status.'; end if;
  if p_status = 'approved' and not exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null) then
    raise exception 'This person has not confirmed their email yet.';
  end if;
  v_was := v_m.role = 'admin' and v_m.status = 'approved';
  v_will := p_role = 'admin' and p_status = 'approved';
  -- G-9: a non-leader (e.g. Assistant) may never set role = 'admin' on anyone (even pending or self), and may only
  -- touch an approved admin post when stepping themselves down to staff/member
  if not public.church_leader_of(v_m.church_id)
     and (p_role = 'admin' or (v_was is distinct from v_will and p_user <> v_uid)) then
    raise exception 'Only the Health Department Leader or the Expo admin can change the admin posts.' using errcode = '42501';
  end if;
  -- a third promotion (or approval) is refused until one steps down
  if v_will and not v_was
     and (select count(*) from public.memberships o where o.church_id = v_m.church_id and o.user_id <> p_user
          and o.role = 'admin' and o.status = 'approved') >= 2 then
    raise exception 'A church has two admin posts: the Health Department Leader and their Assistant. Both are filled — one must step down first.';
  end if;
  update public.memberships m set role = p_role, status = p_status where m.user_id = p_user;
end;
$$;
revoke all on function public.set_member(uuid, text, text) from public, anon;
grant execute on function public.set_member(uuid, text, text) to authenticated;

-- (b) staff_approve only ever approves pending rows as 'staff' (never elevates a pending 'admin' row)
create or replace function public.staff_approve(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only' using errcode = '42501';
  end if;
  -- G-9: staff_approve only ever approves pending members as 'staff' (never elevates a pending 'admin' row)
  update public.memberships m set status = 'approved', role = 'staff'
  where m.user_id = p_user and m.church_id = public.staff_church() and m.status = 'pending'
    and exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null);
  if not found then
    raise exception 'Not approved: the account has not confirmed its email yet, or is already approved.';
  end if;
end;
$$;
revoke all on function public.staff_approve(uuid) from public, anon;
grant execute on function public.staff_approve(uuid) to authenticated;

-- (b) join_with_invite keeps an already-approved admin as admin, but downgrades any pending 'admin' row to v_inv.role
create or replace function public.join_with_invite(p_code text, p_full_name text default '', p_phone text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_inv public.church_invites; v_cur public.memberships;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'Confirm your email address first, then open the invite link again.' using errcode = '42501';
  end if;
  select i.* into v_inv from public.church_invites i join public.churches c on c.id = i.church_id
  where i.code = p_code and i.expires_at > now() and c.status = 'active';
  if v_inv.code is null then raise exception 'This invite link has expired or was cancelled. Ask the church for a new one.'; end if;
  select m.* into v_cur from public.memberships m where m.user_id = v_uid;
  if v_cur.user_id is not null and v_cur.church_id <> v_inv.church_id then
    raise exception 'You already belong to another church. Leave it first.';
  end if;
  if v_cur.user_id is null then
    insert into public.memberships (user_id, church_id, role, status, full_name, phone)
    select v_uid, v_inv.church_id, v_inv.role, 'approved',
           left(coalesce(nullif(btrim(p_full_name), ''), u.raw_user_meta_data ->> 'full_name', ''), 200), left(btrim(coalesce(p_phone, '')), 40)
    from auth.users u where u.id = v_uid;
  else
    -- already in this church: approve them, and raise a member to staff if that is what the link is for
    -- (never lower an already-approved admin, and never approve a pending row as admin — G-9)
    update public.memberships m
    set status = 'approved',
        role = case
                 when m.status <> 'approved' and m.role = 'admin' then v_inv.role
                 when m.role = 'member' and v_inv.role = 'staff' then 'staff'
                 else m.role
               end,
        updated_at = now()
    where m.user_id = v_uid;
  end if;
  update public.church_invites i set uses = i.uses + 1 where i.code = v_inv.code;
  return v_inv.church_id;
end;
$$;
revoke all on function public.join_with_invite(text, text, text) from public, anon;
grant execute on function public.join_with_invite(text, text, text) to authenticated;

-- G-11 / G-12: swap_volunteers refuses non-admin swaps involving a station leader, and resets any volunteer moved to
-- booth = null back to prospect (clearing checked_in, shift and registered_on).
create or replace function public.swap_volunteers(p_a text, p_b text)
returns setof public.volunteers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid := public.hub_church();
  v_a public.volunteers; v_b public.volunteers;
  v_a_lead boolean; v_b_lead boolean;
begin
  if v_church is null then raise exception 'Join a church first.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('vol:' || v_church::text));
  select * into v_a from public.volunteers v where v.church_id = v_church and v.id = least(p_a, p_b) for update;
  if not found then raise exception 'No such volunteer in your church.'; end if;
  select * into v_b from public.volunteers v where v.church_id = v_church and v.id = greatest(p_a, p_b) for update;
  if not found then raise exception 'No such volunteer in your church.'; end if;
  if v_a.id = v_b.id then raise exception 'Pick two different people to swap.'; end if;
  if not (public.is_admin()
          or (public.can_place(v_a.booth, v_b.booth) and public.can_place(v_b.booth, v_a.booth))) then
    raise exception 'A team leader may only swap within their own station, or one of their people with somebody unplaced' using errcode = '42501';
  end if;
  -- G-12: only church admins choose team leaders; a non-admin team leader cannot swap a leader row
  if not public.is_admin() and (v_a.lead or v_b.lead) then
    raise exception 'Only the church''s admins choose team leaders' using errcode = '42501';
  end if;
  perform set_config('newstart.lead_ok', 'on', true);
  v_a_lead := v_a.lead; v_b_lead := v_b.lead;
  update public.volunteers v set lead = false
   where v.church_id = v_church and v.id in (v_a.id, v_b.id) and v.lead;
  update public.volunteers v set booth = case when v.id = v_a.id then v_b.booth else v_a.booth end
   where v.church_id = v_church and v.id in (v_a.id, v_b.id);
  update public.volunteers v set lead = true, role = 'Team leader'
   where v.church_id = v_church and v.booth is not null
     and ((v.id = v_a.id and v_b_lead) or (v.id = v_b.id and v_a_lead));
  perform set_config('newstart.lead_ok', '', true);
  /* somebody who arrives at a station is registered, exactly as place_volunteer would have made them */
  update public.volunteers v set status = 'registered', registered_on = coalesce(v.registered_on, current_date)
   where v.church_id = v_church and v.id in (v_a.id, v_b.id) and v.booth is not null and v.status = 'prospect';
  /* G-11: somebody moved off a station to booth = null returns to prospect with check-in, shift and date cleared */
  perform set_config('newstart.checkin_ok', 'on', true);
  update public.volunteers v set
    status = 'prospect', checked_in = false, shift = '', registered_on = null, updated_at = now()
   where v.church_id = v_church and v.id in (v_a.id, v_b.id) and v.booth is null
     and (v.status <> 'prospect' or v.checked_in or v.shift <> '' or v.registered_on is not null);
  perform set_config('newstart.checkin_ok', '', true);
  return query select * from public.volunteers v where v.church_id = v_church and v.id in (v_a.id, v_b.id);
end;
$$;
revoke all on function public.swap_volunteers(text, text) from public, anon;
grant execute on function public.swap_volunteers(text, text) to authenticated;

-- G-13 / G-16: save_my_pledge allows updates to an existing pledge after its expo's sign-up deadline passes, moves
-- LIMIT inside subqueries so array caps actually apply, and fixes regexp_replace's 'g' flag.
create or replace function public.save_my_pledge(p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_m public.memberships;
  v_id text;
  v_num integer;
  v_name text; v_phone text; v_email text; v_expos integer;
  v_skills text[]; v_pref text[]; v_avail text[];
  v_list jsonb;
  v_expo uuid; v_cur_expo uuid; v_exp_id uuid; v_exp_dead date;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_m from public.memberships m where m.user_id = v_uid;
  if v_m.user_id is null then raise exception 'Join a church first.' using errcode = '42501'; end if;
  if v_m.status <> 'approved' then raise exception 'Your church has to approve you before you can pledge.' using errcode = '42501'; end if;
  if not exists (select 1 from public.churches c where c.id = v_m.church_id and c.status = 'active') then
    raise exception 'Your church is not open for pledges at the moment.' using errcode = '42501';
  end if;

  -- the pledge fields, trimmed to the same limits as volunteers_limits (which backs this up as a constraint)
  v_name  := left(btrim(coalesce(p ->> 'name', '')), 200);
  v_phone := left(btrim(coalesce(p ->> 'phone', '')), 40);
  v_email := left(btrim(coalesce(p ->> 'email', '')), 254);
  v_expos := coalesce(nullif(left(regexp_replace(coalesce(p ->> 'pledgeExpos', ''), '\D', '', 'g'), 4), '')::integer, 1);
  v_expos := greatest(1, least(v_expos, 30));
  if length(btrim(v_name)) = 0 then raise exception 'Enter your full name.'; end if;
  if v_phone = '' and v_email = '' then raise exception 'Add a mobile number or an email address, so the team can reach you.'; end if;
  -- lists arrive as JSON arrays of short booth/skill keys; anything longer or bigger is dropped, not stored (G-16: LIMIT inside subquery)
  v_list := p -> 'skills';
  v_skills := case when jsonb_typeof(v_list) = 'array' then
    (select coalesce(array_agg(s.x), '{}'::text[]) from (select left(btrim(x), 40) x from jsonb_array_elements_text(v_list) x where btrim(x) <> '' limit 20) s)
    else '{}'::text[] end;
  v_list := p -> 'availability';
  v_avail := case when jsonb_typeof(v_list) = 'array' then
    (select coalesce(array_agg(s.x), '{}'::text[]) from (select left(btrim(x), 40) x from jsonb_array_elements_text(v_list) x where btrim(x) <> '' limit 20) s)
    else '{}'::text[] end;
  v_list := p -> 'pref';
  v_pref := case when jsonb_typeof(v_list) = 'array' then
    (select coalesce(array_agg(s.x), '{}'::text[]) from (select left(btrim(x), 40) x from jsonb_array_elements_text(v_list) x where btrim(x) <> '' limit 2) s)
    else '{}'::text[] end;
  -- the expo this pledge is for (optional): one of this church's open expos, before its sign-up deadline.
  -- G-13: when updating an existing pledge whose expo is unchanged, allow contact/shirt edits after sign-ups close.
  v_expo := nullif(p ->> 'expoId', '')::uuid;
  if v_m.volunteer_id is not null then
    select v.expo_id into v_cur_expo from public.volunteers v
     where v.church_id = v_m.church_id and v.id = v_m.volunteer_id;
  end if;
  if v_expo is not null and v_expo is distinct from v_cur_expo then
    select e.id, e.signup_deadline into v_exp_id, v_exp_dead from public.expos e
     where e.id = v_expo and e.church_id = v_m.church_id and e.status = 'open';
    if v_exp_id is null then raise exception 'That expo is not open for sign-ups.'; end if;
    if v_exp_dead is not null and v_exp_dead < current_date then
      raise exception 'Sign-ups for that expo have closed.';
    end if;
  end if;

  if v_m.volunteer_id is not null then
    update public.volunteers v set
      name = v_name, phone = v_phone, email = v_email, pledge_expos = v_expos,
      skills = v_skills, pref = v_pref, pref2 = left(btrim(coalesce(p ->> 'pref2', '')), 40),
      availability = v_avail, shirt = left(btrim(coalesce(p ->> 'shirt', '')), 20),
      emergency = left(btrim(coalesce(p ->> 'emergency', '')), 500),
      notes = left(btrim(coalesce(p ->> 'notes', '')), 2000), expo_id = coalesce(v_expo, v.expo_id), updated_at = now()
    where v.church_id = v_m.church_id and v.id = v_m.volunteer_id;
    if not found then raise exception 'Your pledge could not be found — ask your church''s admin.'; end if;
    return v_m.volunteer_id;
  end if;

  -- first save: the next free number in this church, under a lock so two members cannot take the same one
  perform pg_advisory_xact_lock(hashtext('vol:' || v_m.church_id::text));
  v_num := coalesce((select max(substring(v.id from 5)::integer) from public.volunteers v where v.church_id = v_m.church_id), 1000) + 1;
  while exists (select 1 from public.volunteers v where v.church_id = v_m.church_id and v.id = 'VOL-' || v_num) loop
    v_num := v_num + 1;
  end loop;
  v_id := 'VOL-' || v_num;
  insert into public.volunteers (church_id, id, name, phone, email, status, pledge_expos, skills, pref, pref2,
      availability, shirt, emergency, notes, since, pledged_on, expo_id)
  values (v_m.church_id, v_id, v_name, v_phone, v_email, 'prospect', v_expos, v_skills, v_pref,
      left(btrim(coalesce(p ->> 'pref2', '')), 40), v_avail, left(btrim(coalesce(p ->> 'shirt', '')), 20),
      left(btrim(coalesce(p ->> 'emergency', '')), 500), left(btrim(coalesce(p ->> 'notes', '')), 2000),
      to_char(now(), 'YYYY-MM-DD'), current_date, v_expo);
  update public.memberships m set volunteer_id = v_id, updated_at = now() where m.user_id = v_uid;
  return v_id;
end;
$$;
revoke all on function public.save_my_pledge(jsonb) from public, anon;
grant execute on function public.save_my_pledge(jsonb) to authenticated;

-- G-16: cap pledge_notify notification bodies at 300 characters so notifications_body_check never aborts a volunteer insert
create or replace function public.pledge_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  /* the title column refuses more than 120 characters; a 200-character name must not abort the pledge itself */
  if not exists (select 1 from public.notifications n
                 where n.church_id = new.church_id and n.kind = 'pledge'
                   and n.title = left('New pledge: ' || new.name, 120) and n.created_at > now() - interval '1 hour') then
    insert into public.notifications (church_id, user_id, kind, title, body)
    select new.church_id, m.user_id, 'pledge', left('New pledge: ' || new.name, 120),
           left(case when cardinality(coalesce(new.pref, '{}')) = 0 then 'They did not choose a station yet.'
                else 'They asked for ' || (select string_agg(public.booth_title(x), ', ') from unnest(new.pref) x) || '.' end, 300)
    from public.memberships m
    where m.church_id = new.church_id and m.role = 'admin' and m.status = 'approved';
    insert into public.notifications (church_id, user_id, kind, title, body)
    select distinct new.church_id, lm.user_id, 'pledge', left('New pledge for your station: ' || new.name, 120),
           left('They asked for ' || public.booth_title(l.booth) || '.', 300)
    from public.volunteers l
    join public.memberships lm on lm.church_id = l.church_id and lm.volunteer_id = l.id
    where l.church_id = new.church_id and l.lead and l.booth = any (coalesce(new.pref, '{}'));
  end if;
  return null;
end;
$$;
revoke all on function public.pledge_notify() from public, anon, authenticated;

-- G-14: keep deregister_my_pledge serialized with the church's volunteer placement lock
create or replace function public.deregister_my_pledge()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_m public.memberships; v_row public.volunteers;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_m from public.memberships m where m.user_id = v_uid;
  if v_m.user_id is null or v_m.volunteer_id is null then
    raise exception 'You have no pledge on the team list.';
  end if;
  perform pg_advisory_xact_lock(hashtext('vol:' || v_m.church_id::text));
  select * into v_row from public.volunteers v
   where v.church_id = v_m.church_id and v.id = v_m.volunteer_id for update;
  if not found then raise exception 'Your pledge could not be found — ask your church''s admin.'; end if;
  if v_row.status = 'checkedin' then
    raise exception 'You are already checked in for this expo — ask your church''s admin to change it.';
  end if;
  if v_row.status <> 'registered' then
    raise exception 'You are not registered for an expo yet — take back your pledge instead.';
  end if;
  /* the placement guard reads these: this transaction may clear its own booth, and may drop the title */
  perform set_config('newstart.lead_ok', 'on', true);
  perform set_config('newstart.self_release', 'on', true);
  perform set_config('newstart.checkin_ok', 'on', true);
  update public.volunteers v set
    status = 'prospect', booth = null, shift = '', registered_on = null,
    lead = false, checked_in = false,
    role = case when v.lead then '' else v.role end,
    updated_at = now()
  where v.church_id = v_m.church_id and v.id = v_m.volunteer_id;
  perform set_config('newstart.checkin_ok', '', true);
end;
$$;
revoke all on function public.deregister_my_pledge() from public, anon;
grant execute on function public.deregister_my_pledge() to authenticated;

-- G-15: extend queue_entries_move_guard to BEFORE INSERT so a direct INSERT cannot bypass G-1 with status = 'done'
-- or forged called_at / finished_at timestamps.
create or replace function public.queue_move_ok()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'waiting' then
      raise exception 'A new queue entry must start as waiting, not %', coalesce(new.status, 'null') using errcode = '23514';
    end if;
    new.called_at := null;
    new.finished_at := null;
    return new;
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'waiting' and new.status in ('serving', 'left'))
    or (old.status = 'serving' and new.status in ('waiting', 'done', 'left'))
    or (old.status = 'done'    and new.status = 'serving')
    or (old.status = 'left'    and new.status in ('waiting', 'serving'))
  ) then
    raise exception 'A queue entry cannot move from % to %', old.status, new.status using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists queue_entries_move_guard on public.queue_entries;
create trigger queue_entries_move_guard before insert or update of status on public.queue_entries
  for each row execute function public.queue_move_ok();

-- G-17: my_followups exposes only visitors who explicitly consented to follow-up (interests.optin = true)
create or replace function public.my_followups()
returns table (id text, name text, phone text, email text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.name, coalesce(a.phone, ''), coalesce(a.email, ''), a.created_at
  from public.memberships m
  join public.churches c on c.id = m.church_id and c.status = 'active'
  join public.attendees a on a.church_id = m.church_id
    and a.interests ->> 'followUp' = m.user_id::text
    and coalesce(a.interests ->> 'optin', 'false') = 'true'
  where m.user_id = (select auth.uid()) and m.followup and m.status = 'approved'
  order by a.created_at desc
  limit 500;
$$;
revoke all on function public.my_followups() from public, anon;
grant execute on function public.my_followups() to authenticated;

-- G-18: include registered_on in my_pledge() so registered/checked-in volunteers see their registration date
create or replace function public.my_pledge()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('id', v.id, 'name', v.name, 'phone', v.phone, 'email', v.email, 'status', v.status,
    'pledge_expos', v.pledge_expos, 'skills', v.skills, 'pref', v.pref, 'pref2', v.pref2,
    'availability', v.availability, 'shirt', v.shirt, 'emergency', v.emergency, 'notes', v.notes,
    'pledged_on', v.pledged_on, 'registered_on', v.registered_on, 'since', v.since, 'booth', v.booth, 'role', v.role,
    'shift', v.shift, 'lead', v.lead, 'expo_id', v.expo_id)
  from public.memberships m
  join public.churches c on c.id = m.church_id and c.status = 'active'
  join public.volunteers v on v.church_id = m.church_id and v.id = m.volunteer_id
  where m.user_id = (select auth.uid()) and m.status = 'approved';
$$;
revoke all on function public.my_pledge() from public, anon;
grant execute on function public.my_pledge() to authenticated;

insert into public.schema_migrations (version) values ('20261201_audit_fixes') on conflict do nothing;
