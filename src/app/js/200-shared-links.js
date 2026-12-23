/* ---------- Shared pool links (app.html#pool=ID) ---------- */
let sharedPool = null, sharedReady = false;
function openSharedPool(){
  if (!sharedPool) return;
  const p = findPool(sharedPool);
  if (sharedReady && !me && !LIVE.down && (!p || p.women)){ sharedSignIn(sharedPool); return; }
  if (!p){
    if (sharedReady){ sharedPool = null; history.replaceState(null, "", location.pathname + location.search + "#explore"); toast("That pool isn’t on the board any more. Here are the open pools."); }
    return;
  }
  sharedPool = null;
  history.replaceState(null, "", location.pathname + location.search + "#explore");
  if (p.cancelled){ toast("That pool was cancelled. Here are the open pools."); return; }
  if (isDeparted(p)){ toast("That pool has already left. Here are the open pools."); return; }
  openDialog(isMember(p) ? "Your pool" : "A pool shared with you", '<div class="shared-pool">'+poolCard(p)+'</div>',
    body => $$("[data-board]", body).forEach(el => el.addEventListener("click", closeDialog)));
}
/* A link to a pool a visitor can't see (v55): it may be a women-only pool, or it has left. After sign-in the link is
   opened again, once the board has loaded for this student. */
function sharedSignIn(id){
  sharedPool = null;
  history.replaceState(null, "", location.pathname + location.search + "#explore");
  openDialog("A pool shared with you",
    '<p style="margin:0 0 8px">Sign in with your UPES email to see it.</p><p class="hint" style="margin:0">Some pools, like women-only ones, show only to signed-in students. If it has already left, you’ll see the open ones.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Not now</button><button class="btn btn-primary" type="button" id="sharedIn">Sign in</button></div>',
    body => $("#sharedIn", body).addEventListener("click", () => { closeDialog(); requireSignIn(async () => {
      for (let i = 0; LIVE.on && i < 3 && !findPool(id); i++) await liveRefresh();
      sharedPool = id; openSharedPool();
    }); }));
}

