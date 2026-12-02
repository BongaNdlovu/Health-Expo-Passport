// @ts-check
/* App entry: imports every module in the original evaluation order, then boots. */
import { shares as triageShares, spectrumHTML } from './ui.js';
import { IS_APP } from './platform.js';
import { dispatch, hasAction, initActions, registerActions } from './actions.js';
import { ACTION_MAP } from './action-registry.js';
import { ACTIONS, AVAIL, BADGE_TIERS, BOOK2_REF, BOOK3_REF, BOOK4_REF, BOOK_REF, BOOTHS, DISCLAIMER, EXPO_UPCOMING, FOOD_WHY, HELP_LINE, INT, PRECAUTIONS, PROTOCOLS, SEED_VOL, SKILLS, STATUS_UI, attendees, boothHue, boothLabel, planBooks, planCredit, refLabel, state, volunteers } from './data.js';
import { DEMO_CHURCH_PLANS, INVITE_KEY, cancelInvites, chooseChurchPlan, churchPlanFor, chooseFollowup, churchPlanList, churchPlansBox, customPlanFor, deleteChurchPlan, editChurchPlan, followupList, inviteOwner, makeInvite, pendingInvite, saveChurchPlan, setFollowup, setInviteOwner } from './churchPlans.js';
import { FOOD_PRICES, PRICE_DATE, autoProtocol, bmi, cat, costOf, doneCount, esc, firstName, healthAge, initials, money, projection, redFlag } from './helpers.js';
import { cloud, hasSavedCopy, loadPersisted, migrateAttendee, migrateVolunteer, persistNow, seedDemo } from './state.js';
import { GRACE_DAYS, RETENTION_YEARS, clearReadings, clockKnown, followedUp, hasReadings, noteServerTime, readingsGone, visitIsOld, withoutOldReadings } from './retention.js';
import { SERVE_TABS, getTheme, render, setTheme, toggleTheme } from './shell.js';
import { clearVisitorSearch, filterVisitors, followUpCard, nextBadge, onPrayer, onStationCommit, onStationInput, onStep, registerSubmit, reservePouch, resetDemo, switchTab, toggleInterest, toggleReg, viewHome, viewNoVisitor, viewScreen, viewSend, visitorsToShow } from './visitor.js';
import { cancelReg, confirmResults, editReadings, metricBack, openMetric } from './visitor.js';
import { bpStage, careNotes, closeFood, csvCell, exportCSV, foodKeyOf, openFood, planFor, planNeeds, problemOf, showAllCare, urgentOf, viewCare, viewMetric, viewPlan, viewResults } from './results.js';
import { loadScript, scriptTimes } from './libs.js';
import { exportPrayerCSV, exportXLSX, followUpRows, xlsxBuild } from './results.js';
import { closeQueuePick, qAfter, qHistCap, qLeaveServing, qPruneHistory, qStartAsk } from './queue.js';
import { changeChurch, chooseChurch, nsAuthTimer, pruneRemote } from './account.js';
import { toast } from './shell.js';
import { closeSwitcher } from './volunteer.js';
import { closeHelp as closeHelpTour } from './help.js';
import { overlayClosed, overlayOpened } from './overlay.js';
import { crashAction, hideCrash, installCrash, showCrash } from './crash.js';
import { AV, VOL_LEVEL_MAX, badgeTier, buildPrintCard, cheapDay, cheapLine, closePlaceSheet, closeVolReg, closeWhatsApp, daysTo, exportVolCSV, foodPriceOf, helpersAt, isAdminAcct, logExpoEntry, mailtoHref, mayPlace, medalHTML, myLeadBooth, needsRegistration, nextTier, openEmail, openPlaceSheet, openSwitcher, openVolModal, openVolReg, openVolSwitcher, openWhatsApp, pickSecondBooth, pickVolunteer, placeLead, placeMove, placeRelease, placeSwap, printCard, removeExpoEntry, saveExpoEntry, saveVolunteer, sendEmail, sendWhatsApp, setVol, setVolTab, staffedCount, startNewVolunteer, switchToVol, tierProgress, tierRemaining, todayStr, toggleDraftBooth, toggleDraftList, toggleShift, volExpos, volHours, volLevel, volRow, volYears, waMessage, waNumber } from './volunteer.js';
import { timedFetch, netTimes, netSlowCount, isTimeoutErr, approveStaff, gateBusy, CLOUD_UI, KINDS, SB_LIB, SRI, acctHealthHTML, appCopyOf, attToRow, authRedirect, closeCloud, cloudDirtyList, cloudForgot, cloudNewPassword, cloudPending, cloudResend, cloudSignUp, gateDemo, gateState, gateView, health, healthReset, healthTest, homeHealthHTML, initKinds, installApp, installBlock, installEvt as installEvtLive, isSeedRow, loadSynced, noteHealth, openCloud, passwordCheck, passwordProblem, renderCloudBody, renderGate, rowToAtt, rowToVol, savePassword, saveSynced, setCloud, setInstallEvt, sigOf, statusPanelHTML, syncChrome, syncStatusText, syncTilesHTML, syncedLabel, togglePass, validEmail, volToRow, gateTouched } from './cloud.js';
import { acctRetry, acctSkel, removeVisitorAsk, manageExpos, syncExpoHeadline, acctButtons, acctGate, acctGateHTML, acctTabs, canCustomPlan, deregisterMyPledge, pledgeSectionHTML, profSectionBar, setProfSection, adminDataHTML, adminPostHTML, adoptChurch, afterMerge, applyRetention, churchAdminHTML, churchSearch, closeAcct, cloudAuthEvent, cloudInit, cloudPush, cloudRefresh, cloudSignIn, cloudSignOut, cloudSync, conflictOn, dropChurchData, fetchRows, gateBack, healthHTML, inChurch, joinChurch, leaveChurch, linkMember, linkVolunteer, loadAccount, manageChurch, markNotifsRead, memberRow, mergeRemote, myField, myPickPledge, myPledgeEdit, myPledgeSave, mySecondBooth, myTeamHTML, myToggleBooth, myToggleList, notifClose, notifCount, notifCountSoon, notifOpen, notifRefresh, notifStop, notifWatch, onRemoteChange, openAcct, openNotifs, platformHTML, pledgeHTML, profDeleteAsk, profDeleteGo, profDeleteTyped, profGate, profPassword, profileChanged, registerChurch, removeMember, renderAcct, renderNotifs, roleLabel, saveChurch, saveMyDetails, addPlatformAdmin, approveAssistant, pickWant, pickWantBooth, setAdminPost, wantText, expoAdminHTML, expoMemberHTML, expoDate, cancelExpo, checkWhileWaiting, newExpo, editExpo, expoField, expoStation, expoType, saveExpoForm, setExpoStatus, deleteExpoAsk, pledgeToExpo, pickExpo, setChurchStatus, setPaidUntil, planNoticeHTML, setMember, startRealtime, stopRealtime, pauseRealtime, teamAdd, teamRelease, teamShift, viewProfile, withdrawMyPledge } from './account.js';
import { QUEUE_FLOW, queueSync, nextFlowStation, qSelect, queueFlowStart, queueLeaveFor, qCapSet, qCan, qList, qMode, qStateBar, qStats, qs, queue, queueBack, queueCallNext, queueClearHistory, queueDone, queueDoneNext, queueFinishVisit, queueLineText, queueStripHTML, queueStripRefresh, queueStart, queueFinishHere, QUEUE_OF_READING, QUEUE_CHECKS, qChecksText, qCheckState, qCheckLine, queueConfirmGaps, queueCancelHere, queueNextInLine, qOverCount, queueJoin, queueRemove, queueServe, viewQueue, openBigScreen, closeBigScreen, qStations, qFlow, qStationsFetch, qMayEditStations } from './queue.js';
import { apkHref, updateInit, updateLater, updateNow, updateState, versionUrl } from './update.js';
import { closeHelp, HELP_PAGES, HELP_QUEUE_PHASES, HELP_TOPICS, helpHTML, openHelp } from './help.js';
import { answer, confirmAsk, setAutoAnswer } from './feedback.js';
import { blankCustomPlan, customPlanEdit, customPlanFromCurrent, customPlanHTML, customPlanTemplate, normaliseCustomPlan, parseCustomPlanFile } from './customPlan.js';

