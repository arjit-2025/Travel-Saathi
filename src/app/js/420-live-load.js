/* loading the board */
async function liveLoad(){
  const sb = LIVE.sb, uid = me ? LIVE.uid : null, K = id => (uid && id === uid) ? "me" : id;
  if (!uid) state.blocked = [];
  const since = new Date(Date.now() - timing("boardDays")*86400000).toISOString();
  /* Signed-out visitors read the board through visitor_pools() (update 14): no exact addresses, notes, train or flight
     numbers or hosts, and map points rounded to about 1 km. Signed-in students read the pools table as before. */
  const readPools = () => (!uid && featureKnown("visitorPools"))
    ? sb.rpc("visitor_pools", {p_since: since})
    : sb.from("pools").select("*").eq("cancelled", false).gte("departs_at", since).order("departs_at");
  let pr = await readPools();
  // update 14 may have been installed while this page was open: ask again which updates are in, then try once more
  if (pr.error && !uid && !featureKnown("visitorPools")){ await loadFeatures(); if (featureKnown("visitorPools")) pr = await readPools(); }
  if (pr.error) throw pr.error;
  const rows = pr.data || [];
  // visitors don't learn who hosts a pool: each pool gets its own stand-in host
  if (!uid && featureKnown("visitorPools")) rows.forEach(r => { r.host_id = "host-" + r.id; });
  let mem = [], msgs = [], plans = [], cancelledMine = [];
  const names = {};
  if (uid){
    const m = await sb.from("pool_members").select("pool_id,user_id,joined_at");
    mem = m.data || [];
    if (featureOn("blocks")){ const bl = await sb.from("blocks").select("blocked_id"); if (!bl.error) state.blocked = (bl.data || []).map(x => x.blocked_id); }
    if (featureKnown("notifications")){
      const nf = await sb.from("notifications").select("id,kind,body,pool_id,read,created_at").order("created_at", {ascending:false}).limit(30);
      if (!nf.error){
        const known = new Set(state.notifs.map(n => n.id));
        state.notifs = (nf.data || []).map(r => ({id:r.id, text:r.body, at:new Date(r.created_at), read:r.read, view:r.pool_id ? "board" : null, pool:r.pool_id || null, kind:r.kind}));
        if (LIVE.notifsLoaded) state.notifs.filter(n => !n.read && !known.has(n.id)).slice(0, 2).forEach(n => toast(n.text));
        LIVE.notifsLoaded = true;
      }
    }
    const mine = Array.from(new Set(mem.filter(x => x.user_id === uid).map(x => x.pool_id)));
    if (mine.length){
      const q = await sb.from("messages").select("id,pool_id,user_id,body,created_at").in("pool_id", mine).order("created_at");
      msgs = q.data || [];
      if (featureKnown("reads")){ const rd = await sb.from("chat_reads").select("pool_id,last_read_at").in("pool_id", mine); if (!rd.error){ LIVE.serverReads = {}; (rd.data || []).forEach(x => { LIVE.serverReads[x.pool_id] = x.last_read_at; }); } }
      if (featureOn("plans")){
        const base = "pool_id,total,amounts,proposed_by,accepted";
        let fp = await sb.from("fare_plans").select(base + (featureOn("planVersion") ? ",version" : "")).in("pool_id", mine);
        if (fp.error && !LIVE.features) fp = await sb.from("fare_plans").select(base).in("pool_id", mine);
        plans = fp.error ? [] : (fp.data || []);
      }
      const gone = mine.filter(id => !rows.some(r => r.id === id)).slice(0, 50);
      if (gone.length && !featureKnown("notifications")){
        const cq = await sb.from("pools").select("*").in("id", gone).eq("cancelled", true).gte("departs_at", new Date(Date.now() - timing("cancelNoticeDays")*86400000).toISOString());
        cancelledMine = (cq.data || []).filter(r => r.host_id !== uid);
      }
    }
    const ids = Array.from(new Set(rows.map(r => r.host_id).concat(mem.map(x => x.user_id), msgs.map(x => x.user_id), state.blocked)));
    if (ids.length){
      const n = await sb.from("profiles").select("id,name").in("id", ids);
      (n.data || []).forEach(x => { names[x.id] = x.name; });
    }
  }
  const hosted = {}; rows.forEach(r => { hosted[r.host_id] = (hosted[r.host_id] || 0) + 1; });
  const keep = {};
  pools.forEach(p => { keep[p.id] = {unread:p.unread, split:p.split, members:p.members.slice(), mine:isMember(p)}; });

  Object.keys(users).forEach(k => { delete users[k]; });
  const person = id => { if (K(id) !== "me" && !users[id]) users[id] = {name:names[id] || "UPES student", gender:"other", phone:"", share:false, hosted:hosted[id] || 0}; };
  rows.forEach(r => person(r.host_id)); mem.forEach(x => person(x.user_id)); msgs.forEach(x => person(x.user_id)); state.blocked.forEach(person);

  const mapPlan = pl => { if (!pl) return null; const am = {}; Object.keys(pl.amounts || {}).forEach(id => { am[K(id)] = pl.amounts[id]; }); return {total:pl.total, amounts:am, by:K(pl.proposed_by), accepted:(pl.accepted || []).map(K), version:pl.version == null ? null : pl.version}; };
  const fresh = rows.map(r => {
    const mm = mem.filter(x => x.pool_id === r.id).sort((x, y) => new Date(x.joined_at) - new Date(y.joined_at));
    const inIt = !!uid && mm.some(x => x.user_id === uid);
    let members;
    const messages = [];
    if (inIt){
      members = mm.map(x => K(x.user_id));
      mm.forEach(x => messages.push({type:"sys", text:(x.user_id === uid ? "You" : (names[x.user_id] || "A student")) + (x.user_id === r.host_id ? " started the pool." : " joined the pool."), at:new Date(x.joined_at)}));
      msgs.filter(x => x.pool_id === r.id).forEach(x => messages.push({type:"msg", from:K(x.user_id), text:x.body, at:new Date(x.created_at)}));
      messages.sort((x, y) => x.at - y.at);
    } else {
      members = [K(r.host_id)];
      for (let i = 1; i < r.members_count; i++){
        const pid = "seat" + i + "-" + r.id;
        users[pid] = {name:"Co-rider", gender:"other", phone:"", share:false, hosted:0};
        members.push(pid);
      }
    }
    const k = keep[r.id] || {};
    return {id:r.id, from:rowEnd(r, "from"), to:rowEnd(r, "to"), time:new Date(r.departs_at), cab:r.cab, host:K(r.host_id), members:members,
      fare:r.fare, bags:r.bags, note:r.note || "", women:r.women_only, arrival:r.trip_code ? (r.direction === "in" ? "Arriving on " : "Travelling on ") + r.trip_code : "",
      code:normCode(r.trip_code), stops:r.stops || [], messages:messages, unread:k.unread || 0, shareMe:false, split:(k.split && k.split.dirty) ? k.split : null, plan:mapPlan(plans.find(x => x.pool_id === r.id)), joinedAt:inIt ? new Date((mm.find(x => x.user_id === uid) || {}).joined_at) : null, cancelled:false, created:new Date(r.created_at)};
  });

  pools.length = 0; fresh.forEach(p => pools.push(p));

  // what changed since last time, for the bell and the unread dot
  const lastRead = readMap();
  pools.forEach(p => {
    if (!isMember(p)) return;
    const k = keep[p.id];
    const chat = p.messages.filter(x => x.type === "msg");
    const viewing = state.view === "board" && state.boardPool === p.id && state.boardTab === "chat" && !document.hidden;
    if (viewing){ p.unread = 0; markRead(p); }
    else {
      const since = lastRead[p.id] ? new Date(lastRead[p.id]) : p.joinedAt;
      p.unread = chat.filter(x => x.from !== "me" && (!since || x.at > since)).length;
      const last = chat[chat.length - 1];
      if (!featureKnown("notifications") && k && k.mine && p.unread > (k.unread || 0) && last && last.from !== "me") notify(nm(last.from) + ": " + last.text, "board", p.id);
    }
    if (!featureKnown("notifications") && k && k.mine && p.host === "me") p.members.filter(m => m !== "me" && k.members.indexOf(m) < 0).forEach(m => { notify(nm(m) + " joined your pool to " + ends(p)[1].name + ".", "board", p.id); toast(nm(m) + " joined your pool."); });
  });
  // tell members when a host cancelled a pool they were in (once per browser)
  if (cancelledMine.length && !featureKnown("notifications")){
    let told = []; try { told = JSON.parse(localStorage.getItem("ts-cancel-told") || "[]"); } catch(e){}
    cancelledMine.forEach(r => {
      if (told.indexOf(r.id) >= 0) return; told.push(r.id);
      const t = new Date(r.departs_at);
      const text = "The host cancelled the pool " + rowEnd(r, "from").name + " → " + rowEnd(r, "to").name + " (" + fmtDay(t) + ", " + fmt12(t) + ").";
      notify(text, "find"); toast(text);
    });
    try { localStorage.setItem("ts-cancel-told", JSON.stringify(told.slice(-100))); } catch(e){}
  }
  scheduleDeparture();
}
let liveLoading = null, liveAgain = false;
function liveRefresh(){
  if (liveLoading){ liveAgain = true; return liveLoading; }
  liveLoading = (async () => {
    try { await liveLoad(); checkNewlyFull(); LIVE.fails = 0; if (LIVE.mode === "stale"){ setMode("live"); toast("Back online."); } }
    catch(e){ LIVE.fails += 1; if (LIVE.fails >= 2 && LIVE.mode === "live") setMode("stale"); }
    liveLoading = null;
    liveRender();
    if (liveAgain){ liveAgain = false; liveRefresh(); }
  })();
  return liveLoading;
}
/* A fingerprint of what the Pool chat screen shows; if it hasn't changed, don't redraw. */
function boardSig(){
  const p = currentBoardPool();
  const pools = myPools().map(x => x.id + ":" + x.members.length + ":" + poolStatus(x)).join(",");
  const cur = p ? [p.id, p.members.join(","), p.messages.length, p.messages.length ? +p.messages[p.messages.length - 1].at : 0,
                   JSON.stringify(p.plan), poolStatus(p), chatOpen(p), p.unread].join("|") : "none";
  return [state.boardTab, me ? me.name : "", pools, cur].join("#");
}
function liveRender(){
  renderTop();
  const v = state.view;
  if (v === "start" || v === "profile" || v === "privacy" || v === "terms" || v === "contact") return;
  if (v === "board"){
    if (state.boardTab === "split" && document.activeElement && document.activeElement.closest && document.activeElement.closest(".split") && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
    const sig = boardSig();
    if (sig === LIVE.boardSig && $("#boardBody").childElementCount) return;  // nothing on this screen changed
    LIVE.boardSig = sig;
    const inp = $("#chatInput"), val = inp ? inp.value : "", had = !!inp && document.activeElement === inp;
    const log = $("#chatLog"), pid = state.boardPool;
    const reading = log && (log.scrollHeight - log.scrollTop - log.clientHeight > 80) ? log.scrollTop : null;
    const before = log ? log.querySelectorAll(".msg").length : 0;
    renderBoardView();
    const again = $("#chatInput"); if (again){ again.value = val; if (had) again.focus(); }
    const nl = $("#chatLog");
    if (nl && reading != null && state.boardPool === pid){
      nl.scrollTop = reading;  // keep your place while you read older messages
      if (nl.querySelectorAll(".msg").length > before){
        const pill = document.createElement("button"); pill.type = "button"; pill.className = "new-pill"; pill.textContent = "New messages ↓";
        pill.addEventListener("click", () => { nl.scrollTop = nl.scrollHeight; pill.remove(); });
        nl.appendChild(pill);
      }
    }
    return;
  }
  renderView();
}
