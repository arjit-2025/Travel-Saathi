/* ---------- Notifications ---------- */
function notify(text, view, poolId){
  state.notifs.unshift({text:text, at:new Date(), read:false, view:view||null, pool:poolId||null});
  renderTop();
}
/* Kept in this browser per account, so they survive a reload. */
function readKey(){ return "ts-read-" + LIVE.uid; }
function readMap(){
  if (!LIVE.on || !LIVE.uid) return {};
  let m = {}; try { m = JSON.parse(localStorage.getItem(readKey()) || "{}"); } catch(e){}
  Object.keys(LIVE.serverReads || {}).forEach(id => { const s = new Date(LIVE.serverReads[id]).toISOString(); if (!m[id] || m[id] < s) m[id] = s; });
  return m;
}
function markRead(p){
  if (!LIVE.on || !LIVE.uid) return;
  const chat = p.messages.filter(x => x.type === "msg"), last = chat[chat.length - 1];
  if (!last) return;
  const m = readMap(), t = last.at.toISOString();
  if (!m[p.id] || m[p.id] < t){
    m[p.id] = t; try { localStorage.setItem(readKey(), JSON.stringify(m)); } catch(e){}
    LIVE.serverReads[p.id] = t; LIVE.sb.rpc("mark_read", {p_pool:p.id, p_at:t}).then(() => {}, () => {});
  }
}
/* The bell: stored notices, plus (on the live site) one line per pool with unread messages. Opening it counts as having seen them
   all (v57), so the number goes; what was new stays marked until the menu closes. seen: per pool, the newest message when the bell
   was last opened. fresh: what was new at that moment. */
const BELL = {seen:{}, fresh:new Set()};
function bellItems(){
  if (!LIVE.on) return state.notifs;
  const chats = myPools().filter(p => p.unread > 0).map(p => {
    const chat = p.messages.filter(x => x.type === "msg"), last = chat[chat.length - 1], at = last ? last.at : new Date();
    return {id:"chat-" + p.id, text:p.unread + (p.unread === 1 ? " new message in " : " new messages in ") + routeText(p), at:at, read:+at <= (BELL.seen[p.id] || 0), kind:"chat", pool:p.id};
  });
  return chats.concat(state.notifs);
}
function bellSeen(){
  const fresh = bellItems().filter(n => !n.read);
  BELL.fresh = new Set(fresh.map(n => n.id || n));
  noticesRead(fresh);
}
function noticesRead(list){
  const ids = list.filter(n => n.id && n.kind !== "chat").map(n => n.id);
  list.forEach(n => { n.read = true; if (n.kind === "chat") BELL.seen[n.pool] = +n.at; });
  if (ids.length && LIVE.on) LIVE.sb.from("notifications").update({read:true}).in("id", ids).then(() => {}, () => {});
}
/* Settled before anyone opened the bell (v58): the question about a new time is answered (kind: "moved"), or the pool is left, cancelled
   or hidden (no kind: whatever is about it). It doesn't count as new any more, and the phone needn't show it either. */
function noticesOver(p, kind){
  noticesRead(state.notifs.filter(n => n.pool === p.id && !n.read && (!kind || n.kind === kind))); ringsOver(p, kind);
}
/* Does the page already show what this notice says? Then it isn't said a second time, on top of it (v57). A cancelled pool or another
   time: its card is in sight (235, 237). A ride that comes up: so is its ticket on Home. Someone joined: that pool is open. A fare
   plan: it's the tab in front. Anything: the bell's list is open. */
function onScreen(n){
  if (!$("#bellMenu").hidden) return true;
  const card = {cancelled:".ride.gone", moved:'[data-moved="'+n.pool+'"]', reminder:'.next-ride [data-board="'+n.pool+'"]'}[n.kind];
  if (card && $$(card).some(el => { const r = el.getBoundingClientRect(); return r.bottom > 80 && r.top < window.innerHeight - 160; })) return true;
  if (state.view !== "board" || !n.pool || (currentBoardPool() || {}).id !== n.pool) return false;
  return n.kind === "joined" || n.kind === "reminder" || n.kind === "plan" && boardTab() === "split";
}
/* The same in one line, for under the top bar; the bell has the whole sentence with the way and the time. The database writes
   "Dev P. joined your pool <from> → <to> (Thu 24 Dec, 06:38 PM)." Only a pool that can't be opened any more says where it went. */
