/* ---------- Home (Explore) ---------- */
/* Home does one job (v40): search, your next ride, and the next few pools you can join. */
function greeting(){ return me && me.name ? "Hello, " + me.name.split(" ")[0] : "Hello"; }
const START_PROMO = '<div class="start-promo"><span class="sp-ic">'+ic("plus",20)+'</span><b>Nobody going your way yet?</b>'+
  '<p>Start a pool in under a minute, then share the link in your hostel group.</p><a class="btn btn-primary" href="#start">Start a pool</a>'+
  '<a class="board-link" href="#board">Already in a pool? Open your chat</a></div>';
/* Beside the search: your next ride if you're in one, otherwise an invitation to start a pool (v35). On phones and tablets
   everything is in one column: there the invitation stands below the pools (v56), which are what a student comes to see. The
   class no-ride on <html> decides (050-home). This device remembers how long your next ride stays here (ts-ride), so 005-opening
   can leave room for it, or not, before the app knows; signing out forgets it. From an hour and a half before it leaves until it's
   over, the co-riders' numbers are one tap away (v57). The app knows the planned time, never whether the cab came: it says only that. */
function renderHomeSide(list){
  const box = $("#homeSide");
  if (waitingForMe()){ paint(box, '<div class="start-promo ghost" aria-hidden="true">'+ghostLines(4)+'</div>'); return; }
  const next = ridesNearest()[0], gone = fellThrough();   // cancelled under me (235)
  document.documentElement.classList.toggle("no-ride", !next && !gone.length);
  try { if (next && LIVE.on) localStorage.setItem("ts-ride", String(+next.time + (next.members.length > 1 ? RIDE_TIME : 0))); else localStorage.removeItem("ts-ride"); } catch(e){}
  let html = START_PROMO;
  if (next){
    const e = ends(next), f = free(next), now = underway(next), near = leavesIn(next), asked = askedMe(next);   // asked: does the new time still work? (237)
    html = '<div class="next-ride"><div class="nr-top"><span class="nr-kick">'+(now ? "Planned for "+ago(next.time).replace("just ", "") : near ? "Leaves "+near : "Your next ride")+'</span><span class="nr-tag">'+
        (now ? "Now" : f===0 ? "Full" : f+(f===1?" seat":" seats")+" left")+'</span></div>'+
      '<b class="nr-when">'+fmtDay(next.time)+', '+fmt12(next.time)+'</b>'+
      (asked ? '<span class="nr-moved" data-moved="'+next.id+'">'+esc(firstName(next.host))+' moved it from '+movedTime(next.okAt.me, next.time)+'. Does that still work?</span>' : '')+
      '<span class="nr-route">'+esc(e[0].name)+' → '+esc(e[1].name)+'</span>'+
      '<div class="nr-foot"><span class="stack">'+next.members.slice(0,4).map(m => avatar(m,"sm")).join("")+'</span>'+
      '<span class="nr-btns">'+(now || near && next.members.length > 1 ? '<button class="btn btn-sm nr-ghost" type="button" data-act="contacts" data-id="'+next.id+'">Contacts</button>' : '<a class="btn btn-sm nr-ghost" href="#rides">Details</a>')+'<a class="btn btn-sm nr-light" href="#board" data-board="'+next.id+'">'+ic("chat",15)+(asked ? "Answer" : "Open chat")+'</a></span></div></div>';
  }
  // what leaves first comes first: a pool cancelled for tomorrow doesn't push down the ride that leaves in an hour
  paintList(box, gone.map(p => ({at:+p.time, key:"x"+p.id, html:cancelledCard(p)})).concat(next || !gone.length ? {at:next ? +next.time : 0, key:next ? next.id : "start", html:html} : []).sort((a, b) => a.at - b.at));
  paint($("#homeEnd"), next || !list.length ? "" : START_PROMO);   // no pools: the page already says to start one
}
function renderExplore(){
  $("#greet").textContent = greeting();
  // Leaving soon: the next pools with a free seat. Your own already show in "Your next ride".
  // Six fill two rows on a laptop; phones and tablets show the first four (050-home.css).
  // One that leaves within a quarter of an hour can hardly be reached: it comes last (v57).
  const late = p => p.time - Date.now() < 15*MIN, list = openPools().filter(p => !isMember(p) && free(p) > 0).sort((a, b) => late(a) - late(b)).slice(0, 6);
  renderHomeSide(list); womenNote($("#homeMode"));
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
