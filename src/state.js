// @ts-check
import { STATUS_UI } from './data.js';
import { EXTRA_DEFS, MED_YN, SEED, SEED_VOL, SURVEY, attendees, state, volunteers } from './data.js';
import { cloudQueuePush } from './account.js';
import { toast } from './shell.js';
import { normaliseCustomPlan } from './customPlan.js';
/* State and persistence: the app state, the cloud state and the saved offline copy. Split from the original single-file app; bundled back into one file by tools/build.js. */
/* ================= PERSISTENCE ================= */
const LS_KEY='newstart.passport.v2';
/* Cloud state lives up here because persistence reads it. The sync code itself is further down. */
export const cloud={client:null,user:null,mode:false,status:'off',err:'',busy:false,again:false,againManual:false,againPull:false,signOutAsk:false,gen:0,starting:false,blocked:false,
  /* againManual = a "Sync now" queued behind a running pass re-runs the pull (E3); gen orphans every pass whose session ended (E1) */
  synced:{att:{},vol:{}},rejected:{},rejectedNote:null,channel:null,pushT:null,retryT:null,renderT:null,formErr:'',
  since:{att:'',vol:''},seen:{att:new Map(),vol:new Map()},savedSince:null,liveSt:'',liveChurch:'',lastFull:0,ready:false,demo:false,gateKey:'',gateHide:false,
  phase:'',prog:{done:0,total:0},syncedAt:0,   /* what the sync chrome shows: pull/push, upload progress, last success */
  view:'login',viewEmail:'',pending:false,recovery:false,resendAt:0,signingOut:false,
  acct:null,acctV:0,churchId:'',acctTab:'me',health:undefined,dir:null,regChurch:false,members:null,membersBusy:'',membersAgain:'',plat:null,audit:null,pAdmins:null,wants:'member',wantsBooths:[],expos:undefined,adminExpos:undefined,expoEdit:null,expoSaving:false,removing:'',expoBusy:false,pledgeExpo:'',adminChurch:'',gateForce:false,delOpen:false,
  pledge:undefined,pledgeErr:false,pledgeBusy:false,   /* the member's own pledge (src/account.js pledgeHTML) */
  myTeam:undefined,myTeamBusy:false,                    /* a team leader's people (src/account.js myTeamHTML) */
  myFollow:null,myFollowBusy:false,myFollowErr:false,   /* a follow-up person's visitors (src/churchPlans.js) */
  apprBusy:false,                                       /* one admin-approval check in flight (src/cloud.js) */
  plansErr:null,adminPlansErr:null,followupsErr:null,adminFollowupsErr:null,   /* a failed church-plans/follow-ups load is not an empty list (E11) */
  swapBusy:false,                                          /* one place-swap in flight at a time (E9) */
  signInWaitUntil:0,                                       /* a 429 starts a local sign-in cooldown (A13) */
  pledgeNetErr:/** @type {false|'net'|'other'} */(false),                                      /* a network failure loading My pledge, vs not-switched-on (A20a) */
  notifN:0,notifT:null,notifLive:false,notifChannel:null,notifWatched:'',notifs:undefined,notifsOffline:false,notifOpen:false};
/* Every screen change calls this, but the data rarely changes: compare with the copy already saved and only write (and
   only look for rows to upload) when something really changed. Writing ~1 MB to storage on every tap is what drained
   phones. The saved copy is held in memory by the secure store (index.html), so comparing two strings is one fast
   memory compare — cheaper than hashing the whole copy on every save. */
let _pMax=0,_fullWarned=false,_nearWarned=false;
/* Browsers cap localStorage around 5 M characters per origin (VERIFY on each target WebView). What is stored is not this
   plain text but 'enc1:' + base64(AES-GCM), about 4/3 of its length, so writes start failing near 3.9 M plain
   characters — about 9,000 visitors at the pen-test's record size (4,254 KB for 10,000). Warn at 3.1 MB, while there is
   still room to act, not once the write has already failed. */
const NEAR_FULL_CHARS=3.1*1024*1024;
export function persistNow(){
 let s;
 try{s=JSON.stringify({attendees,activeId:state.activeId,sim:state.sim,
  volunteers,volId:state.volId,volTab:state.volTab,_volSeq:state._volSeq,cloud:cloud.mode,
  since:cloud.mode?cloud.since:undefined});}catch(e){return;}
 if(s.length>NEAR_FULL_CHARS&&!_nearWarned){_nearWarned=true;
  setTimeout(()=>toast('Saved copy is nearly full — sync now and remove old visitors. One device holds about 9,000.'),0);}
 if(s===localStorage.getItem(LS_KEY)&&!_diskStale)return;
 _diskStale=false;
 try{localStorage.setItem(LS_KEY,s);}catch(e){storageFull();}
 if(cloud.user)cloudQueuePush();
}
/* The secure store writes to disk after encrypting, so a refused write cannot throw here: it reports it instead. */
/* getItem reads the store's memory, which already holds the refused value: without this flag every later save of
   the same content would skip the write and a reload would bring back the stale disk copy (P2-3). */