registerActions(ACTION_MAP);
initActions();
initKinds();
updateInit();          /* the server's build id vs this page's, and a worker waiting to take over */

/* Init — seed the volunteer roster before loading, so older saved payloads
   (which have no volunteers key) still keep a usable roster. */
JSON.parse(JSON.stringify(SEED_VOL)).forEach(v=>volunteers.push(v));
if(!loadPersisted()&&!hasSavedCopy())seedDemo();
loadSynced();
cloud.ready=cloud.mode;          /* a device that has been signed in before opens straight into its saved copy */
/* an offline boot still applies the 7-day rule (with the offline margin) before the saved copy is shown (HE-03) */
if(cloud.mode&&applyRetention()){if(!attendees.some(a=>a.id===state.activeId))state.activeId=(attendees[0]||{}).id||'';persistNow();}
installCrash(()=>render());      /* any uncaught error from here on shows the crash card, not a half-drawn page */
renderGate();
render();
/* the secure store cleared a saved copy it could not open (its key is gone): say so once, instead of opening on
   practice data with no word about it (F-2) */
const savedCopyDropped=(window.__secureDropped||[]).length>0;
if(savedCopyDropped)setTimeout(()=>toast('The saved copy on this phone could not be opened, so it was cleared. Sign in to download your church’s records again.',6000),0);
addEventListener('pagehide',()=>{if(cloud.user)saveSynced();});
addEventListener('online',()=>{if(!cloud.client)cloudInit();else if(cloud.user)cloudSync();});
addEventListener('offline',()=>{if(cloud.user)setCloud('offline');});   /* the network dropped: say so at once (U2) */
/* out of sight for two minutes: give the realtime connection back (pauseRealtime); back in sight: sync, which reopens it */
let hiddenT=0,lastBack=0,redrawPending=false,owedCount=0;
/* A finished sync settles only the redraws owed before it started. One owed while it ran (a second return inside 15 s)
   stays owed and is finished on the next focusout: the sync that clears it must not be one that began earlier (U8). */
