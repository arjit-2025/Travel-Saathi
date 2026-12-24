/* loading the board (v56): all the questions go out at the same time, and the ones about pools bring their people, messages
   and fare plan along. A slow connection then costs one wait, not eight. */
const CHAT_LIMIT = 500;   // the newest messages of each pool; a longer chat says that older ones aren't shown
const POOL_AND_HOST = "*,host:profiles!pools_host_id_fkey(name)";
const MY_POOLS = "pools!inner("+POOL_AND_HOST+",riders:pool_members(user_id,joined_at,time_ok,who:profiles(name)),messages(id,user_id,body,created_at),"+
  "chat_reads(last_read_at),fare_plans(total,amounts,proposed_by,accepted,version))";
/* What is linked to a row comes as itself or as a list, depending on the link: these two take either. */
function oneOf(x){ return (Array.isArray(x) ? x[0] : x) || null; }
function listOf(x){ return Array.isArray(x) ? x : x ? [x] : []; }

/* Asks the server for the board of this student (uid) or of a visitor (null). Nothing on the page changes yet: takeBoard does
   that, once it's sure the answer is still wanted. */
async function askBoard(uid){
  const sb = LIVE.sb;
  /* Signed-out visitors read the board through visitor_pools() (updates 14 and 18): only pools still to come, no women-only
     ones, no hosts, exact addresses, notes, train or flight numbers, and map points rounded to about 1 km. Signed-in students
     read the pools table, which gives them the pools still to come and the ones they're in (update 18). */
  if (!uid){
    const r = await sb.rpc("visitor_pools"); if (r.error) throw r.error;
    return {pools:r.data || []};
  }
  // from a full hour, so the address stays the same for a while and the browser needn't ask for permission each time
  const since = new Date(Math.floor((Date.now() - timing("boardDays")*86400000) / 3600000) * 3600000).toISOString();
  const all = await Promise.all([
    sb.from("pools").select(POOL_AND_HOST).eq("cancelled", false).gte("departs_at", since).order("departs_at"),
    sb.from("pool_members").select(MY_POOLS).eq("user_id", uid).gte("pools.departs_at", since)
      .order("created_at", {referencedTable:"pools.messages", ascending:false}).limit(CHAT_LIMIT, {referencedTable:"pools.messages"}),
    sb.from("blocks").select("blocked_id,who:profiles!blocks_blocked_id_fkey(name)"),
    sb.from("notifications").select("id,kind,body,pool_id,read,created_at").order("created_at", {ascending:false}).limit(30)
  ]);
  if (all[0].error) throw all[0].error;
  if (all[1].error) throw all[1].error;
  const board = listOf(all[0].data), names = {};
  // a pool that was cancelled comes along for its riders, who still have to get there (235-cancelled)
  const mine = listOf(all[1].data).map(r => oneOf(r.pools)).filter(r => r && (!r.cancelled || r.host_id !== uid && Date.now() - new Date(r.departs_at) < RIDE_TIME));
  const learn = (id, who) => { const w = oneOf(who); if (w && w.name) names[id] = w.name; };
  board.concat(mine).forEach(r => { learn(r.host_id, r.host); listOf(r.riders).forEach(x => learn(x.user_id, x.who)); });
  listOf(all[2].data).forEach(x => learn(x.blocked_id, x.who));
  // people who wrote in a chat and have left the pool since: their names are asked for once
  const left = new Set(); mine.forEach(r => listOf(r.messages).forEach(x => { if (!names[x.user_id] && LIVE.names[x.user_id] == null) left.add(x.user_id); }));
  if (left.size){
    const n = await sb.from("profiles").select("id,name").in("id", Array.from(left));
    if (!n.error){ left.forEach(id => { names[id] = ""; }); listOf(n.data).forEach(x => { names[x.id] = x.name; }); }
  }
  return {pools:board, mine:mine, names:names, blocks:all[2].error ? null : listOf(all[2].data), notices:all[3].error ? null : listOf(all[3].data)};
}

