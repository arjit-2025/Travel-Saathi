/* start-up (v56)
   The page is already showing, with placeholders where the pools will come. A visitor's board comes from the early questions
   (005-opening) and waits for nothing else. With a sign-in saved on this device, the library reads it first; then the profile
   and the student's board are asked for at the same time. When something fails, the app tries again by itself until it works.
   It never reloads the page for that, so what a student has typed stays. */
const TRY_AGAIN = [1500, 3000, 6000, 12000, 20000];   // the waits between tries; the last one repeats
let tryNow = null, afterStart = null;
async function initLive(){
  if (LIVE_FALLBACK === "demo" && !libraryHere()){ startDone(); return; }   // sample data: nothing to wait for
  let ready; LIVE.wait = new Promise(yes => { ready = yes; });
  if (pushPrefGet("ts-leaving")){ LIVE.cutShort = true; SESSION.finish(); }   // "Sign out" was tapped last time and the tab closed before it was done
  SESSION.open();
  $("#siCode").maxLength = 8;
  // the student's own ride as this phone saved it (425): at once when the phone knows that it has no connection, or else when nothing has
  // come through five seconds after the page was opened. The tries go on, and the board takes its place as soon as it's here
  if (navigator.onLine === false) showSaved("stale");
  const saved = setTimeout(() => { if (LIVE.blank) showSaved("slow"); }, Math.max(0, SAVED_AFTER - performance.now()));
  const slow = setTimeout(() => { if (LIVE.mode === "starting") setMode("slow"); }, 8000);
  // nothing has come through for 20 seconds: say so, while the tries go on (v57: they can take three times 20 seconds)
  const none = setTimeout(() => { if (LIVE.mode === "slow"){ document.documentElement.classList.remove("booting"); setMode(LIVE.blank ? "down" : "stale"); renderTop(); renderView(); } }, 20000);
  for (LIVE.tries = 0; ; LIVE.tries++){
    try { await startLive(); break; }
    catch(e){
      if (LIVE_FALLBACK === "demo"){ setMode("demo"); break; }
      LIVE.sick = !noAnswer(e) && !/library missing/.test(e && e.message);
      if (showSaved("stale") || LIVE.tries){   // one failure can be a hiccup; from the second one on, the page says so. A saved ride needn't wait for that
        document.documentElement.classList.remove("booting");
        setMode(LIVE.blank ? "down" : "stale"); renderTop(); renderView();
      }
      await pause(TRY_AGAIN[Math.min(LIVE.tries, TRY_AGAIN.length - 1)]);
    }
  }
  clearTimeout(saved); clearTimeout(slow); clearTimeout(none); LIVE.wait = null; ready();
  startDone();
}
async function startLive(){
  const early = {features:OPENING.features, board:OPENING.board}; OPENING.features = OPENING.board = null;   // good for one try
  if (early.features) askFeatures(early.features);
  // a visitor's board shows as soon as it's here, whether or not the library is
  const shown = !early.board ? false : inTime(early.board).then(rows => { takeBoard({pools:rows || []}, null); boardHere(); return true; }, () => false);
  const sb = await connect(); let who = await savedStudent(), got = null, lost = null;
  if (me && (!who || who.id !== LIVE.uid)) forgetStudent();   // the saved ride is on the page, but that sign-in is over
  if (!who) dropSaved();
  if (who){
    got = await inTime(Promise.all([liveLoadProfile(who.id, who.email).catch(e => { lost = e; return null; }), askBoard(who.id)]));
    if (LIVE.leaving || SESSION.shut) throw new TypeError("Failed to fetch");   // signed out meanwhile, on the saved ride: the next try starts as a visitor
    if (!got[0] && !lost && await accountGone()){   // deleted on another phone, or by the site owner (482): this phone lets go of it, too
      await endSession(); SESSION.open(); if (me) forgetStudent(); dropSaved(); forgetAccount(who.id); who = null;
      toast("You’re signed out, because this account was deleted.");
    }
  }
  if (who){
    // a profile that didn't load isn't "no profile" (see liveAfterAuth): the student is told, and Sign in tries again. The saved one is as good
    const prof = got[0] || lost && me, board = prof ? got[1] : await inTime(askBoard(null));
    if (me && !prof) forgetStudent();
    LIVE.uid = who.id; LIVE.email = who.email || ""; LIVE.profileErr = !!lost && !prof;
    if (prof){ const back = !me; me = Object.assign({}, ME_DEFAULTS, prof); if (back) unsentBack(); }   // on the saved ride they're back already (showSaved)
    takeBoard(board, me ? who.id : null); boardHere(); keepSoon(board, me && who.id);
    if (me){ liveAdminCheck(); sendLate(); postBack(); }
  } else if (!(await shown)){
    const board = await inTime(askBoard(null)); takeBoard(board, null); boardHere();
  }
  if (!LIVE.features) askFeatures();
  sb.auth.onAuthStateChange((event, sess) => {
    setTimeout(() => {
      if (event === "SIGNED_OUT" && (me || LIVE.uid) && !LIVE.leaving){ forgetStudent(); liveListen(); renderTop(); liveRefresh(); }   // in another tab, or the sign-in ended by itself
      else if (event === "SIGNED_IN" && sess && !LIVE.uid && !LIVE.authBusy && !LIVE.leaving){ SESSION.open(); LIVE.uid = sess.user.id; LIVE.email = sess.user.email || ""; liveAfterAuth(); }
    }, 0);
  });
  liveWatch();
}
/* The library, and one client for the whole visit. */
async function connect(){
  if (!libraryHere()){
    if (!OPENING.library) OPENING.library = loadLibrary();
    OPENING.library.catch(() => { OPENING.library = null; });   // the next try loads it again
    await inTime(OPENING.library);
  }
  if (!LIVE.sb || LIVE.sb === NO_LINE) LIVE.sb = makeClient();
  return LIVE.sb;
}
/* Who is signed in on this device: {id, email}, or null. A sign-in that couldn't be renewed because of the connection is
   still there: that's a failed try, not "signed out". */
