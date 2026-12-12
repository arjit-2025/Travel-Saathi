/* ---------- Home (Explore) ---------- */
/* Home does one job (v40): search, your next ride, and the next few pools you can join. */
function greeting(){ return me && me.name ? "Hello, " + me.name.split(" ")[0] : "Hello"; }
/* Beside the search: your next ride if you're in one, otherwise an invitation to start a pool (v35). */
function renderHomeSide(){
  const box = $("#homeSide"); if (!box) return;
  const next = myPools().filter(p => !isDeparted(p)).sort((a, b) => a.time - b.time)[0];
  if (next){
    const e = ends(next), f = free(next);
    box.innerHTML = '<div class="next-ride"><div class="nr-top"><span class="nr-kick">Your next ride</span><span class="nr-tag">'+(f===0 ? "Full" : f+(f===1?" seat":" seats")+" left")+'</span></div>'+
      '<b class="nr-when">'+fmtDay(next.time)+', '+fmt12(next.time)+'</b>'+
      '<span class="nr-route">'+esc(e[0].name)+' → '+esc(e[1].name)+'</span>'+
      '<div class="nr-foot"><span class="stack">'+next.members.slice(0,4).map(m => avatar(m,"sm")).join("")+'</span>'+
      '<span class="nr-btns"><a class="btn btn-sm nr-ghost" href="#rides">Details</a><a class="btn btn-sm nr-light" href="#board" data-board="'+next.id+'">'+ic("chat",15)+'Open chat</a></span></div></div>';
  } else {
    box.innerHTML = '<div class="start-promo"><span class="sp-ic">'+ic("plus",20)+'</span><b>Nobody going your way yet?</b>'+
      '<p>Start a pool in under a minute, then share the link in your hostel group.</p><a class="btn btn-primary" href="#start">Start a pool</a>'+
      '<a class="board-link" href="#board">Already in a pool? Open your chat</a></div>';
  }
}
function renderExplore(){
  $("#greet").textContent = greeting();
  renderHomeSide();
  // Leaving soon: the next pools with a free seat. Your own already show in "Your next ride".
  // Six fill two rows on a laptop; phones and tablets show the first four (050-home.css).
  const list = openPools().filter(p => !isMember(p) && free(p) > 0).slice(0, 6);
  $("#exploreGrid").innerHTML = list.length ? list.map((p,i)=>poolCard(p,{i:i})).join("") :
    '<div style="grid-column:1/-1">'+emptyState("inbox","No pools leaving soon","Start one in under a minute, and students going the same way can join you.",'<a class="btn btn-primary btn-sm" href="#start">Start a pool</a>')+'</div>';
}
document.addEventListener("click", function(e){
  if (e.target.closest("[data-home-search]")){ setTimeout(() => { const to = $("#fTo"); if (to) to.focus(); }, 120); return; }
  const q = e.target.closest("[data-qroute]"); if (q){ const k = q.dataset.qroute.split(">"); state.find.from = k[0] === "any" ? null : placeFromKey(k[0]); state.find.to = k[1] === "any" ? null : placeFromKey(k[1]); state.find.date = ""; syncPickers(); go("find"); }
});