/* Puts an answer of askBoard on the page. */
function takeBoard(got, uid){
  LIVE.boardAt = Date.now(); LIVE.saved = false;   // showSaved (425) sets both right for the one that this phone had saved
  const K = id => (uid && id === uid) ? "me" : id, byId = new Map(), before = new Map(pools.map(p => [p.id, p]));
  if (uid) LIVE.waitMine = false;
  Object.assign(LIVE.names, got.names);
  got.pools.concat(got.mine || []).forEach(r => byId.set(r.id, r));   // a pool you're in comes twice: the second answer has the people and the chat
  const rows = Array.from(byId.values()).sort((a, b) => new Date(a.departs_at) - new Date(b.departs_at));
  // visitors don't learn who hosts a pool: each pool gets its own stand-in host
  if (!uid){ state.blocked = []; rows.forEach(r => { r.host_id = "host-" + r.id; }); }
  if (got.blocks) state.blocked = got.blocks.map(x => x.blocked_id);
  LIVE.lost = {blocks:!!uid && !got.blocks, notices:!!uid && !got.notices};   // didn't load: said where they would stand, instead of "none"
  if (got.notices) takeNotices(got.notices);
  // thanks: the numbers once a minute, or straight away when a new thanks notice has come in
  if (uid) liveThanksLoad(Array.from(new Set(rows.map(r => r.host_id).filter(Boolean))), state.notifs.some(n => n.kind === "thanks" && +n.at > (state.thanks.at || 0)));

  Object.keys(users).forEach(k => { delete users[k]; });
  const person = id => { if (K(id) !== "me" && !users[id]) users[id] = {name:LIVE.names[id] || "UPES student", gender:"other", phone:"", share:false}; };
  state.blocked.forEach(person);
  const mapPlan = pl => { if (!pl) return null; const am = {}; Object.keys(pl.amounts || {}).forEach(id => { am[K(id)] = pl.amounts[id]; }); return {total:pl.total, amounts:am, by:K(pl.proposed_by), accepted:(pl.accepted || []).map(K), version:pl.version == null ? null : pl.version}; };
  const fresh = rows.map(r => {
    if (r.host_id) person(r.host_id);
    const riders = listOf(r.riders).slice().sort((x, y) => new Date(x.joined_at) - new Date(y.joined_at));
    const mine = uid ? riders.find(x => x.user_id === uid) : null, old = before.get(r.id) || {}, messages = [], okAt = {};
    let host = K(r.host_id), members = [host];
    if (mine){
      members = riders.map(x => K(x.user_id));
      riders.forEach(x => { person(x.user_id); if (x.time_ok) okAt[K(x.user_id)] = new Date(x.time_ok);
        messages.push({type:"sys", text:(x.user_id === uid ? "You" : (LIVE.names[x.user_id] || "A student")) + (x.user_id === r.host_id ? " started the pool." : " joined the pool."), at:new Date(x.joined_at)}); });
      /* Whoever has deleted their account since (v62) still counts: on rides that have left members_count keeps its number, and a host who's
         gone leaves host_id empty. In the fare plan their share stands under the number they had. */
      const over = r.cancelled || new Date(r.departs_at) <= Date.now(), gone = Math.max(over ? r.members_count - riders.length : 0, r.host_id ? 0 : 1);
      const shares = Object.keys((oneOf(r.fare_plans) || {}).amounts || {}).filter(id => !riders.some(x => x.user_id === id));
      for (let i = 0; i < gone; i++){ const id = shares[i] || "gone-" + i + "-" + r.id; users[id] = GONE; members.push(id); if (!host) host = id; }
      if (gone) messages.push({type:"sys", plain:true, text:(gone > 1 ? gone + " people have deleted their accounts" : (r.host_id ? "A co-rider" : "The host") + " has deleted their account") + ", so their messages are gone.", at:new Date(r.created_at)});
      const chat = listOf(r.messages).map(x => { person(x.user_id); return {type:"msg", id:x.id, from:K(x.user_id), text:x.body, at:new Date(x.created_at)}; }).sort((x, y) => x.at - y.at || x.id - y.id);
      if (chat.length >= CHAT_LIMIT || r.cut) messages.push({type:"sys", text:"Older messages aren’t shown.", at:new Date(+chat[0].at - 1)});
      chat.forEach(x => messages.push(x));
      messages.sort((x, y) => x.at - y.at);
      const read = oneOf(r.chat_reads); if (read) LIVE.serverReads[r.id] = read.last_read_at;
    } else for (let i = 1; i < r.members_count; i++){
      const seat = "seat" + i + "-" + r.id;
      users[seat] = {name:"Co-rider", gender:"other", phone:"", share:false}; members.push(seat);
    }
    const p = {id:r.id, from:rowEnd(r, "from"), to:rowEnd(r, "to"), time:new Date(r.departs_at), cab:r.cab, host:host, members:members,
      fare:r.fare, bags:r.bags, note:r.note || "", women:r.women_only, arrival:r.trip_code ? (r.direction === "in" ? "Arriving on " : "Travelling on ") + r.trip_code : "",
      code:normCode(r.trip_code), stops:r.stops || [], messages:messages, unread:old.unread || 0, shareMe:false,
      plan:mapPlan(oneOf(r.fare_plans)), joinedAt:mine ? new Date(mine.joined_at) : null, cancelled:!!r.cancelled, created:new Date(r.created_at),
      moves:listOf(r.moves).map(m => ({at:new Date(m.at), was:new Date(m.was)})), okAt:okAt};
    if (mine) withMoves(p);
    return p;
  });
  pools.length = 0; fresh.forEach(p => pools.push(p));

  // unread messages, for the bell and the unread dot
  const lastRead = readMap();
  pools.forEach(p => {
    if (!isMember(p)) return;
    if (chatOnScreen(p)){ p.unread = 0; markRead(p); return; }
    const since = lastRead[p.id] ? new Date(lastRead[p.id]) : p.joinedAt;
    p.unread = p.messages.filter(x => x.type === "msg" && x.from !== "me" && (!since || x.at > since)).length;
  });
  scheduleDeparture();
}
function takeNotices(rows){
  const known = new Set(state.notifs.map(n => n.id)), read = new Set(state.notifs.filter(n => n.read).map(n => n.id));   // read here counts, also while the server doesn't know yet
  state.notifs = rows.map(r => ({id:r.id, text:r.body, at:new Date(r.created_at), read:r.read || read.has(r.id), view:r.kind === "thanks" ? "profile" : r.pool_id ? "board" : null, pool:r.pool_id || null, kind:r.kind}));
  if (LIVE.notifsLoaded) LIVE.news = LIVE.news.concat(state.notifs.filter(n => !n.read && !known.has(n.id)));   // told once the page is drawn (tellNews, 050)
  LIVE.notifsLoaded = true;
}

