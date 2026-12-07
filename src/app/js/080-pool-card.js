/* ---------- Pool card ---------- */
function poolCard(p, opts){
  opts = opts || {};
  const past = !opts.preview && isDeparted(p), e = ends(p), f = free(p), c = cap(p);
  const st = opts.preview ? (f===0 ? "full" : "open") : poolStatus(p);
  let pill = st==="departed" ? '<span class="seats-pill past">Departed</span>' : st==="full" ? '<span class="seats-pill full">Full</span>' : '<span class="seats-pill">'+f+(f===1?" seat":" seats")+' left</span>';
  const others = p.members.filter(m => m!==p.host);
  const riders = others.length ? '<div class="riders"><span class="stack">'+others.slice(0,4).map(m=>avatar(m,"sm")).join("")+'</span><small>'+others.length+(others.length===1?" co-rider":" co-riders")+'</small></div>' : '<div class="riders"><span class="first">Be the first to join!</span></div>';
  let facts = '<li>'+ic("bag",13)+BAGS[p.bags]+'</li>';
  if (p.stops && p.stops.length) facts += '<li>'+ic("flag",13)+'Via '+esc(p.stops.join(", "))+'</li>';
  if (p.arrival) facts += '<li class="arrival">'+esc(p.arrival)+'</li>';
  if (p.women) facts += '<li class="women">'+'Women only</li>';
  let actions;
  if (opts.preview) actions = '<button class="btn btn-primary btn-sm" type="button" disabled>Join pool</button>';
  else if (past) actions = '<span class="past-btn">'+ic("clock",15)+'Left '+ago(p.time)+'</span>';
  else if (isMember(p)) actions = '<a class="btn btn-soft btn-sm" href="#board" data-board="'+p.id+'">'+ic("chat",15)+(p.host==="me"?"Your pool, open chat":"Joined, open chat")+'</a>';
  else if (f===0) actions = '<button class="btn btn-ghost btn-sm" type="button" disabled>Pool is full</button>';
  else if (p.women && me && !canWomen()) actions = '<button class="btn btn-ghost btn-sm" type="button" data-act="womencheck">Women only</button>';
  else actions = '<button class="btn btn-primary btn-sm" type="button" data-act="join" data-id="'+p.id+'">'+ic("users",15)+'Join pool</button>';
  const shareBtn = (!opts.preview && !past) ? '<button class="icon-btn" type="button" data-act="share" data-id="'+p.id+'" aria-label="Share this pool">'+ic("share",17)+'</button>' : "";
  return '<article class="pcard'+(p.women?" women":"")+(past?" past":"")+'" id="card-'+p.id+'" style="animation-delay:'+(opts.i||0)*45+'ms">'+
    '<div class="pc-head">'+avatar(p.host)+'<div class="pc-host"><b>'+esc(p.host==="me"?(me?me.name:"You"):nm(p.host))+'</b><small>'+hostLine(p.host)+'</small></div>'+pill+'</div>'+
    '<div class="trip"><span class="rt-dot"></span><div><span class="rt-lbl">Pickup</span><span class="rt-place" title="'+esc(e[0].addr||e[0].name)+'">'+esc(e[0].name)+'</span></div>'+
      '<span class="rt-conn"></span><div class="rt-mid"><span class="rt-time">'+ic("clock",13)+fmt12(p.time)+', '+fmtDay(p.time)+'</span></div>'+
      '<span class="rt-dot to"></span><div><span class="rt-lbl">Drop-off</span><span class="rt-place" title="'+esc(e[1].addr||e[1].name)+'">'+esc(e[1].name)+'</span></div></div>'+
    '<ul class="facts"><li>'+ic("car",13)+CABS[p.cab].name+', '+c+' seats</li><li class="eco">'+ic("leaf",13)+(past?'Saved ~'+kg(co2Now(p))+' CO₂':f===0?'Saves ~'+kg(co2Now(p))+' CO₂':'Saves ~'+kg(co2Full(p))+' CO₂ when full')+'</li>'+facts+'</ul>'+
    '<div class="pc-foot">'+riders+'<div class="fare">'+(p.fare?'<b>'+rupees(p.fare)+'</b><small>est. total, split your way</small>':'<small>Fare decided<br>by the group</small>')+'</div></div>'+
    (past?'':'<div class="privacy">'+ic("lock",14)+'Numbers are shared only between co-riders who both opt in.</div>')+
    '<div class="pc-actions">'+actions+shareBtn+'</div></article>';
}
function emptyState(icon, title, text, buttons){
  return '<div class="empty-state"><img class="empty-aris" src="aris-pointing.webp" alt="" width="170" height="162" loading="lazy" decoding="async"><h3>'+title+'</h3><p>'+text+'</p><div class="cta-row">'+(buttons||"")+'</div></div>';
}

