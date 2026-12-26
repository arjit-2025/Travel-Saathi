/* ---------- My rides ----------
   The rides come first, then what they add up to (v56). The board keeps a ride for a week after it left; older ones come from
   the ride history (loadMyRides, 180-wrapped) as one line each, up to 400 days back. */
const RIDES_FRAME = '<div class="tabs" role="tablist" aria-label="My rides" id="ridesTabs"></div>'+
  '<div id="ridesPanel" role="tabpanel"><div id="ridesList"></div><div id="ridesOlder"></div></div><div id="ridesSum"></div>';
const FIND_LINK = '<a class="btn btn-primary btn-sm btn-find" href="#find">Find a pool</a>';
const NO_RIDES = {
  active:["No rides coming up", "Join a pool or start one, and it shows up here with its chat, contacts and fare plan.", FIND_LINK+'<a class="btn btn-ghost btn-sm" href="#start">Start a pool</a>'],
  started:["You haven’t started a pool yet", "It takes under a minute, and students going the same way can join you.", '<a class="btn btn-primary btn-sm" href="#start">Start a pool</a>'],
  history:["No finished rides yet", "Once a ride has left, you find it here.", FIND_LINK]};
function renderRides(){
  const body = $("#ridesBody");
  if (!me){ paint(body, waitForMe() || emptyState("Sign in to see your rides","Pools you join or start show up here with their chat, contacts and fare plan.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin" data-say="Sign in with your UPES email to see your rides.">Sign in</button>')); return; }
  const w = waitForMine(); if (w){ paint(body, w); return; }
  paint(body, RIDES_FRAME);
  withHistory("rides", drawRides);
}
/* draw(older) runs with what's here already, and again when the ride history has arrived. older: the list, undefined while it's
   being asked for, null when it didn't load. */
function withHistory(view, draw){
  const uid = LIVE.uid; draw(ridesNow());
  loadMyRides().then(older => { if (me && LIVE.uid === uid && state.view === view) draw(older); });
}
/* My finished rides, newest first: those still on the board, and the ones that aren't any more. */
function boardRides(){ return myPools().filter(isOver).sort((a, b) => b.time - a.time); }
function earlierRides(older){ const here = new Set(myPools().map(p => p.id)); return (older || []).filter(r => !here.has(r.id)).sort((a, b) => b.time - a.time); }
function finishedRides(older){
  return boardRides().map(p => ({id:p.id, time:p.time, from:p.from, to:p.to, cab:p.cab, riders:p.members.length, fare:p.fare, host:p.host === "me"})).concat(earlierRides(older));
}
/* A tab's words with a count; no count while it isn't known. */
function withCount(words, n){ return words + (n == null ? "" : ' <span class="cnt">'+n+'</span>'); }
function drawRides(older){
  const coming = myPools().filter(p => !isOver(p)).sort((a, b) => a.time - b.time), left = boardRides(), earlier = earlierRides(older);
  const lists = {active:coming, started:coming.concat(left).filter(p => p.host === "me"), history:left}, tab = lists[state.ridesTab] ? state.ridesTab : "active", list = lists[tab], past = tab === "history";
  paintTabs($("#ridesTabs"), "rtab", [["active", withCount("Coming up", coming.length)], ["started", withCount("Started by me", lists.started.length)],
    ["history", withCount("History", older ? left.length + earlier.length : null)]], tab, "ridesPanel");
  const more = past ? rideRows(earlier, older) : "", none = NO_RIDES[tab];
  const gone = tab === "active" ? fellThrough() : [];   // cancelled under me: among the others, because I still have to get there (235)
  const cards = gone.map(p => ({at:+p.time, key:"x"+p.id, html:cancelledCard(p)})).concat(list.map(p => ({at:+p.time, key:p.id, html:rideCard(p)})));
  if (cards.length) oneByOne(paintList($("#ridesList"), gone.length ? cards.sort((a, b) => a.at - b.at) : cards));
  else paint($("#ridesList"), more ? "" : emptyState(none[0], none[1], none[2]));
  paint($("#ridesOlder"), more ? '<div class="panel older"><h2 class="box-h">Earlier rides</h2>'+more+'</div>' : "");
  paintSums($("#ridesSum"), older, "Your shared rides so far");
}
function rideCard(p){
  const past = isDeparted(p), now = underway(p), f = free(p), st = poolStatus(p), hosting = p.host === "me", others = p.members.filter(m => m !== "me");
  const status = now ? '<span class="status open">Now</span>' : st === "departed" ? '<span class="status past">'+(others.length ? "Completed" : "Nobody joined")+'</span>' : st === "full" ? '<span class="status full">Pool full</span>' : '<span class="status open">'+f+(f === 1 ? " seat" : " seats")+' left</span>';
  const names = others.slice(0, others.length > 3 ? 2 : 3).map(m => isGone(m) ? "a deleted account" : esc(nm(m).replace(/\.$/, ""))), rest = others.length - names.length;
  const crew = !others.length ? (past ? "" : "Nobody has joined yet") : "With "+(rest ? names.join(", ")+" and "+rest+" more" : listed(names));
  // full, or in the last 12 hours with the riders it has (v57): most pools never fill, and everybody waited for somebody else to book
  const banner = !past && (f === 0 || others.length && p.time - Date.now() < 12*3600000) ? '<div class="book-banner">'+ic(f ? "clock" : "check",22)+'<div><b>'+
    (f ? "You leave "+(leavesIn(p) || dayWords(p.time)+" at "+fmt12(p.time)) : "Pool complete")+': time to book the cab</b><p>'+whoBooks(p)+' You’re '+p.members.length+' riders, so '+({auto:"an auto", suv:"an SUV"}[p.cab] || "a sedan")+' on Uber, Ola or from a local taxi, for pickup at '+esc(p.from.name)+'.</p><div class="cta-row"><a class="btn btn-ghost btn-sm" href="https://m.uber.com/" target="_blank" rel="noopener">'+ic("external",15)+'Open Uber</a><a class="btn btn-ghost btn-sm" href="https://www.olacabs.com/" target="_blank" rel="noopener">'+ic("external",15)+'Open Ola</a></div></div></div>' : "";
  const act = (name, icon, words) => '<button class="btn btn-soft" type="button" data-act="'+name+'" data-id="'+p.id+'">'+ic(icon,16)+words+'</button>';
  return '<article class="ride"><div class="ride-top">'+whenHTML(p)+status+'</div>'+routeHTML(p)+
    '<ul class="facts"><li class="host">'+(hosting ? "<b>You"+(past && !now ? " hosted" : "’re hosting")+"</b>" : 'Hosted by <b>'+(isGone(p.host) ? "a deleted account" : esc(firstName(p.host)))+'</b>')+'</li><li>'+CABS[p.cab].name+', '+cap(p)+' seats</li>'+
      (p.fare ? '<li>Est. '+rupees(p.fare)+' in total</li>' : '')+(p.arrival ? '<li class="arrival">'+esc(p.arrival)+'</li>' : '')+(p.women ? '<li class="women">Women only</li>' : '')+'</ul>'+
    (crew ? '<div class="riders"><span class="stack">'+others.slice(0, 4).map(m => avatar(m,"sm")).join("")+'</span><span>'+crew+'</span></div>' : '')+
    movedCard(p)+'<div class="ride-actions'+(canMove(p) ? " hosting" : "")+'"><button class="btn '+(askedMe(p) ? "btn-soft" : "btn-primary")+'" type="button" data-act="board" data-id="'+p.id+'">'+ic("chat",16)+'Open chat'+(p.unread ? ' ('+p.unread+' new)' : '')+'</button>'+
      act("split", "calc", "Fare plan")+(chatOpen(p) ? act("contacts", "phone", "Contacts") : '')+moveButton(p, ic("clock",16)+"Change time", "btn-soft")+
      (past || askedMe(p) ? '' : '<button class="btn btn-danger" type="button" data-act="leave" data-id="'+p.id+'">'+(hosting ? "Cancel" : "Leave")+'</button>')+'</div>'+
    banner+(chatOpen(p) ? payLine(p) : "")+thanksStrip(p)+returnLine(p)+'</article>';
}
/* One rule, so that nobody waits for somebody else (v57): the host, unless the group agrees otherwise. */
function whoBooks(p){ return (p.host === "me" ? "You’re the host, so you book" : esc(firstName(p.host))+" is the host and books")+", unless your group agrees otherwise."; }
/* Finished rides as one line each: ten at once, the rest behind "Show more". "" = there are none. */
function rideRows(rides, older){
  const rows = rides.map(r => '<div class="history-item"><div><b>'+esc(r.from.name+" → "+r.to.name)+'</b><small>'+fmtDay(r.time)+(r.time.getFullYear() === new Date().getFullYear() ? "" : " "+r.time.getFullYear())+', '+fmt12(r.time)+' · '+
    (r.host ? "hosted" : "joined")+' · '+(r.riders > 1 ? r.riders+" riders" : "nobody joined")+'</small></div>'+(findPool(r.id) ? '<button class="btn btn-ghost btn-sm" type="button" data-act="board" data-id="'+r.id+'">Open</button>' : '')+'</div>');
  const note = older === undefined ? "Loading your earlier rides…" : older === null ? "Your earlier rides didn’t load. They show up here once the connection is better." : "";
  return rows.slice(0, 10).join("")+(rows.length > 10 ? '<details class="more-rides"><summary>Show '+(rows.length - 10)+' more</summary>'+rows.slice(10).join("")+'</details>' : '')+(note ? '<p class="hint" role="status">'+note+'</p>' : '');
}
/* What the finished rides add up to, below My rides and on Profile. Nothing while there's none, or when the history didn't load:
   a number that's too small would be wrong. */
function paintSums(el, older, title){
  const T = {rides:0, co2:0, coriders:0, hosted:0};
  finishedRides(older).forEach(r => { if (r.host) T.hosted++; if (r.riders > 1){ T.rides++; T.co2 += rideCo2(r); T.coriders += r.riders - 1; } });
  if (older === null || older && !T.rides){ paint(el, ""); return; }
  const tile = (icon, kind, n, words, green) => '<div class="stat'+(green ? " c-gold" : "")+'"><span class="si">'+ic(icon,20)+'</span>'+(older ? '<b data-'+kind+'="'+n+'">'+(kind === "kg" ? kg(n) : n)+'</b>' : '<b>–</b>')+'<small>'+words+'</small></div>';
  paint(el, (title ? '<div class="sec-head"><h2 class="sec-title">'+title+'</h2></div>' : '')+'<div class="stats">'+tile("ticket", "count", T.rides, "Shared rides")+tile("leaf", "kg", T.co2, "CO₂ avoided, your share (est.)", true)+
    tile("users", "count", T.coriders, "Co-riders so far")+tile("check", "count", T.hosted, "Pools you hosted")+'</div>');
  if (older) countUpIn(el);
}
document.addEventListener("click", e => { const t = e.target.closest("[data-rtab]"); if (t){ state.ridesTab = t.dataset.rtab; renderRides(); } });