async function liveLoad(){
  const uid = me ? LIVE.uid : null, got = await askBoard(uid);
  if (uid !== (me ? LIVE.uid : null)) return liveLoad();   // signed in or out meanwhile: that answer was for someone else
  takeBoard(got, uid); keepSoon(got, uid);
}
/* One load at a time. Whoever calls while one is running waits for a new one after it, so what they just did is in it. */
let liveLoading = null, liveNext = null;
function liveRefresh(){
  if (liveLoading) return liveNext || (liveNext = liveLoading.then(() => { liveNext = null; return liveRefresh(); }));
  liveLoading = (async () => {
    let lost = false;
    try { await liveLoad(); } catch(e){ lost = true; LIVE.fails += 1; LIVE.sick = !noAnswer(e); if (LIVE.sick) console.error(e); if ((LIVE.fails >= 2 || navigator.onLine === false) && LIVE.mode === "live") setMode("stale"); }
    if (!lost){
      LIVE.fails = 0; LIVE.blank = false; if (LIVE.mode === "stale"){ setMode("live"); toast("Back online."); }
      if (!LIVE.features) askFeatures();
      safely(checkNewlyFull); safely(sendLate); safely(postHere); if (!dialogBusy()) safely(() => openSharedPool(true));   // a shared link that was waiting for the board
    }
    liveLoading = null;
    safely(redraw); safely(tellNews);
  })();
  return liveLoading;
}
