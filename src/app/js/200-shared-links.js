/* ---------- Opening one pool: from a shared link (app.html#pool=ID), a phone notification or the bell ---------- */
/* The pool of a link that waits to be opened. chat: a message rang (app.html#chat=ID), so it's the chat itself, also while a fare
   plan waits. looked: the board was asked for once more, just for this link. */
let sharedPool = null; const LINK = {chat:false, looked:false};
/* Opens the linked pool. Until the board is here it only waits: the start-up and every refresh call this again. fresh: the board has
   just come. A pool that isn't on an older one may simply be too new for it, when the phone had the app in the background: then the
   app looks once more before it says that the pool is gone (v58). */
function openSharedPool(fresh){
  if (!sharedPool || LIVE.blank) return;
  const id = sharedPool, p = findPool(id);
  if ((LIVE.fails || LIVE.saved) && !(p && isMember(p))) return;   // without a connection only a pool I'm in can open (v59); the others wait
  if (!p && LIVE.on && !fresh && !LINK.looked){ LINK.looked = true; liveRefresh(); return; }
  sharedPool = null;
  history.replaceState(null, "", location.pathname + location.search + "#explore");
  if (!me && LINK.chat) requireSignIn(() => openPool(id, "Your pool", "chat"), {say:"Sign in with your UPES email to open the chat of your pool.", then:"pool "+id});
  else if (!me && (!p || p.women)) sharedSignIn(id); else openPool(id, "A pool shared with you", LINK.chat ? "chat" : "");
}
/* A pool you're in opens at its chat, also after it has left (v57), or at its fare plan while that waits for your yes: phone
   notifications are links like this one, and a plan often comes after the ride. Any other pool shows as a card you can join, and
   with a full one come the pools that go the same way. tab: the part of your own pool to open ("chat", "split"). */
function openPool(id, title, tab){
  const p = findPool(id);
  if (p && isMember(p) && !p.cancelled){ state.boardPool = id; state.boardTab = tab || (planState(p) === "proposed" && p.plan.accepted.indexOf("me") < 0 ? "split" : "chat"); go("board"); return; }
  if (p && fellThrough().indexOf(p) >= 0){ state.ridesTab = "active"; go("rides"); return; }
  if (!p || isDeparted(p) || forWomen(p)){
    openDialog("This pool isn’t open any more", '<p style="margin:0">It has left or was cancelled, or it’s for women students only. Maybe someone else is going your way.</p>'+
      '<div class="dlg-foot"><a class="btn btn-ghost" href="#start">Start a pool</a><a class="btn btn-primary" href="#find">Find a pool</a></div>', closeOnLeave);
    return;
  }
  const full = !free(p), others = full ? openPools().filter(x => x !== p && !isMember(x) && free(x) > 0 && routeMatches(x, p.from, p.to)).slice(0, 3) : [];
  openDialog(title, '<div class="shared-pool">'+poolCard(p)+(!full ? "" : others.length ? '<h3 class="box-h">It’s full. These go the same way:</h3>'+others.map(x => poolCard(x)).join("")
      : '<p class="sp-full"><b>It’s full,</b> and nobody else is going this way yet. Start the next pool, or get told when someone does.</p>')+'</div>'+
    (full ? '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-act="alertLike" data-id="'+p.id+'">'+ic("bell",16)+'Get notified</button><button class="btn '+(others.length ? "btn-ghost" : "btn-primary")+'" type="button" data-act="startLike" data-id="'+p.id+'">Start a pool</button></div>' : ""), closeOnLeave);
}
/* A link in the box to another page closes the box. */
function closeOnLeave(body){ $$('a[href^="#"]', body).forEach(a => a.addEventListener("click", closeDialog)); }
/* The same trip as this pool's, for a search, an alert or a new pool. A visitor's board has places only to about a kilometre
   (visitor_pools), so for them only the common places count. */
function sameTrip(p){
  const place = x => me ? Object.assign({}, x) : placeFromKey(x.key) || SPOTS.find(s => s.name === x.name) || null;
  return {from:place(p.from), to:place(p.to), date:isoDate(p.time)};
}
/* A link to a pool a visitor can't see (v55): it has left or was cancelled, or it's a women-only pool. The app can't tell which, so it
   says so before anyone signs in for nothing (v57). After sign-in the link is opened again, once the student's own board is here. */
function sharedSignIn(id){
  openDialog("This pool isn’t on the open board",
    '<p style="margin:0">It has probably left, or was cancelled. If it’s a women-only pool, it shows once you sign in.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" id="sharedIn">Sign in</button><a class="btn btn-primary" href="#find">See open pools</a></div>',
    body => { closeOnLeave(body); $("#sharedIn", body).addEventListener("click", () => { closeDialog(); requireSignIn(async () => {
      if (LIVE.on && !findPool(id)) await liveRefresh();
      sharedPool = id; LINK.chat = false; openSharedPool(true);
    }, {say:"Sign in with your UPES email to see the pool you were sent.", then:"pool "+id}); }); });
}
