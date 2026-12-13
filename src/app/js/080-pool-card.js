/* ---------- Pool card ---------- */
/* One compact layout everywhere (v41): the day, date and time large on top with the fare; the route; the host's name
   in bold, then a few plain details; and who's in, the seats left and the main action on one row. */
function poolCard(p, opts){
  opts = opts || {};
  const past = !opts.preview && isDeparted(p), e = ends(p), f = free(p), c = cap(p);
  const st = opts.preview ? (f===0 ? "full" : "open") : poolStatus(p);
  const t = fmt12(p.time).split(" "), rel = fmtDay(p.time), relTag = rel !== fullDay(p.time) ? '<i class="pc-rel">'+rel+'</i>' : "";
  const status = st==="departed" ? '<span class="pc-seats past" data-left="'+p.time.getTime()+'">Left '+ago(p.time)+'</span>'
    : st==="full" ? '<span class="pc-seats full">Full</span>'
    : '<span class="pc-seats'+(f===1?" low":"")+'">'+f+(f===1?" seat":" seats")+' left</span>';
  const price = p.fare
    ? '<div class="pc-price"><b>'+rupees(p.fare)+'</b><small>total · ≈ '+rupees(Math.round(p.fare / c))+' each</small></div>'
    : '<div class="pc-price"><small>Fare agreed<br>in the chat</small></div>';
  // the host first and in bold (v41): students look for who is driving the plan.
  // Signed out (v44): no host name, exact address or train or flight number, as on the live site since update 14.
  let facts = p.host==="me" ? '<li class="host"><b>You’re hosting</b></li>'
    : !me ? '<li class="host">Hosted by a UPES student</li>'
    : '<li class="host">Hosted by <b>'+esc(firstName(p.host))+'</b></li>';
  facts += '<li>'+CABS[p.cab].name+'</li><li>'+BAGS[p.bags]+'</li>';
  if (p.stops && p.stops.length) facts += '<li>Via '+esc(p.stops.join(", "))+'</li>';
  if (p.arrival && me) facts += '<li class="arrival">'+esc(p.arrival)+'</li>';
  if (p.women) facts += '<li class="women">Women only</li>';
  const shown = p.members.slice(0, 3), more = p.members.length - shown.length;
  const stack = '<span class="stack">'+shown.map(m => avatar(m,"sm")).join("")+(more > 0 ? '<span class="more">+'+more+'</span>' : '')+'</span>';
  let action = "";
  if (opts.preview) action = '<button class="btn btn-primary btn-sm" type="button" disabled>Join</button>';
  else if (past || f===0 && !isMember(p)) action = "";
  else if (isMember(p)) action = '<a class="btn btn-soft btn-sm" href="#board" data-board="'+p.id+'">'+ic("chat",15)+'Open chat</a>';
  else if (p.women && me && !canWomen()) action = '<button class="btn btn-ghost btn-sm" type="button" data-act="womencheck">Women only</button>';
  else action = '<button class="btn btn-primary btn-sm" type="button" data-act="join" data-id="'+p.id+'">Join</button>';
  const shareBtn = (!opts.preview && !past) ? '<button class="icon-btn" type="button" data-act="share" data-id="'+p.id+'" aria-label="Share this pool">'+ic("share",17)+'</button>' : "";
  return '<article class="pcard'+(p.women?" women":"")+(past?" past":"")+'" id="card-'+p.id+'" style="animation-delay:'+(opts.i||0)*40+'ms">'+
    '<div class="pc-top"><div class="pc-when"><div class="pc-date">'+fullDay(p.time)+relTag+'</div><b>'+t[0]+'<small>'+t[1].toUpperCase()+'</small></b></div>'+price+'</div>'+
    '<div class="pc-route"><span class="rt-dot"></span><span class="rt-place" title="'+esc((me && e[0].addr)||e[0].name)+'">'+esc(e[0].name)+'</span>'+
      '<span class="rt-conn" aria-hidden="true"></span><span></span>'+
      '<span class="rt-dot to"></span><span class="rt-place" title="'+esc((me && e[1].addr)||e[1].name)+'">'+esc(e[1].name)+'</span></div>'+
    '<ul class="facts">'+facts+'</ul>'+
    '<div class="pc-foot">'+stack+status+'<span class="pc-actions">'+action+shareBtn+'</span></div></article>';
}
/* "Left 5 min ago" keeps up with the clock: the minute timer (990-boot) moves these words along
   instead of redrawing whole pages (v39). */
function tickLeftWords(){ $$("[data-left]").forEach(el => { el.textContent = "Left " + ago(new Date(+el.dataset.left)); }); }
function emptyState(icon, title, text, buttons){
  return '<div class="empty-state"><img class="empty-aris" src="aris-pointing.webp" alt="" width="170" height="162" loading="lazy" decoding="async"><h3>'+title+'</h3><p>'+text+'</p><div class="cta-row">'+(buttons||"")+'</div></div>';
}