const SHORT = [   // update 20
  [/^(.+?) moved the pool .+ to (\d+:\d\d [ap]m) \((.+?)\)\. It was \d+:\d\d [ap]m( \()?/, m => m[1]+" moved your pool to "+m[2]+(m[4] ? ", "+m[3] : "")+"."],
  [/^(.+?) in your pool .+ is fine with the new time\.$/, m => m[1]+(m[1] === "Everyone" ? " in your pool" : "")+" is fine with the new time."],
  [/^(Your pool to .+ leaves at \d+:\d\d [ap]m) from /, m => m[1]+"."]];
function shortNotice(n){
  for (const s of SHORT){ const said = s[0].exec(n.text); if (said) return s[1](said); }
  const m = /^.*?( joined your pool| left your pool| proposed a fare plan|New pool for your alert| the pool\b)/.exec(n.text), to = / → (.+) \([^()]*\)/.exec(n.text);
  return !m ? n.text : m[0] + (m[1] === " the pool" && to ? " to "+to[1] : "") + ".";
}
/* What came in since the last look, on the page at once (v57), with the way there; not over a box that someone is reading: the bell has
   it. After the page was drawn (liveRefresh, 420), so that it's known what stands there. */
function tellNews(){
  const news = LIVE.news; LIVE.news = [];
  if (!dialogBusy()) news.filter(n => !onScreen(n)).slice(0, 2).forEach(n => toast(shortNotice(n), {news:true, label:noticeLeads(n) ? "Open" : "", fn:() => { noticesRead([n]); openNotice(n); renderBell(); }}));
}
function noticeLeads(n){ return !!(n.pool || n.view) || ["cancelled", "removed", "report"].indexOf(n.kind) >= 0; }
/* Where a notice leads (v57): to that pool, never to another one's chat; when a pool fell through, to the search. */
function openNotice(n){
  if (n.pool) openPool(n.pool, n.kind === "alert" ? "New pool for your alert" : "This pool has a free seat", n.kind === "plan" ? "split" : "chat");
  else if (n.kind === "cancelled"){ state.ridesTab = "active"; go("rides"); }   // there it stands with what to do next (235)
  else if (n.kind === "removed") go("find");
  else if (n.kind === "report"){ ADM.rtab = "new"; ADM.goTo = "admReports"; go("admin"); }   // only the site owner gets these (update 19)
  else if (n.view) go(n.view);
}
const BELL_ICONS = {moved:"clock", reminder:"clock", agreed:"check", report:"flag", thanks:"heart", chat:"chat", joined:"users", left:"users", plan:"calc", cancelled:"alert", removed:"alert", account:"alert"};
function renderBell(){
  const items = bellItems(), unread = items.filter(n=>!n.read).length;
  paintTitle(unread);
  paint($("#bellBtn"), ic("bell", 19) + (unread ? '<span class="count-badge">'+unread+'</span>' : ""));
  $("#bellBtn").setAttribute("aria-label", unread ? "Notifications, "+unread+" unread" : "Notifications");
  const menu = $("#bellMenu");
  if (!menu.hidden){
    paint(menu, '<h2>Notifications</h2>' + (items.length ? items.map((n,i) =>
      '<button type="button" class="bell-item'+(n.read && !BELL.fresh.has(n.id || n) ? "" : " unread")+'" data-n="'+i+'">'+ic(BELL_ICONS[n.kind] || (n.view==="board" ? "chat" : "bell"),18)+'<span>'+esc(n.text)+'<small>'+ago(n.at)+'</small></span></button>').join("") : '<p class="bell-empty">'+(LIVE.lost.notices ? 'Your notifications didn’t load. <button class="link-btn" type="button" data-again>Try again</button>' : 'Nothing yet. Updates about your pools show up here.')+'</p>'));
  }
}
$("#bellBtn").addEventListener("click", function(e){
  e.stopPropagation();
  const menu = $("#bellMenu"); menu.hidden = !menu.hidden; this.setAttribute("aria-expanded", String(!menu.hidden));
  if (menu.hidden) BELL.fresh.clear(); else { bellSeen(); menu.scrollTop = 0; $("#news").textContent = ""; }   // the list says it, so the line under the top bar goes
  renderBell();
});
function closeBell(){ $("#bellMenu").hidden = true; $("#bellBtn").setAttribute("aria-expanded", "false"); BELL.fresh.clear(); }
$("#bellMenu").addEventListener("click", function(e){
  e.stopPropagation();
  if (e.target.closest("[data-again]")){ liveRefresh(); return; }
  const b = e.target.closest("[data-n]"); if (!b) return;
  const n = bellItems()[+b.dataset.n]; if (!n) return;
  closeBell(); openNotice(n);
});
document.addEventListener("click", closeBell);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#bellMenu").hidden){ closeBell(); $("#bellBtn").focus(); } });

