PAGE.runs = true;   // the whole page is here (006-stuck-page)

/* ---------- The app's connection, and two small helpers ---------- */
/* on: the real site (false: sample data). mode: see setMode (400-live-state). sb: the connection (makeClient).
   wait: a promise while the app is still starting; what needs the sign-in waits for it (whenStarted, 490-live-startup).
   blank: no board has loaded yet, so the pages show placeholders (notYet, 085-placeholders). boardAt: when the board on the page
   was loaded. saved: it's the one this phone had saved, and none has loaded since (425). sick: the server did answer, but with a
   fault of its own. noSignal: the demo plays being without signal (220). */
const LIVE = {mode:"demo", on:false, down:false, wait:null, blank:false, tries:0, sb:null, uid:null, email:"", timer:null, boardAt:0, saved:false, sick:false, noSignal:false, authBusy:false, profileErr:false, fails:0, codeSentAt:0, serverReads:{}, names:{}, news:[], notifsLoaded:false, rt:{}, channels:[], listens:0, features:null, lost:{blocks:false, notices:false}};
const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const MIN = 60000;