async function savedStudent(){
  const r = await inTime(LIVE.sb.auth.getSession());
  if (r.error && savedSignIn()) throw r.error;
  return (r.data && r.data.session && r.data.session.user) || null;
}
/* Which updates the database has, and its limits. Nothing waits for these: until they're here the app uses its own numbers
   (timing), and the next refresh asks again. */
let askingFeatures = false;
async function askFeatures(early){
  if (askingFeatures) return;
  askingFeatures = true;
  try {
    const f = early ? await early : await LIVE.sb.rpc("db_features").then(r => { if (r.error) throw r.error; return r.data; });
    if (!f || typeof f !== "object") return;
    LIVE.features = f;
    if (["privacy", "delete", "profile"].indexOf(state.view) >= 0) renderView();   // the pages that name the limits, and the one with "Your data"
    if (state.view === "start") checkWaiting();
  } catch(e){}
  finally { askingFeatures = false; }
}
/* The first board is here: it takes the place of the placeholders. */
function boardHere(){
  if (LIVE.mode === "down" || LIVE.mode === "stale") toast("Back online.");
  OPENING.saved = LIVE.blank = false; setMode("live"); checkNewlyFull();
  renderTop(); renderView(); openSharedPool(true);
}
function startDone(){
  document.documentElement.classList.remove("booting");
  phoneCheck(); pushInit();
  if (LIVE.on && LIVE.uid && !me){ if (LIVE.profileErr) toast(PROFILE_LOST); else if (!dialogBusy()){ const c = tabKept("ts-code") || {}; requireSignIn(thenDo(c.then), {then:c.then}); } }
  else if (LIVE.on) reopenCode();
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") window.__ts = {LIVE:LIVE, refresh:liveRefresh, setMe:p => { me = p ? Object.assign({}, ME_DEFAULTS, p) : null; }, pools:pools, state:state, pushInit:pushInit};
}
/* The wait between two tries. It ends early when the connection is back, the page is opened again or "Try again" is tapped;
   a page nobody looks at waits until somebody does. */
function pause(ms){
  return new Promise(go => {
    const next = () => { if (document.hidden) return; clearTimeout(t); tryNow = null; go(); }, t = setTimeout(next, ms);
    tryNow = next;
  });
}
["online", "visibilitychange"].forEach(ev => (ev === "online" ? window : document).addEventListener(ev, () => { if (tryNow) tryNow(); }));
/* "Try again" where the pools should be: the placeholders come back while it tries, also when a try is under way already. */
function retry(){
  if (LIVE.wait){ if (LIVE.blank) setMode("starting"); renderView(); if (tryNow) tryNow(); }
  else if (LIVE.on){ LIVE.fails = 0; renderView(); liveRefresh(); }
}
/* Something that needs the student, tapped while the app is still finding out who that is: done as soon as it knows. Only the
   last tap counts. */
function whenStarted(fn){
  if (!waitingForMe()) return false;
  if (!afterStart) LIVE.wait.then(() => { const f = afterStart; afterStart = null; f(); });
  afterStart = fn; toast("One moment, connecting…");
  return true;
}
/* For a visitor who is quicker than the start-up: waits for the connection, a few seconds at most. */
async function connected(){ if (LIVE.wait) await Promise.race([LIVE.wait, waitFor(12000)]); return !!LIVE.sb && LIVE.sb !== NO_LINE; }
