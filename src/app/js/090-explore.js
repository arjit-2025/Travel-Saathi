/* ---------- Home (Explore) ---------- */
/* Home does one job (v40): search, your next ride, and the next few pools you can join. */
function greeting(){ return me && me.name ? "Hello, " + me.name.split(" ")[0] : "Hello"; }
const START_PROMO = '<div class="start-promo"><span class="sp-ic">'+ic("plus",20)+'</span><b>Nobody going your way yet?</b>'+
  '<p>Start a pool in under a minute, then share the link in your hostel group.</p><a class="btn btn-primary" href="#start">Start a pool</a>'+
  '<a class="board-link" href="#board">Already in a pool? Open your chat</a></div>';
/* Beside the search: your next ride if you're in one, otherwise an invitation to start a pool (v35). On phones and tablets
   everything is in one column: there the invitation stands below the pools (v56), which are what a student comes to see. The
   class no-ride on <html> decides (050-home). This device remembers how long your next ride stays here (ts-ride), so 005-opening
   can leave room for it, or not, before the app knows; signing out forgets it. The ticket itself is in 095. */
function renderHomeSide(list){
  const box = $("#homeSide");
  if (waitingForMe()){ paint(box, '<div class="start-promo ghost" aria-hidden="true">'+ghostLines(4)+'</div>'); return; }
  const next = ridesNearest()[0], gone = fellThrough();   // cancelled under me (235)
  document.documentElement.classList.toggle("no-ride", !next && !gone.length);
  document.documentElement.classList.toggle("ride-day", !!next && ticketFirst(+next.time));   // on phones the ticket stands above the search then (108)
  try { if (next && LIVE.on) localStorage.setItem("ts-ride", (+next.time + (next.members.length > 1 ? RIDE_TIME : 0))+" "+(+next.time)); else localStorage.removeItem("ts-ride"); } catch(e){}
  // what leaves first comes first: a pool cancelled for tomorrow doesn't push down the ride that leaves in an hour
  paintList(box, gone.map(p => ({at:+p.time, key:"x"+p.id, html:cancelledCard(p)})).concat(next || !gone.length ? {at:next ? +next.time : 0, key:next ? next.id : "start", html:next ? ticketHTML(next) : START_PROMO} : []).sort((a, b) => a.at - b.at));
  paint($("#homeEnd"), next || !list.length ? "" : START_PROMO);   // no pools: the page already says to start one
}
function renderExplore(){
  $("#greet").textContent = greeting();
  // Leaving soon: the next pools with a free seat. Your own already show in "Your next ride".
  // Six fill two rows on a laptop; phones and tablets show the first four (050-home.css).
  // One that leaves within a quarter of an hour can hardly be reached: it comes last (v57).
  const late = p => p.time - Date.now() < 15*MIN, list = openPools().filter(p => !isMember(p) && free(p) > 0).sort((a, b) => late(a) - late(b)).slice(0, 6);
  renderHomeSide(list); womenNote($("#homeMode"));
  const asOf = boardAsOf(); $("#homeAsOf").textContent = asOf; $("#homeAsOf").hidden = !asOf;
  $(".see-all").hidden = !notYet() && !openPools(true).length;
  paintPools($("#exploreGrid"), list, state.womenMode ? noWomenPools() : emptyState("No pools leaving soon","Start one in under a minute, and students going the same way can join you.",
    '<a class="btn btn-primary btn-sm" href="#start">Start a pool</a><button class="btn btn-ghost btn-sm" type="button" data-act="notify">Get notified</button>'));
}
/* The women-only button in the top bar stays on while the app is open and hides every other pool: the page says so (v57). */
function womenNote(el){
  el.hidden = !state.womenMode;
  if (state.womenMode) paint(el, '<span>Only women-only pools are showing.</span><button class="link-btn" type="button" data-act="allPools">Show all pools</button>');
}
function noWomenPools(){
  const n = openPools(true).filter(p => !p.women && !isMember(p)).length;
  return emptyState("No women-only pools right now", n ? "But "+n+(n === 1 ? " other pool is" : " other pools are")+" open." : "Start one, and only women students can see it and join.",
    n ? '<button class="btn btn-primary btn-sm" type="button" data-act="allPools">Show all pools</button><a class="btn btn-ghost btn-sm" href="#start">Start a pool</a>' : '<a class="btn btn-primary btn-sm" href="#start">Start a pool</a>');
}
document.addEventListener("click", function(e){
  if (e.target.closest("[data-home-search]")){ setTimeout(() => { const to = $("#fTo"); if (to) to.focus(); }, 120); return; }
  const q = e.target.closest("[data-qroute]"); if (q){ const k = q.dataset.qroute.split(">"); state.find.from = k[0] === "any" ? null : placeFromKey(k[0]); state.find.to = k[1] === "any" ? null : placeFromKey(k[1]); state.find.date = ""; syncPickers(); go("find"); }
});
