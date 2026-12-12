/* ---------- Pool card ---------- */
/* One layout everywhere (v35): when and the fare on top, the route, a few tags, then who's in and the main action. */
function poolCard(p, opts){
  opts = opts || {};
  const past = !opts.preview && isDeparted(p), e = ends(p), f = free(p), c = cap(p);
  const st = opts.preview ? (f===0 ? "full" : "open") : poolStatus(p);
  const t = fmt12(p.time).split(" ");
  const status = st==="departed" ? '<span class="seats-pill past" data-left="'+p.time.getTime()+'">Left '+ago(p.time)+'</span>'
    : st==="full" ? '<span class="seats-pill full">Full</span>'
    : '<span class="seats-pill'+(f===1?" low":"")+'">'+f+(f===1?" seat":" seats")+' left</span>';
  const price = p.fare
    ? '<div class="pc-price"><b>'+rupees(p.fare)+'</b><small>total · ≈ '+rupees(Math.round(p.fare / c))+' each</small></div>'
    : '<div class="pc-price"><small>Fare agreed<br>in the chat</small></div>';
  let tags = '<li>'+ic("car",13)+CABS[p.cab].name+'</li><li>'+ic("bag",13)+BAGS[p.bags]+'</li>';
  if (p.stops && p.stops.length) tags += '<li>'+ic("flag",13)+'Via '+esc(p.stops.join(", "))+'</li>';
  if (p.arrival) tags += '<li class="arrival">'+esc(p.arrival)+'</li>';
  if (p.women) tags += '<li class="women">'+ic("users",13)+'Women only</li>';
  tags += '<li class="eco">'+ic("leaf",13)+(past ? 'Saved ~'+kg(co2Now(p)) : 'Saves ~'+kg(f===0 ? co2Now(p) : co2Full(p)))+' CO₂</li>';
  const shown = p.members.slice(0, 5), gaps = Math.max(0, Math.min(c, 5) - shown.length);
  const stack = '<span class="stack">'+shown.map(m => avatar(m,"sm")).join("")+'<span class="seat-gap" aria-hidden="true"></span>'.repeat(gaps)+'</span>';
  const host = p.host==="me" ? "You’re hosting" : "Hosted by "+esc(firstName(p.host));
  let actions;
  if (opts.preview) actions = '<button class="btn btn-primary btn-sm" type="button" disabled>Join pool</button>';
  else if (past) actions = '<span class="past-btn">'+ic("clock",15)+'<span data-left="'+p.time.getTime()+'">Left '+ago(p.time)+'</span></span>';
  else if (isMember(p)) actions = '<a class="btn btn-soft btn-sm" href="#board" data-board="'+p.id+'">'+ic("chat",15)+(p.host==="me"?"Your pool · open chat":"Joined · open chat")+'</a>';
  else if (f===0) actions = '<button class="btn btn-soft btn-sm" type="button" disabled>Pool is full</button>';
  else if (p.women && me && !canWomen()) actions = '<button class="btn btn-ghost btn-sm" type="button" data-act="womencheck">Women only</button>';
  else actions = '<button class="btn btn-primary btn-sm" type="button" data-act="join" data-id="'+p.id+'">Join pool</button>';
  const shareBtn = (!opts.preview && !past) ? '<button class="icon-btn" type="button" data-act="share" data-id="'+p.id+'" aria-label="Share this pool">'+ic("share",17)+'</button>' : "";
  return '<article class="pcard'+(p.women?" women":"")+(past?" past":"")+'" id="card-'+p.id+'" style="animation-delay:'+(opts.i||0)*40+'ms">'+
    '<div class="pc-top"><div class="pc-when"><b>'+t[0]+'<small>'+t[1].toUpperCase()+'</small></b><span>'+fmtDay(p.time)+'</span></div>'+price+'</div>'+
    '<div class="pc-route"><span class="rt-dot"></span><span class="rt-place" title="'+esc(e[0].addr||e[0].name)+'">'+esc(e[0].name)+'</span>'+
      '<span class="rt-conn"></span><span></span>'+
      '<span class="rt-dot to"></span><span class="rt-place" title="'+esc(e[1].addr||e[1].name)+'">'+esc(e[1].name)+'</span></div>'+
    '<ul class="facts">'+tags+'</ul>'+
    '<div class="pc-foot"><div class="riders">'+stack+'<div class="pc-who">'+status+'<small>'+host+'</small></div></div></div>'+
    '<div class="pc-actions">'+actions+shareBtn+'</div></article>';
}
/* "Left 5 min ago" keeps up with the clock: the minute timer (990-boot) moves these words along
   instead of redrawing whole pages (v39). */
function tickLeftWords(){ $$("[data-left]").forEach(el => { el.textContent = "Left " + ago(new Date(+el.dataset.left)); }); }
function emptyState(icon, title, text, buttons){
  return '<div class="empty-state"><img class="empty-aris" src="aris-pointing.webp" alt="" width="170" height="162" loading="lazy" decoding="async"><h3>'+title+'</h3><p>'+text+'</p><div class="cta-row">'+(buttons||"")+'</div></div>';
}
