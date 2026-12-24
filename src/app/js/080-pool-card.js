/* ---------- Pool card ---------- */
/* The day, date and time large, and the route in its box: on every pool card and in My rides. */
function whenHTML(p){
  const t = fmt12(p.time).split(" "), rel = leavesIn(p) || fmtDay(p.time);
  return '<div class="pc-when"><div class="pc-date">'+fullDay(p.time)+(rel !== fullDay(p.time) ? '<i class="pc-rel">'+rel+'</i>' : '')+'</div><b>'+t[0]+'<small>'+t[1].toUpperCase()+'</small></b></div>';
}
function routeHTML(p){
  const end = (x, cls) => '<span class="rt-dot'+cls+'"></span><span class="rt-place" title="'+esc((me && x.addr) || x.name)+'">'+esc(x.name)+'</span>';
  return '<div class="pc-route">'+end(p.from, "")+'<span class="rt-conn" aria-hidden="true"></span><span></span>'+end(p.to, " to")+'</div>';
}
/* One compact layout everywhere (v41): the day, date and time large on top with the fare; the route; the host's name
   in bold, then a few plain details; and who's in, the seats left and the main action on one row. */
function poolCard(p, opts){
  opts = opts || {};
  const past = !opts.preview && isDeparted(p), f = free(p), c = cap(p);
  const st = opts.preview ? (f===0 ? "full" : "open") : poolStatus(p);
  const status = st==="departed" ? '<span class="pc-seats past">Left '+ago(p.time)+'</span>'
    : st==="full" ? '<span class="pc-seats full">Full</span>'
    : '<span class="pc-seats'+(f===1?" low":"")+'">'+f+(f===1?" seat":" seats")+' left</span>';
  const price = p.fare
    ? '<div class="pc-price"><b>'+rupees(p.fare)+'<small>total</small></b><small>≈ '+rupees(Math.round(p.fare / c))+' each'+(f ? " if full" : "")+'</small></div>'
    : '<div class="pc-price"><small>Fare agreed<br>in the chat</small></div>';
  // the host first and in bold (v41): students look for who is driving the plan.
  // Signed out (v44): no host name, exact address or train or flight number, as on the live site since update 14.
  // Right after signing in, until the student's own board is here, the host is still the stand-in visitors get.
  let facts = p.host==="me" ? '<li class="host"><b>You’re hosting</b></li>'
    : !me || /^host-/.test(p.host) ? '<li class="host">Hosted by a UPES student</li>'
    : '<li class="host">Hosted by <b>'+esc(firstName(p.host))+'</b></li>';
  facts += '<li>'+CABS[p.cab].name+'</li><li>'+BAGS[p.bags]+'</li>';
  if (p.stops && p.stops.length) facts += '<li>Via '+esc(p.stops.join(", "))+'</li>';
  if (p.arrival && me) facts += '<li class="arrival">'+esc(p.arrival)+'</li>';
  if (p.women) facts += '<li class="women">Women only</li>';
  const shown = p.members.slice(0, 3), more = p.members.length - shown.length;
  const stack = '<span class="stack">'+shown.map(m => avatar(m,"sm")).join("")+(more > 0 ? '<span class="more">+'+more+'</span>' : '')+'</span>';
  let action = ""; const which = esc(" the pool to "+p.to.name+", "+fmtDay(p.time)+", "+fmt12(p.time));
  if (opts.preview) action = opts.own ? "" : '<button class="btn btn-primary btn-sm" type="button" disabled>Join</button>';
  else if (past || f===0 && !isMember(p)) action = "";
  else if (isMember(p)) action = '<a class="btn btn-soft btn-sm" href="#board" data-board="'+p.id+'">'+ic("chat",15)+'Open chat</a>';
  else action = '<button class="btn btn-primary btn-sm" type="button" data-act="join" data-id="'+p.id+'" aria-label="Join'+which+'"'+(offline() ? ' aria-disabled="true"' : "")+'>Join</button>';   // nothing can be joined without a connection (087): it's grey, and says so when it's tapped
  const shareBtn = (!opts.preview && !past) ? '<button class="icon-btn" type="button" data-act="share" data-id="'+p.id+'" aria-label="Share'+which+'">'+ic("share",17)+'</button>' : "";
  return '<article class="pcard'+(p.women?" women":"")+(past?" past":"")+'" data-card="'+p.id+'">'+
    '<div class="pc-top">'+whenHTML(p)+price+'</div>'+routeHTML(p)+
    '<ul class="facts">'+facts+'</ul>'+
    '<div class="pc-foot">'+stack+status+'<span class="pc-actions">'+action+shareBtn+'</span></div></article>';
}
function emptyState(title, text, buttons){
  return '<div class="empty-state"><img class="empty-aris" src="aris-pointing.webp" alt="" width="170" height="162" loading="lazy" decoding="async"><h2>'+title+'</h2><p>'+text+'</p><div class="cta-row">'+(buttons||"")+'</div></div>';
}
