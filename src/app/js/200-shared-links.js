/* ---------- Shared pool links (app.html#pool=ID) ---------- */
let sharedPool = null, sharedReady = false;
function openSharedPool(){
  if (!sharedPool) return;
  const p = findPool(sharedPool);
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