const oweRedraw=()=>{redrawPending=true;owedCount++;};
const settleRedraw=pass=>{const owedBefore=owedCount;pass.then(()=>{if(owedCount===owedBefore)redrawPending=false;});};
document.addEventListener('visibilitychange',()=>{
 clearTimeout(hiddenT);
 if(document.hidden){hiddenT=setTimeout(()=>{if(document.hidden)pauseRealtime();},120000);return;}
 if(!cloud.user){oweRedraw();return;}   /* nothing will sync, so a hidden sketch change still owes a redraw (U8) */
 /* at most once every 15 s: a page that keeps coming to the front (a pane, a stuck screen) must not sync each time */
 if(Date.now()-lastBack<15000){oweRedraw();return;}   /* the redraw is skipped with the sync (U8) */
 lastBack=Date.now();settleRedraw(cloudSync());notifCountSoon();
});
addEventListener('focusout',()=>{if(redrawPending&&!document.hidden){redrawPending=false;cloudRefresh();}});   /* a redraw skipped while hidden finishes as soon as the secretary clicks away (U8) */
/* One timer, two speeds: once a minute while live updates arrive, every 20 s while they do not (refused past the
   Free plan's 200 connections, or dropped), so a desk stays current either way. Each tick is a few small
   changed-since requests; a desk still waiting for its first sync, or without data access, keeps the minute. */
let lastPoll=Date.now();
/* registered with the memory layer (nsmem.js), which pauses page timers while the app is hidden */
(window.NSMem?window.NSMem.every.bind(null,'page'):setInterval)(()=>{
 if(!cloud.user||document.hidden)return;
 if(navigator.onLine===false)return;   /* nothing to reach: the desk says Offline until the network is back (U2) */
 const fallback=cloud.ready&&!cloud.blocked&&cloud.liveSt!=='SUBSCRIBED';
 if(Date.now()-lastPoll<(fallback?20000:60000)-1000)return;
 lastPoll=Date.now();settleRedraw(cloudSync());
},20000);
if(!window.NEWSTART_NO_CLOUD)cloudInit();
/* What the guided tour (tutorial/tour.js) may drive: a few screen changes, and whether anyone is signed in — nothing
   that reads or changes visitor data. */
const __tourApi = Object.freeze({ toast, switchTab: t => /** @type {(t: string, noQueue?: boolean) => void} */ (switchTab)(t, true), qSelect, gateDemo, closeHelp, closeSwitcher, closeQueuePick, closeCloud, closeBigScreen, overlayOpened, overlayClosed,
  get cloud(){ return { user: cloud.user ? { signedIn: true } : null, mode: cloud.mode, demo: cloud.demo }; } });
