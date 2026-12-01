// @ts-check
/* How the app learns a newer build is on the server, on both surfaces it runs on.

   Web / installed PWA — tools/build.js stamps the build's cache version into <meta name="app-version"> and writes
   it to /version.json. When those two differ, or a service worker is waiting to take over, a banner offers
   Update. Tapping it hands the waiting worker SKIP_WAITING and reloads once it is in control — that reload is
   served by the new worker, whose install fetch already cached the fresh page. With no waiting worker, sw.js
   serves the page stale-while-revalidate, so this reload shows the old copy one last time; the worker (and the
   fresh page with it) is picked up on the next open, which is what HOSTING.md promises.

   Android (Capacitor) — the page inside the APK carries the version it was packaged at, so a newer server build
   means a newer app is on offer. The app's own page is a local copy with no version.json, so inside the app the
   check goes to the website (APP_SITE), whose /version.json allows it (see _headers in tools/build.js). Tapping
   downloads /newstart.apk from the website, which the host sends with Content-Disposition: attachment, and the
   phone's installer takes it from there.

   A development page is never stamped, and an unstamped page never shows the banner — there is nothing to compare.

   Split from the original single-file app; bundled back into one file by tools/build.js. */
import { $ } from './helpers.js';
import { APP_SITE, IS_APP } from './platform.js';
import { toast } from './shell.js';

const SNOOZE = 'newstart.updSnooze';        /* the server version this person said "not now" to */

/** @type {{version?:string, apk?:{url?:string, version?:string}|null}|null} */
let server = null;            /* the last /version.json we read */
/** @type {ServiceWorker|null} */
let waiting = null;           /* a worker installed and waiting to take over this page */
let reloading = false;        /* set only by the Update button: a stray controllerchange must not reload us */
let snoozed = '';
let lastLook = 0;             /* when we last asked /version.json; a return to the front asks at most every 15 seconds */

const ownVersion = () => {
  const m = document.querySelector('meta[name="app-version"]');
  return m ? String(m.getAttribute('content') || '') : '';
};
const read = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

/** Where this build's version.json is read from: the page's own host on the web, the website from inside the app. */
export const versionUrl = (isApp, now) => (isApp ? APP_SITE : '') + 'version.json?t=' + now;

/** The APK address the installer may be given, or '' when it is not on this app's own host. version.json is read
 *  from that host, but an absolute url inside it would otherwise be followed anywhere, which is a package nobody
 *  vetted. Inside the app the host is the website; on the web it is the page's own host. */
export function apkHref(url, isApp, pageHref) {
  const base = isApp ? APP_SITE : pageHref;
  let apk;
  try { apk = new URL(String(url), base); } catch (e) { return ''; }
  return apk.origin === new URL(base).origin ? apk.href : '';
}

/** Watch for a newer build. Safe to call twice; a development page does nothing at all. */
export function updateInit() {
  const own = ownVersion();
  if (!own || own === '__APP_VERSION__') return;
  snoozed = read(SNOOZE);
  watchWorker();
  checkNow();
  /* Deliberately no interval: the app keeps exactly two timers (cloud sync and the queue tick) because they
     are the expensive thing on a weak phone. An update is only worth mentioning when someone is looking, so
     this runs on open, when the app comes back to the foreground (at most every 15 seconds), and when the network
     returns. */
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lookAgain(); });
  addEventListener('online', () => checkNow());
}

