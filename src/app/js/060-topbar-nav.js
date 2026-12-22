/* ---------- Top bar & nav ---------- */
const NAV = [["explore","home","Home"],["find","search","Find a pool"],["start","pluscircle","Start a pool"],["rides","ticket","My rides"],["board","chat","Pool chat"]];
function renderTop(){
  paintLook();
  const unreadChat = myPools().some(p => p.unread > 0);
  $("#topNav").innerHTML = NAV.map(n => '<a href="#'+n[0]+'"'+(state.view===n[0]?' aria-current="page"':'')+'>'+ic(n[1],18)+'<span class="lbl">'+n[2]+'</span>'+(n[0]==="board"&&unreadChat?'<span class="dot-badge" aria-label="new messages"></span>':'')+'</a>').join("");
  const TABS = [["explore","home","Home"],["find","search","Search"],["start","plus","Start a pool"],["board","chat","Chats"],["rides","ticket","Rides"]];
  $("#tabNav").innerHTML = TABS.map(n => '<a href="#'+n[0]+'"'+(n[0]==="start"?' class="start-tab" aria-label="Start a pool"':'')+(state.view===n[0]?' aria-current="page"':'')+'>'+ic(n[1],22)+'<span>'+n[2]+'</span>'+(n[0]==="board"&&unreadChat?'<span class="dot-badge"></span>':'')+'</a>').join("");
  const wb = $("#womenBtn");
  wb.innerHTML = ic("users",16)+'<span class="lbl">Women only</span>';
  wb.setAttribute("aria-pressed", String(state.womenMode));
  if (me){
    $("#meSlot").innerHTML = '<div style="display:flex;gap:8px;align-items:center"><a class="me-chip" href="#profile">'+avatar("me","sm")+'<span class="txt"><span class="nm">'+esc(me.name)+'</span><span class="vf">UPES student, verified</span></span></a><button class="icon-btn" type="button" id="signOut" aria-label="Sign out">'+ic("logout",18)+'</button></div>';
    $("#signOut").addEventListener("click", signOut);
  } else {
    $("#meSlot").innerHTML = '<button class="btn btn-primary btn-sm" type="button" id="signInTop">'+(authState()==="needsProfile" ? "Finish sign-up" : "Sign in")+'</button>';
    $("#signInTop").addEventListener("click", () => requireSignIn(null));
  }
  renderBell();
}
$("#womenBtn").addEventListener("click", function(){
  if (state.womenMode){ state.womenMode = false; renderTop(); renderView(); toast("Showing all pools."); return; }
  requireSignIn(function(){
    if (!canWomen()){ openWomenCheck(); return; }
    state.womenMode = true; renderTop(); renderView(); toast("Showing women-only pools.");
  });
});

