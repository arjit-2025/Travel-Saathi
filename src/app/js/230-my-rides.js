/* ---------- My rides ---------- */
function renderRides(){
  const body = $("#ridesBody");
  if (!me){ body.innerHTML = emptyState("ticket","Sign in to see your rides","Pools you join or start show up here with their chat, contacts and fare plan.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin">Sign in</button>'); return; }
  const mine = myPools();
  const active = mine.filter(p=>!isDeparted(p)).sort((a,b)=>a.time-b.time);
  const started = mine.filter(p=>p.host==="me").sort((a,b)=>a.time-b.time);
  const history = mine.filter(p=>isDeparted(p)).sort((a,b)=>b.time-a.time);
  const coriders = new Set(); mine.forEach(p => p.members.forEach(m => { if (m!=="me") coriders.add(m); }));
  body.innerHTML =
    '<div class="stats">'+
      '<div class="stat c-cobalt"><span class="si">'+ic("ticket",20)+'</span><b data-count="'+active.length+'">0</b><small>Active pools</small></div>'+
      '<div class="stat c-gold"><span class="si">'+ic("leaf",20)+'</span><b data-kg="'+mine.reduce((t,x)=>t+myCo2(x),0)+'">0 kg</b><small>CO₂ avoided, your share (est.)</small></div>'+
      '<div class="stat c-clay"><span class="si">'+ic("users",20)+'</span><b data-count="'+coriders.size+'">0</b><small>Co-riders connected</small></div>'+
      '<div class="stat"><span class="si">'+ic("check",20)+'</span><b data-count="'+history.length+'">0</b><small>Pools completed</small></div>'+
    '</div>'+
    '<div class="tabs" role="tablist">'+[["active","Active and upcoming",active.length],["started","Pools I started",started.length],["history","History",history.length]].map(t =>
      '<button class="chip" role="tab" type="button" data-rtab="'+t[0]+'" aria-selected="'+(state.ridesTab===t[0])+'">'+t[1]+' <span class="cnt">'+t[2]+'</span></button>').join("")+'</div>'+
    '<div id="ridesList"></div>';
  $$("[data-count]", body).forEach(el => countUp(el, +el.dataset.count));
  $$("[data-kg]", body).forEach(el => countUpKg(el, +el.dataset.kg));
  const list = state.ridesTab==="active" ? active : state.ridesTab==="started" ? started : history;
  $("#ridesList").innerHTML = list.length ? list.map((p,i)=>rideCard(p,i)).join("") :
    emptyState("ticket","No rides found in this category","You haven’t joined or started any pools that fit here yet.",'<a class="btn btn-primary btn-sm btn-find" href="#find">Search available pools</a>');
}
function rideCard(p, i){
  const past = isDeparted(p), f = free(p), e = ends(p);
  const st = poolStatus(p);
  const status = st==="departed" ? '<span class="status past">Completed</span>' : st==="full" ? '<span class="status full">Pool full, ready to book!</span>' : '<span class="status open">Waiting for '+f+' more</span>';
  const banner = (!past && f===0) ? '<div class="book-banner">'+ic("check",22)+'<div><b>Pool complete! Time to book the cab together.</b><p>All '+cap(p)+' riders are confirmed. Book a '+CABS[p.cab].name.toLowerCase()+' on Uber or Ola, or call a local taxi, for pickup at '+esc(e[0].name)+'.</p><div class="cta-row"><a class="btn btn-ghost btn-sm" href="https://m.uber.com/" target="_blank" rel="noopener">'+ic("external",15)+'Open Uber</a><a class="btn btn-ghost btn-sm" href="https://www.olacabs.com/" target="_blank" rel="noopener">'+ic("external",15)+'Open Ola</a></div></div></div>' : "";
  return '<article class="ride" style="animation-delay:'+i*50+'ms"><div class="ride-top"><span class="cab-tag">'+ic("car",14)+'Student cab pool, '+CABS[p.cab].name+' ('+cap(p)+' seats)</span>'+status+'</div>'+
    '<div class="ride-route"><span class="rt-dot" style="width:12px;height:12px;border-radius:50%;border:2.5px solid var(--ink-2);margin-top:5px"></span><div><b>'+esc(e[0].name)+'</b><br><small style="color:var(--ink-2)">'+(past?"Left ":"Departure: ")+fmt12(p.time)+', '+fmtDay(p.time)+'</small></div>'+
    '<span style="width:2px;margin:2px auto;background:repeating-linear-gradient(var(--ink-2) 0 3px,transparent 3px 7px);min-height:18px"></span><div></div>'+
    '<span class="rt-dot" style="width:12px;height:12px;border-radius:50%;background:var(--signal);margin-top:5px"></span><div><b>'+esc(e[1].name)+'</b>'+(p.arrival?'<br><small style="color:var(--sky);font-weight:650">'+esc(p.arrival)+'</small>':'')+'</div></div>'+
    '<div class="ride-mid"><div class="host-card" style="background:none;padding:0">'+avatar(p.host)+'<div><b>'+esc(p.host==="me"?"You":nm(p.host))+'</b><small>Host</small></div></div>'+
      '<div class="riders"><small>Co-riders ('+(p.members.length-1)+' of '+(cap(p)-1)+')</small><span class="stack">'+p.members.filter(m=>m!==p.host).map(m=>avatar(m,"sm")).join("")+'</span></div>'+
      (p.fare?'<div class="fare"><b>'+rupees(p.fare)+'</b><small>est. total</small></div>':'')+'</div>'+
    banner+returnBanner(p)+
    '<div class="ride-actions"><button class="btn btn-primary" type="button" data-act="board" data-id="'+p.id+'">'+ic("chat",16)+'Open pool chat'+(p.unread?' ('+p.unread+')':'')+'</button>'+
      '<button class="btn btn-soft" type="button" data-act="split" data-id="'+p.id+'">'+ic("calc",16)+'Fare split</button>'+
      '<button class="btn btn-soft" type="button" data-act="contacts" data-id="'+p.id+'">'+ic("phone",16)+'Contacts</button>'+
      (past?'<span></span>':'<button class="btn btn-danger" type="button" data-act="leave" data-id="'+p.id+'">'+(p.host==="me"?"Cancel":"Leave pool")+'</button>')+'</div></article>';
}
document.addEventListener("click", e => { const t = e.target.closest("[data-rtab]"); if (t){ state.ridesTab = t.dataset.rtab; renderRides(); } });