/* One read-only picture of every state machine (STATE-MACHINES.md), for the smoke test and for agents. Dev/test builds only: it rides the internals object below. */
const stateSnapshot = () => ({ gate: gateState(), status: cloud.status, phase: cloud.phase, busy: cloud.busy, queued: cloud.againManual ? 'manual' : cloud.againPull ? 'pull' : cloud.again ? 'push' : '', blocked: cloud.blocked, acct: acctGate(), signedIn: !!cloud.user, live: cloud.liveSt, queue: { ready: qs.ready, live: qs.rt, busy: qs.busy } });
/* The smoke test (.smoke/harness.js) reaches the internals through this one object. */
const internals = { toast, closeSwitcher, closeQueuePick, overlayOpened, overlayClosed, triageShares, spectrumHTML, removeVisitorAsk, queueLeaveFor, manageExpos, syncExpoHeadline, hasAction, setAutoAnswer, confirmAsk, answerConfirm: answer, deregisterMyPledge, pledgeSectionHTML, profSectionBar, setProfSection, updateInit, updateNow, updateLater, updateState, apkHref, versionUrl, openHelp, closeHelp, helpHTML, HELP_PAGES, HELP_QUEUE_PHASES, HELP_TOPICS, getTheme, setTheme, toggleTheme, dispatch, get installEvt(){return installEvtLive;}, installApp, setInstallEvt, IS_APP, appCopyOf, installBlock, SB_LIB, SRI, authRedirect, loadScript, scriptTimes, printCard, setVolTab, volunteers, attendees, state, SEED_VOL, BOOTHS, BADGE_TIERS, EXPO_UPCOMING, AVAIL, SKILLS, STATUS_UI, showCrash, hideCrash, crashAction, pledgeHTML, myPledgeSave, myPledgeEdit, withdrawMyPledge, linkVolunteer, myField, myPickPledge, myToggleList, myToggleBooth, mySecondBooth, myTeamHTML, teamAdd, teamRelease, teamShift, mayPlace, isAdminAcct, canCustomPlan, myLeadBooth, openPlaceSheet, closePlaceSheet, placeMove, placeSwap, placeRelease, placeLead, notifRefresh, notifCount, notifCountSoon, notifWatch, notifStop, openNotifs, notifClose, notifOpen, markNotifsRead, renderNotifs, badgeTier, nextTier, tierProgress, volHours, volExpos, volLevel, volYears, VOL_LEVEL_MAX, needsRegistration, helpersAt, boothLabel, boothHue, staffedCount, esc, render, setVol, openVolReg, startNewVolunteer, saveVolunteer, toggleDraftList, toggleDraftBooth, pickSecondBooth, toggleShift, logExpoEntry, saveExpoEntry, removeExpoEntry, exportVolCSV, persistNow, loadPersisted, resetDemo, AV, pickVolunteer, openSwitcher, openVolSwitcher, openVolModal, switchTab, daysTo, volRow, medalHTML, tierRemaining, registerSubmit, nextBadge, csvCell, closeVolReg, todayStr, switchToVol, toggleReg, viewHome, viewCare, buildPrintCard, openWhatsApp, viewResults, viewPlan, viewScreen, viewMetric, viewSend, migrateAttendee, migrateVolunteer, onStep, onStationInput, onStationCommit, openMetric, metricBack, confirmResults, editReadings, cancelReg, cat, healthAge, projection, exportCSV, exportXLSX, exportPrayerCSV, followUpRows, xlsxBuild, qStartAsk, qLeaveServing, qPruneHistory, qHistCap, nsAuthTimer, qAfter, redFlag, doneCount, bmi, firstName, initials, careNotes, cloud, cloudInit, cloudSync, cloudPush, qCapSet, cloudDirtyList, cloudPending, cloudSignOut, cloudAuthEvent, cloudSignIn, onRemoteChange, KINDS, sigOf, isSeedRow, mergeRemote, renderCloudBody, setCloud, approveStaff, gateBusy, syncChrome, syncStatusText, syncTilesHTML, syncedLabel, startRealtime, stopRealtime, pauseRealtime, saveSynced, loadSynced, viewNoVisitor, CLOUD_UI, attToRow, volToRow, rowToAtt, rowToVol, openCloud, closeCloud, afterMerge, showAllCare, filterVisitors, visitorsToShow, fetchRows, gateState, renderGate, gateTouched, gateDemo, togglePass, gateView, cloudSignUp, cloudResend, cloudForgot, cloudNewPassword, passwordProblem, validEmail, waNumber, waMessage, sendWhatsApp, openEmail, sendEmail, mailtoHref, toggleInterest, onPrayer, reservePouch, followUpCard, INT, queue, qs, queueJoin, queueCallNext, queueServe, queueDone, queueDoneNext, queueClearHistory, queueFinishVisit, queueLineText, queueStripHTML, queueStripRefresh, queueStart, queueFinishHere, QUEUE_OF_READING, QUEUE_CHECKS, qChecksText, qCheckState, qCheckLine, queueConfirmGaps, queueCancelHere, queueNextInLine, qOverCount, queueBack, queueRemove, qStats, qList, qMode, qCan, queueSync, viewQueue, openBigScreen, closeBigScreen, cheapDay, cheapLine, foodPriceOf, foodKeyOf, FOOD_PRICES, money, closeWhatsApp, planNeeds, bpStage, PROTOCOLS, BOOK_REF, autoProtocol, costOf, BOOK2_REF, BOOK3_REF, BOOK4_REF, refLabel, planBooks, planCredit, HELP_LINE, acctGate, acctGateHTML, loadAccount, openAcct, closeAcct, renderAcct, acctTabs, acctButtons, joinChurch, memberRow, churchAdminHTML, platformHTML, adminDataHTML, roleLabel, adminPostHTML, registerChurch, leaveChurch, saveMyDetails, churchSearch, setMember, linkMember, removeMember, addPlatformAdmin, approveAssistant, pickWant, pickWantBooth, setAdminPost, wantText, expoAdminHTML, expoMemberHTML, expoDate, cancelExpo, checkWhileWaiting, newExpo, editExpo, expoField, expoStation, expoType, saveExpoForm, setExpoStatus, deleteExpoAsk, pledgeToExpo, pickExpo, setChurchStatus, setPaidUntil, planNoticeHTML, manageChurch, saveChurch, inChurch, conflictOn, dropChurchData, adoptChurch, healthHTML, planFor, PRICE_DATE, ACTIONS, FOOD_WHY, urgentOf, DISCLAIMER, PRECAUTIONS, openFood, closeFood, problemOf, churchPlanList, chooseChurchPlan, churchPlanFor, customPlanFor, editChurchPlan, churchPlansBox, saveChurchPlan, deleteChurchPlan, DEMO_CHURCH_PLANS, followupList, chooseFollowup, setFollowup, makeInvite, cancelInvites, pendingInvite, QUEUE_FLOW, nextFlowStation, qSelect, queueFlowStart, inviteOwner, setInviteOwner, INVITE_KEY, blankCustomPlan, normaliseCustomPlan, parseCustomPlanFile, customPlanEdit, customPlanFromCurrent, customPlanHTML, customPlanTemplate, timedFetch, netTimes, netSlowCount, isTimeoutErr, acctSkel, acctRetry, clearVisitorSearch, health, noteHealth, healthReset, healthTest, statusPanelHTML, homeHealthHTML, acctHealthHTML, qStateBar, SERVE_TABS, viewProfile, profGate, gateBack, profPassword, profDeleteAsk, profDeleteTyped, profDeleteGo, profileChanged, passwordCheck, savePassword, applyRetention, graceDays: GRACE_DAYS, retentionYears: RETENTION_YEARS, retention: { visitIsOld, hasReadings, followedUp, clearReadings, withoutOldReadings, readingsGone, noteServerTime, clockKnown }, pruneRemote, hasSavedCopy, qStations, qFlow, qStationsFetch, qMayEditStations, chooseChurch, changeChurch, stateSnapshot };
/* __NEWSTART.__internals is the whole app only in a development/test build (nsmem.js NS_DEV_BUILD, off in source and
   in every release; tools/build.js turns it on only with NS_DEV_BUILD=1), and then only while signed out in practice
   mode. Everywhere else it is the tour's small API above. Decided on every access, so signing in closes it at once. */
const devInternals = () => !!(window.NSMem && window.NSMem.devBuild && !cloud.user && !cloud.mode);
const pick = () => devInternals() ? internals : __tourApi;
export const __internals = new Proxy({}, {
  get: (_, k) => Reflect.get(pick(), k),
  has: (_, k) => k in pick(),
  ownKeys: () => Reflect.ownKeys(pick()),
  getOwnPropertyDescriptor: (_, k) => { const d = Object.getOwnPropertyDescriptor(pick(), k); return d && { ...d, configurable: true }; },
  /* Read-only from outside, like a frozen object: no adding, replacing or deleting entries. */
  set: () => false, defineProperty: () => false, deleteProperty: () => false, setPrototypeOf: () => false
});
