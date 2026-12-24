/* ---------- ARIS celebrates a full pool (v33) ---------- */
let arisPopPool = null, fullSeen = null, fullSeenUid = null, arisWaiting = null;
function celebrateFull(p){
  if (!p || arisPopPool === p.id) return;
  /* Something else is on screen (a box, sign-in, Wrapped or another "Pool full!"): wait until it closes (v34). */
  if (dialogBusy()){ arisWaiting = p.id; return; }
  let el = $("#arisPop");
  if (!el){
    el = document.createElement("div"); el.id = "arisPop"; el.className = "aris-pop"; el.hidden = true;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "arisPopTitle");
    el.innerHTML = '<div class="aris-pop-card"><button class="aris-pop-x" type="button" data-aris-close aria-label="Close">'+ic("x",20)+'</button><img src="aris-peace.webp" alt="ARIS showing a peace sign" width="140" height="297"><h2 id="arisPopTitle">Pool full!</h2><p id="arisPopText"></p><button class="btn btn-primary" type="button" data-aris-go>Agree on the fare</button></div>';
    document.body.appendChild(el);
    el.addEventListener("click", e => {
      if (e.target === el || e.target.closest("[data-aris-close]")){ closeArisPop(); return; }
      if (e.target.closest("[data-aris-go]")){ const id = arisPopPool; closeArisPop(); if (id){ state.boardPool = id; state.boardTab = "split"; go("board"); } }
    });
    el.addEventListener("keydown", e => { if (e.key === "Escape") closeArisPop(); });
  }
  arisPopPool = p.id;
  const c = cap(p);
  $("#arisPopText").textContent = c + " of " + c + " seats taken. " + (p.host === "me" ? "You’re the host, so you book the cab" : firstName(p.host) + " is the host and books the cab") + ", unless you agree otherwise.";
  el.hidden = false; cover(el, true); setTimeout(() => { const b = $("[data-aris-go]", el); if (b) b.focus(); }, 60);
  burstCenter();
}
function closeArisPop(){ const el = $("#arisPop"), was = !!(el && !el.hidden); if (was){ el.hidden = true; cover(null, false); } arisPopPool = null; if (was || arisWaiting) flushAris(); }
/* Shows a "Pool full!" that was waiting, once nothing else is on screen and the pool is still yours and still full. */
function flushAris(){
  setTimeout(() => {
    if (!arisWaiting || dialogBusy()) return;
    const p = findPool(arisWaiting); arisWaiting = null;
    if (p && isMember(p) && !p.cancelled && !isDeparted(p) && free(p) === 0) celebrateFull(p);
  }, 300);
}
/* Live site: a pool you're in fills up while the app is open (the first look only remembers what's full).
   The list belongs to one student: if someone else is signed in now, it starts again (v34). */
function checkNewlyFull(){
  const full = myPools().filter(p => !isDeparted(p) && free(p) === 0).map(p => p.id);
  if (fullSeen === null || fullSeenUid !== LIVE.uid){ fullSeen = new Set(full); fullSeenUid = LIVE.uid; return; }
  const fresh = full.filter(id => !fullSeen.has(id));
  full.forEach(id => fullSeen.add(id));
  if (fresh.length) celebrateFull(findPool(fresh[0]));
}

