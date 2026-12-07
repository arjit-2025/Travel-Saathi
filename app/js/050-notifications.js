/* ---------- Notifications ---------- */
function notify(text, view, poolId){
  state.notifs.unshift({text:text, at:new Date(), read:false, view:view||null, pool:poolId||null});
  saveNotifs();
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
    if (featureKnown("reads")){ LIVE.serverReads[p.id] = t; LIVE.sb.rpc("mark_read", {p_pool:p.id, p_at:t}).then(() => {}, () => {}); }
  }
}
function saveNotifs(){ if (!LIVE.on || !LIVE.uid || featureKnown("notifications")) return; try { localStorage.setItem("ts-notifs-" + LIVE.uid, JSON.stringify(state.notifs.slice(0, 30))); } catch(e){} }
function loadNotifs(){
  if (!LIVE.on || !LIVE.uid || featureKnown("notifications")) return;
  try { state.notifs = JSON.parse(localStorage.getItem("ts-notifs-" + LIVE.uid) || "[]").map(n => Object.assign(n, {at:new Date(n.at)})); } catch(e){ state.notifs = []; }
}
/* With shared notifications: stored notices, plus one line per pool with unread messages. */
function bellItems(){
  if (!featureKnown("notifications")) return state.notifs;
  const chats = myPools().filter(p => p.unread > 0).map(p => {
    const chat = p.messages.filter(x => x.type === "msg"), last = chat[chat.length - 1];
    return {text:p.unread + (p.unread === 1 ? " new message in " : " new messages in ") + routeText(p), at:last ? last.at : new Date(), read:false, view:"board", pool:p.id, synthetic:true};
  });
  return chats.concat(state.notifs);
}
function renderBell(){
  const items = bellItems(), unread = items.filter(n=>!n.read).length;
  $("#bellBtn").innerHTML = ic("bell", 19) + (unread ? '<span class="count-badge">'+unread+'</span>' : "");
  $("#bellBtn").setAttribute("aria-label", unread ? "Notifications, "+unread+" unread" : "Notifications");
  const menu = $("#bellMenu");
  if (!menu.hidden){
    menu.innerHTML = '<h3>Notifications</h3>' + (items.length ? items.slice(0,8).map((n,i) =>
      '<button type="button" class="bell-item'+(n.read?"":" unread")+'" data-n="'+i+'">'+ic(n.view==="board"?"chat":"bell",18)+'<span>'+esc(n.text)+'<small>'+ago(n.at)+'</small></span></button>').join("") : '<p class="bell-empty">Nothing yet. Updates about your pools show up here.</p>');
  }
}
$("#bellBtn").addEventListener("click", function(e){
  e.stopPropagation();
  const menu = $("#bellMenu"); menu.hidden = !menu.hidden; this.setAttribute("aria-expanded", String(!menu.hidden));
  renderBell();
});
$("#bellMenu").addEventListener("click", function(e){
  e.stopPropagation();
  const b = e.target.closest("[data-n]"); if (!b) return;
  const n = bellItems()[+b.dataset.n]; if (!n) return;
  n.read = true;
  if (n.id && LIVE.on) LIVE.sb.from("notifications").update({read:true}).eq("id", n.id).then(() => {}, () => {}); else saveNotifs();
  $("#bellMenu").hidden = true; $("#bellBtn").setAttribute("aria-expanded","false");
  if (n.pool) state.boardPool = n.pool;
  if (n.view) go(n.view); else renderTop();
});
document.addEventListener("click", function(){ const m = $("#bellMenu"); if (!m.hidden){ m.hidden = true; $("#bellBtn").setAttribute("aria-expanded","false"); } });