function watchWorker() {
  if (IS_APP || !('serviceWorker' in navigator)) return;
  /** @param {ServiceWorker|null|undefined} w */
  const adopt = w => {
    if (!w) return;
    const bump = () => {
      /* "installed" with a controller already present is the update case; without one it is a first install */
      if (w.state === 'installed' && navigator.serviceWorker.controller) { waiting = w; offer(); }
    };
    w.addEventListener('statechange', bump);
    bump();
  };
  navigator.serviceWorker.ready.then(reg => {
    adopt(reg.installing);
    adopt(reg.waiting);
    reg.addEventListener('updatefound', () => adopt(reg.installing));
  }).catch(() => { /* no worker: the version check still works */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
}

/* a return to the front asks at most once every 15 seconds: a page that keeps flipping to the front asks once */
function lookAgain() {
  if (Date.now() - lastLook >= 15000) checkNow();
}

async function checkNow() {
  if (!navigator.onLine) return;
  lastLook = Date.now();
  let data = null;
  try {
    const res = await fetch(versionUrl(IS_APP, Date.now()), { cache: 'no-store' });
    if (!res.ok) return;
    data = await res.json();
  } catch (e) { return; }                    /* offline, or no file on this host: stay quiet */
  if (!data || typeof data.version !== 'string') return;
  server = data;
  offer();
}

/* Inside the app the question is whether the downloadable app holds a different page; the website's own id only
   answers that for an older version.json that does not say (before, a website-only release made every phone
   download and reinstall the same app). */
function serverVersion() {
  if (!server) return '';
  if (IS_APP && server.apk && typeof server.apk.version === 'string' && server.apk.version) return server.apk.version;
  return server.version || '';
}
function offer() {
  const own = ownVersion(), theirs = serverVersion();
  const newer = !!(theirs && theirs !== own);
  if (!waiting && !newer) { hide(); return; }
  const key = theirs || own;
  if (snoozed === key) return;               /* they asked not to be told again about this one */
  /* in the app the only update is a new APK: with none published there is nothing the Update button could do (F-4) */
  const appHasNoDownload = IS_APP && !(server && server.apk);
  if (appHasNoDownload) { hide(); return; }
  show(IS_APP);
}

/** @param {boolean} app */
function show(app) {
  const bar = $('#updateBar');
  if (!bar) return;
  const t = $('#upTitle'), b = $('#upBody');
  if (t) t.textContent = app ? 'A new app version is ready' : 'A new version is ready';
  if (b) b.textContent = app ? 'Tap Update to download and install it.' : 'Tap Update — it takes a few seconds.';
  bar.classList.remove('hidden');
}
function hide() {
  const bar = $('#updateBar');
  if (bar) bar.classList.add('hidden');
}

/** The Update button. */
export async function updateNow() {
  hide();
  if (navigator.onLine === false && (IS_APP || !waiting)) {
    show(IS_APP); toast('No connection — connect and tap Update again.');   /* F-12/F-21: do not reload old build or open browser offline */
    return;
  }
  if (IS_APP) {
    if (server && server.apk && server.apk.url) {
      const ver = serverVersion();              /* (U3) the snooze is only written once a hand-off really happened */
      /* A WebView cannot install an APK, and navigating it to one usually just fails. Hand the address to the
         phone: the AppLauncher plugin (already in the app) opens it in the phone's own browser, which downloads
         the file for the installer. Capacitor's Browser plugin and a new window are the fallbacks. This is the one
         path that needs a real phone to verify. */
      const href = apkHref(server.apk.url, true, location.href);
      if (!href) { show(true); toast('Could not start the download. Try again.'); return; }   /* (U3) nothing could hand off: say so instead of going quiet */
      const cap = /** @type {any} */ (window).Capacitor;
      const plugins = (cap && cap.Plugins) || {};
      if (plugins.AppLauncher && typeof plugins.AppLauncher.openUrl === 'function') {
        try {
          await plugins.AppLauncher.openUrl({ url: href });
          snoozed = ver; if (ver) write(SNOOZE, ver); return;   /* (U3) snooze only a hand-off that succeeded */
        } catch (e) { /* fall through */ }
      }
      if (plugins.Browser && typeof plugins.Browser.open === 'function') {
        try { await plugins.Browser.open({ url: href }); snoozed = ver; if (ver) write(SNOOZE, ver); return; } catch (e) { /* fall through */ }   /* (M6) snooze only once the open resolved */
      }
      if (window.open(href, '_blank')) { snoozed = ver; if (ver) write(SNOOZE, ver); return; }
      location.href = href;                     /* (M6) last resort: nothing says it worked, so no snooze — the bar comes back next check */
      return;
    }
    show(true); toast('Could not start the download. Try again.');   /* F-17: missing apk.url must not fail silently */
    return;
  }
  reloading = true;
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
    /* the controllerchange handler reloads first; this is the belt-and-braces timeout if it never fires */
    setTimeout(() => location.reload(), 4000);
    return;
  }
  /* No new worker is waiting yet (the version check saw the new build before the browser fetched it). A plain reload
     would be served the old build from the cache (F-5): fetch the new worker first, then hand over as above. */
  const fresh = await newWorker();
  if (fresh === 'failed') {
    reloading = false; show(false);
    toast('Could not download the update yet — check your connection and try again.');   /* F-12 */
    return;
  }
  if (fresh) {
    fresh.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => location.reload(), 4000);
    return;
  }
  location.reload();
}
/** Asks the browser for the new service worker and waits (at most 8 s) until it is installed;
    returns the waiting worker, null when no newer worker exists, or 'failed' on network/timeout error (F-12). */
async function newWorker() {
  try {
    const sw = navigator.serviceWorker;
    const reg = sw && await sw.getRegistration();
    if (!reg) return null;
    await reg.update();
    const w = reg.waiting || reg.installing;
    if (!w) return null;
    if (w.state !== 'installed') {
      let timedOut = false;
      await new Promise(done => {
        const stop = setTimeout(() => { timedOut = true; done(undefined); }, 8000);
        w.addEventListener('statechange', () => { if (w.state === 'installed' || w.state === 'redundant') { clearTimeout(stop); done(undefined); } });
      });
      if (timedOut && !reg.waiting) return 'failed';
    }
    return reg.waiting || 'failed';
  } catch (e) {
    return 'failed';
  }
}

/** "Not now" — quiet until the next build, not just until the next screen. */
export function updateLater() {
  snoozed = serverVersion() || ownVersion();   /* F-16: waiting-worker-only banner still has ownVersion() to snooze */
  if (snoozed) write(SNOOZE, snoozed);
  hide();
}

/** The decision, without a network, for the smoke test. */
export function updateState() {
  return { own: ownVersion(), server: server ? server.version : null, waiting: !!waiting, snoozed };
}
