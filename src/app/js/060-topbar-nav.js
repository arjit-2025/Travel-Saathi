/* ---------- Top bar & nav ---------- */
/* The lines under the top bar (sample data, lost connection, new terms) come and go. The pool chat, which fills the screen,
   leaves room for them (--notes in 100-pool-chat.css). */
if (window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty("--notes", $("#notes").offsetHeight + "px")).observe($("#notes"));
/* The links themselves are in shell.html, so they show before this code has arrived. Nothing here is written again unless it
   changed: the keyboard keeps its place, and nothing flickers. */
function renderTop(){
  paintLook();
  document.documentElement.classList.toggle("visitor", !me && !waitingForMe());
  const unread = myPools().some(p => p.unread > 0);
  $$("#topNav a, #tabNav a").forEach(a => { if (a.hash === "#"+state.view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  $$("#topNav .dot-badge, #tabNav .dot-badge").forEach(d => { d.hidden = !unread; });
  $("#womenBtn").setAttribute("aria-pressed", String(state.womenMode));
  paint($("#meSlot"), me ?
      '<div style="display:flex;gap:8px;align-items:center"><a class="me-chip" href="#profile" aria-label="Profile, '+esc(me.name)+'">'+avatar("me","sm")+'<span class="txt"><span class="nm">'+esc(me.name)+'</span><span class="vf">UPES student, verified</span></span></a><button class="icon-btn" type="button" id="signOut" aria-label="Sign out">'+ic("logout",18)+'</button></div>'
    : waitingForMe() ? '<span class="me-chip ghost" aria-hidden="true"><i></i></span>'   // signed in on this device, but the app doesn't know yet who it is
    : '<button class="btn btn-primary btn-sm" type="button" id="signInTop">'+(authState()==="needsProfile" ? '<span class="wide">Finish sign-up</span><span class="narrow">Sign up</span>' : "Sign in")+'</button>');
  renderBell(); docsCheck(); paintNet();
}
$("#meSlot").addEventListener("click", e => { if (e.target.closest("#signInTop")) requireSignIn(null); else if (e.target.closest("#signOut")) signOut(); });
$("#womenBtn").addEventListener("click", function(){
  if (state.womenMode){ state.womenMode = false; renderTop(); renderView(); toast("Showing all pools."); return; }
  requireSignIn(function(){
    if (!canWomen()){ openWomenCheck(); return; }
    state.womenMode = true; renderTop(); renderView(); toast("Showing women-only pools.");
  }, SAY_WOMEN);
});

