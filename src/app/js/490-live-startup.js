/* start-up */
async function initLive(){
  const done = () => document.documentElement.classList.remove("booting");
  const guard = setTimeout(done, 7000);
  try {
    if (!window.supabase || !window.supabase.createClient) throw new Error("library missing");
    const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    /* Is the server there, and which updates does it have? One call to db_features(), which visitors can always
       make (since update 14 they can't read the pools table). */
    const probe = await sb.rpc("db_features");
    if (probe.error) throw probe.error;
    LIVE.sb = sb; setMode("live");
    if (probe.data && typeof probe.data === "object") LIVE.features = probe.data;
    $$("[data-live-text]").forEach(el => { el.textContent = el.dataset.liveText; });
    $("#siCode").maxLength = 8;
    const s = await sb.auth.getSession();
    const session = s && s.data && s.data.session;
    if (session){
      LIVE.uid = session.user.id; LIVE.email = session.user.email || "";
      // a profile that didn't load isn't "no profile" (see liveAfterAuth): the student is told, and Sign in tries again
      try { const prof = await liveLoadProfile(); if (prof) me = Object.assign({}, ME_DEFAULTS, prof); } catch(e){ LIVE.profileErr = true; }
      if (me) liveAdminCheck();
    }
    await liveLoad();
    sb.auth.onAuthStateChange((event, sess) => {
      setTimeout(() => {
        if (event === "SIGNED_OUT" && (me || LIVE.uid)){ me = null; LIVE.uid = null; LIVE.email = ""; state.notifs = []; state.blocked = []; state.isAdmin = false; thanksReset(); LIVE.profileErr = false; renderTop(); liveRefresh(); }
        else if (event === "SIGNED_IN" && sess && !LIVE.uid && !LIVE.authBusy){ LIVE.uid = sess.user.id; LIVE.email = sess.user.email || ""; liveAfterAuth(); }
      }, 0);
    });
    liveWatch();
  } catch(e){
    if (LIVE_FALLBACK === "error"){ pools.length = 0; setMode("down"); liveRetry(); }
    else setMode("demo");
  }
  clearTimeout(guard); done();
  renderTop(); renderView();
  sharedReady = true; openSharedPool();
  phoneCheck();
  pushInit();
  if (LIVE.on && LIVE.uid && !me){ if (LIVE.profileErr) toast(PROFILE_LOST); else requireSignIn(null); }
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") window.__ts = {LIVE:LIVE, refresh:liveRefresh, setMe:p => { me = p ? Object.assign({}, ME_DEFAULTS, p) : null; }, pools:pools, state:state, pushInit:pushInit};
}

