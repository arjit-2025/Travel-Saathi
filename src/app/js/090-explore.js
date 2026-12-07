/* ---------- Explore ---------- */
function greeting(){ const h = new Date().getHours(); const part = h<5?"Up late":h<12?"Good morning":h<17?"Good afternoon":"Good evening"; return part+(me?", "+me.name.split(" ")[0]:"")+". Where to?"; }
let routeGroups = [];
function renderExplore(){
  $("#greet").textContent = greeting();
  renderRush();
  const open = openPools();
  if (boardReady) renderDeparture(false);
  $("#liveCount").innerHTML = '<b>'+open.length+'</b> '+(LIVE.on?"open ":"sample ")+(open.length===1?"pool":"pools")+(LIVE.on?" right now":" open in this demo");
  const leftPools = pastPools(); const saved = leftPools.reduce((t,p)=>t+co2Now(p),0);
  $("#liveCo2").innerHTML = '<b>'+kg(saved)+'</b>'+(LIVE.on ? ' of CO₂ avoided by recent pools (estimate)' : ' of CO₂ avoided by recent sample pools (demo estimate)');
  countUpKg($("#impactKg"), saved);
  $("#impactSub").textContent = (LIVE.on ? "Estimate from the " : "Demo estimate from the ")+leftPools.length+" pools that recently filled and left, compared with everyone taking their own cab. That’s roughly "+Math.round(saved/EF.sedan).toLocaleString("en-IN")+" km of solo cab rides that never happened.";
  // ticker
  const items = activity.slice().sort((a,b)=>b.at-a.at).map(a => '<span class="tick-item"><span class="tick-dot"></span><b>'+esc(a.who==="me"?(me?me.name:"You"):nm(a.who))+'</b> '+esc(a.text)+' <small>'+ago(a.at)+'</small></span>').join("");
  $("#ticker").innerHTML = items + items;
  $("#ticker").parentNode.hidden = !activity.length;
  // routes
  const groups = {};
  open.forEach(p => { const g = Object.values(groups).find(x => sameRoute(p, x.list[0])); if (g) g.list.push(p); else groups["g" + Object.keys(groups).length] = {e:ends(p), list:[p]}; });
  const top = Object.values(groups).sort((a,b)=> b.list.length-a.list.length || a.list[0].time-b.list[0].time).slice(0,3);
  routeGroups = top;
  $("#routes").innerHTML = top.length ? top.map((g,i) => '<button class="route-card rc-'+i+'" type="button" data-route="'+i+'"><span class="route-ic">'+ic("car",22)+'</span><span><b>'+esc(g.e[0].name)+' → '+esc(g.e[1].name)+'</b><small>'+g.list.length+(g.list.length===1?" open pool":" open pools")+', next at '+fmt12(g.list[0].time)+'</small></span><span class="go">'+ic("arrow",18)+'</span></button>').join("") : emptyState("car","No open pools yet","Start one and its route shows up here.",'<a class="btn btn-primary btn-sm" href="#start">Start a pool</a>');
  // chips
  const past = pastPools();
  const sets = {
    all: open.concat(past), looking: open.filter(p=>poolStatus(p)==="open"), women: open.filter(p=>p.women),
    today: open.filter(p=>dayKey(p.time)===dayKey(new Date())), full: open.filter(p=>poolStatus(p)==="full"), left: past
  };
  const labels = [["all","All pools",""],["looking","Looking for people","#6FD3A6"],["women","Women only","#FF4FA3"],["today","Leaving today","#F4B13B"],["full","Full","#F08A80"],["left","Recently left","#A9B6F0"]];
  $("#exploreChips").innerHTML = labels.map(l => '<button class="chip" type="button" data-chip="'+l[0]+'" aria-pressed="'+(state.exploreChip===l[0])+'">'+(l[2]?'<span class="c-dot" style="background:'+l[2]+'"></span>':'')+l[1]+' <span class="cnt">'+sets[l[0]].length+'</span></button>').join("");
  const list = sets[state.exploreChip];
  $("#exploreGrid").innerHTML = list.length ? list.map((p,i)=>poolCard(p,{i:i})).join("") : '<div style="grid-column:1/-1">'+emptyState("inbox","No pools match this filter right now","Be the first to start this ride, or clear the filter.",'<a class="btn btn-primary btn-sm" href="#start">Start a pool</a><button class="btn btn-ghost btn-sm" type="button" data-chip="all">Clear filter</button>')+'</div>';
}
document.addEventListener("click", function(e){
  const chip = e.target.closest("[data-chip]"); if (chip){ state.exploreChip = chip.dataset.chip; renderExplore(); return; }
  const q = e.target.closest("[data-qroute]"); if (q){ const k = q.dataset.qroute.split(">"); state.find.from = k[0] === "any" ? null : placeFromKey(k[0]); state.find.to = k[1] === "any" ? null : placeFromKey(k[1]); state.find.date = ""; syncPickers(); go("find"); setTimeout(animateRoute, 60); return; }
  const r = e.target.closest("[data-route]"); if (r){ const g = routeGroups[+r.dataset.route]; if (!g) return; state.find.from = Object.assign({}, g.e[0]); state.find.to = Object.assign({}, g.e[1]); state.find.date = ""; syncPickers(); go("find"); setTimeout(animateRoute, 60); }
});