let _diskStale=false;
addEventListener('securestore:writefail',e=>{if(/** @type {CustomEvent} */(e).detail!==LS_KEY)return;_diskStale=true;storageFull();});
if(Array.isArray(/** @type {any} */(window).__secureWriteFail)&&/** @type {any} */(window).__secureWriteFail.includes(LS_KEY)){_diskStale=true;storageFull();}
/* the browser refused to save: say so once instead of failing silently */
export function storageFull(){
 if(_fullWarned)return;_fullWarned=true;
 setTimeout(()=>toast(cloud.user?'This phone\'s app storage is full — keep it online so changes upload straight away.'
  :'This phone\'s app storage is full — recent changes may not be kept after closing the app.',6000),0);
}
/* a burst of taps saves 250 ms after the last one, and at least every 2 s while it lasts */
let _pt;export function persist(){clearTimeout(_pt);_pt=setTimeout(persistNow,250);if(!_pMax)_pMax=setTimeout(()=>{_pMax=0;persistNow();},2000);}
addEventListener('pagehide',persistNow);document.addEventListener('visibilitychange',()=>{if(document.hidden)persistNow()});
/* Rows arrive from the shared database, where a staff account can write anything into a JSON column. Readings are numbers
   or nothing, so a reading can never carry markup into the many places that print it. */
const numOrNull=v=>{if(v===null||v===undefined||v===''||typeof v==='boolean')return null;const n=typeof v==='number'?v:Number(v);return Number.isFinite(n)?n:null;};
/* lazy: it reads data.js constants, and import cycles can evaluate this module before data has run */
let _rk;const readKeys=()=>_rk||(_rk=['sys','dia','sugar','chol','weight','veg','walk','water','sleep',
 ...EXTRA_DEFS.flatMap(x=>[x.k,...(x.more||[]).map(m=>m[0])]),...SURVEY.map(x=>x.k),...MED_YN.map(x=>x[0])]);
/** Migrates an old or untrusted attendee object into the current shape. @param {Record<string,any>} a @returns {import('./types.js').Attendee} */
export function migrateAttendee(a){
 const s=Object.assign({sys:null,dia:null,sugar:null,chol:null,weight:null,veg:null,walk:null,water:null,sleep:null},a.s||{});
 /* the chronic illnesses written on the form are text, so they live beside the readings (the database takes only numbers in s) */
 const cl=a.chronicList!=null?a.chronicList:s.chronicList;
 a=Object.assign({},a,{chronicList:String(cl==null?'':cl).slice(0,200)});
 for(const k of Object.keys(s)){if(readKeys().includes(k))s[k]=numOrNull(s[k]);else delete s[k];}
 if(a.age!==undefined)a=Object.assign({},a,{age:numOrNull(a.age)==null?0:numOrNull(a.age)});
 if(a.heightCm!==undefined&&a.heightCm!==null)a=Object.assign({},a,{heightCm:numOrNull(a.heightCm)});
 /** @type {Record<string,any>} */
 let interests={};
 if(a.interests&&typeof a.interests==='object'&&!Array.isArray(a.interests)){
  const it=a.interests,keep=/** @type {Record<string,any>} */ (Object.fromEntries(Object.keys(it).filter(k=>/^[a-z]{1,12}$/.test(k)).map(k=>[k,!!it[k]])));
  /* the three text entries: the chosen church plan, and the follow-up person's id and name. Ids stay plain, names short. */
  for(const k of ['churchPlan','followUp'])if(typeof it[k]==='string'&&/^[A-Za-z0-9-]{1,64}$/.test(it[k]))keep[k]=it[k];
  if(keep.followUp&&typeof it.followUpName==='string')keep.followUpName=it.followUpName.slice(0,80);
  /* the POPIA consent record: the date it was given, and the guardian who gave it for a child */
  for(const k of ['consentOn','consentV','submittedOn'])if(typeof it[k]==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(it[k]))keep[k]=it[k];   /* submittedOn: the visit's results were confirmed on the Check page */
  if(keep.guardian&&typeof it.guardianName==='string')keep.guardianName=it.guardianName.slice(0,80);
  /* Care → attended to: the danger readings it was given for, when, and by whom (short plain text) */
  const at=it.attended;delete keep.attended;
  if(at&&typeof at==='object'&&typeof at.sig==='string')keep.attended={sig:at.sig.slice(0,40),at:typeof at.at==='string'&&!isNaN(Date.parse(at.at))?at.at:'',by:typeof at.by==='string'?at.by.slice(0,80):''};
  /* the plan written for this visitor (customPlan.js). Its key has a capital, so the lowercase rule above drops it,
     and it is database JSON like the rest: it is kept only through the validator the editor itself uses, which
     returns a saved plan unchanged. Anything that is not a plan is dropped (E-3). */
  if(it.customPlan!=null){
   try{keep.customPlan=normaliseCustomPlan(it.customPlan);}catch(e){/* not a plan: not kept */}
  }
  interests=keep;
 }
 /* ids are interpolated into data-* attributes, so keep them to letters, digits and dashes */
 const id=String(a.id==null?'':a.id).replace(/[^A-Za-z0-9-]/g,'');
 const o=/** @type {import('./types.js').Attendee} */ (Object.assign({heightCm:null,interests:{},email:'',prayer:'',done:false},a,{id,s,interests,email:String(a.email==null?'':a.email).trim().slice(0,200)}));   /* heightCm null, not 165: a made-up height wrote a false BMI (D2) */
 /* the visit's date, sent to the database so an old record keeps its real date (see attToRow) */
 if(a.created_at!=null&&!isNaN(Date.parse(String(a.created_at))))o.created_at=new Date(String(a.created_at)).toISOString();
 else delete o.created_at;
 return o;
}
/** Migrates an old or untrusted volunteer object into the current shape. @param {Record<string,any>} v @returns {import('./types.js').Volunteer} */
export function migrateVolunteer(v){
 const o=Object.assign({phone:'',email:'',status:'prospect',pledgeExpos:1,skills:[],pref:[],pref2:'',
  booth:null,availability:[],shirt:'',emergency:'',since:'',notes:'',pledgedOn:null,registeredOn:null,
  checkedIn:false,role:'',history:[],shift:'',lead:false},v||{});
 /* ids are interpolated into data-* attributes, so keep them to letters, digits and dashes (as migrateAttendee does) */
 o.id=String(o.id==null?'':o.id).replace(/[^A-Za-z0-9-]/g,'');
 o.history=(Array.isArray(o.history)?o.history:[]).map(h=>{
  h=Object.assign({expo:'',name:'Health Expo',date:'',booth:'',hours:0},h&&typeof h==='object'?h:{});
  /* database JSON: keep each part to the plain kind of text or number it is meant to be */
  return {expo:String(h.expo==null?'':h.expo).slice(0,80),name:String(h.name==null?'':h.name).slice(0,120),
   date:String(h.date==null?'':h.date).slice(0,10),booth:String(h.booth==null?'':h.booth).slice(0,40),hours:numOrNull(h.hours)||0};
 });
 if(!STATUS_UI[o.status])o.status='prospect';
 o.checkedIn=o.status==='checkedin';   /* the flag only mirrors the status (G-2) */
 return /** @type {import('./types.js').Volunteer} */ (/** @type {unknown} */ (o));
}
export function loadPersisted(){
 try{
  const raw=localStorage.getItem(LS_KEY); if(!raw)return false;
  const d=JSON.parse(raw);
  /* a copy saved while connected to the shared database may legitimately be empty */
  cloud.mode=!!d.cloud;
  /* the pull cursor saved in the same write as these rows: the first sign-in of this page picks up from it
     (resumeCursor in account.js) instead of downloading every row again */
  cloud.savedSince=cloud.mode&&d.since&&typeof d.since==='object'?d.since:null;
  /* an empty visitor list alone is not an empty copy: the volunteers saved beside it stand (D2) */
  const hasAtt=Array.isArray(d.attendees)&&d.attendees.length>0;
  const hasVol=Array.isArray(d.volunteers)&&d.volunteers.length>0;
  if(!hasAtt&&!hasVol&&!cloud.mode){attendees.length=0;state.activeId='';return false;}   /* emptied on purpose: not the demo visitors data.js starts with (P3-8) */
  if(!Array.isArray(d.attendees))d.attendees=[];
  attendees.length=0; d.attendees.forEach(a=>attendees.push(migrateAttendee(a)));
  state.sim=Object.assign({kitchen:3,walk:30,hydro:2},d.sim||{});
  state.activeId=attendees.some(a=>a.id===d.activeId)?d.activeId:(attendees[0]||{}).id||'';
  /* volunteers are optional — older payloads simply keep the seed roster */
  if(Array.isArray(d.volunteers)&&(d.volunteers.length||cloud.mode)){
   volunteers.length=0; d.volunteers.forEach(v=>volunteers.push(migrateVolunteer(v)));
   state._volSeq=d._volSeq||(1000+volunteers.length+1);
  }
  if(state.volTab==null||!['pledge','muster','booth','record'].includes(d.volTab))state.volTab='pledge';else state.volTab=d.volTab;
  if(volunteers.some(v=>v.id===d.volId))state.volId=d.volId;
  return true;
 }catch(e){return false;}
}
/* any saved copy at all, even one that did not load: the demo never writes over it (D2/M10) */
export function hasSavedCopy(){try{return localStorage.getItem(LS_KEY)!=null;}catch(e){return false;}}
export function seedDemo(){
 attendees.length=0; JSON.parse(JSON.stringify(SEED)).forEach(a=>attendees.push(a));
 volunteers.length=0; JSON.parse(JSON.stringify(SEED_VOL)).forEach(v=>volunteers.push(v));
 state.activeId='EXPO-042'; state.sim={kitchen:3,walk:30,hydro:2};
 state.volId='VOL-1001'; state.volTab='pledge'; state._volSeq=1008;
 state.volRegOpen=false; state.logOpen=false; state.switchMode='visitor'; state.volNew=false;
 state.vf={name:'',phone:'',email:'',pledgeExpos:1,skills:[],pref:[],avail:[]};
 persist();
}
