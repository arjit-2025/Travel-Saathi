/* ---------- Pool chat ----------
   The chat comes first (v56): on phones it fills the screen, with the trip's details as a third tab; on laptops they stand beside
   it. Every part is drawn by itself and only when it changed (035-paint), so a refresh never touches the message box, the place
   you're reading at or the numbers you're typing into the fare plan. */
/* out: my messages the server hasn't confirmed yet, in the order they were sent: {key, ref, pool, text, at, after, state}, state "sending",
   "sent" (it's there; the chat hasn't loaded again yet), "failed" or "again" (being tried again). lost: a failed one that got no answer
   and goes out by itself later (sendLate, 460). offer: the pool just joined or posted, for the line about the way back. twin: which message in the chat
   used to be which of those, so it keeps its place on the screen. drafts: what's typed in each pool's message box. plans: what's
   typed into each pool's fare plan. All kept by pool id, because every refresh brings new pool objects. */
const CHAT = {out:[], refs:new Set(), twin:{}, no:0, busy:false, drafts:{}, plans:{}, toEnd:false, atEnd:true, offer:null};
/* On sign-out: nothing of this student's messages stays in the page. */
function chatReset(){ Object.assign(CHAT, {out:[], twin:{}, drafts:{}, plans:{}, offer:null, refs:new Set()}); tabKeep("ts-unsent", null); pushPrefSet("ts-waiting", null); }
/* What hasn't gone out yet, and what's typed in the message boxes, for a page that the phone closes meanwhile (v57). What waits for a
   connection is kept in the browser too (v59): it goes out by itself, also when the app was closed in between and is opened again.
   refs: the messages this page has sent or taken over, so that it leaves alone what waits in another tab. */
function keepUnsent(){
  const out = CHAT.out.filter(o => o.state !== "sent").map(o => ({pool:o.pool, text:o.text, at:+o.at, after:o.after, ref:o.ref, no:o.state === "failed" && !o.lost})), drafts = {};   // no: the server refused it
  Object.keys(CHAT.drafts).forEach(id => { if (CHAT.drafts[id].trim()) drafts[id] = CHAT.drafts[id]; });
  if (!LIVE.on || !LIVE.uid) return;
  tabKeep("ts-unsent", out.length || Object.keys(drafts).length ? {uid:LIVE.uid, out:out, drafts:drafts} : null);
  const waits = keptOut(LIVE.uid).filter(o => !CHAT.refs.has(o.ref)).concat(out.filter(o => !o.no));
  pushPrefSet("ts-waiting", waits.length ? JSON.stringify({uid:LIVE.uid, out:waits}) : null);
}
/* This student's messages that wait in the browser, for a day at most. */
function keptOut(uid){
  let k = null; try { k = JSON.parse(localStorage.getItem("ts-waiting")); } catch(e){}
  return k && uid && k.uid === uid ? listOf(k.out).filter(o => Date.now() - o.at < 86400000) : [];
}
function unsentBack(){
  const k = tabKept("ts-unsent"), mine = k && k.uid === LIVE.uid && Array.isArray(k.out) ? k : {out:[]};
  CHAT.drafts = Object.assign({}, mine.drafts);
  CHAT.out = mine.out.concat(keptOut(LIVE.uid).filter(o => !mine.out.some(x => x.ref === o.ref)))
    .map(o => ({key:"out"+(++CHAT.no), pool:o.pool, text:String(o.text), at:new Date(o.at), after:o.after, ref:o.ref, state:"failed", lost:!o.no}));
  CHAT.out.forEach(o => CHAT.refs.add(o.ref));
}

const ONE_COLUMN = window.matchMedia("(max-width:920px)");   // where the trip's details have no place beside the chat (100-pool-chat.css)
ONE_COLUMN.addEventListener("change", () => { if (state.view === "board") renderBoardView(); });
function boardTab(){
  const t = state.boardTab, p = t === "split" && findPool(state.boardPool);
  return t === "trip" && !ONE_COLUMN.matches || p && p.cancelled ? "chat" : t;
}
/* The pools with a chat to open: mine, and the ones that were cancelled under me (235). */
function chatPools(){ return myPools().concat(fellThrough()); }
/* The student is looking at this pool's messages right now, so they count as read. */
function chatOnScreen(p){ return state.view === "board" && state.boardPool === p.id && boardTab() === "chat" && !document.hidden; }
function currentBoardPool(){
  const mine = chatPools(), last = state.boardPool || tabKept("ts-chat");   // kept in this tab, for when the phone closed the page meanwhile
  const p = mine.find(x => x.id===last) || ridesNearest()[0] || mine.sort((a,b)=>b.time-a.time)[0] || null;
  state.boardPool = p ? p.id : null; tabKeep("ts-chat", state.boardPool);
  return p;
}
const BOARD_FRAME = '<div class="sb-bar" id="sbBar"></div><div id="sbThanks"></div><div class="sb-layout">'+
  '<section class="chat-panel" aria-label="Chat, fare plan and trip"><div class="chat-head chips" role="tablist" aria-label="This pool" id="boardTabs"></div>'+
    '<div class="chat-tab" id="boardTabBody" role="tabpanel"></div></section>'+
  '<aside class="panel trip-panel" id="sbTrip" aria-label="Trip details"></aside></div>';
function renderBoardView(){
  const body = $("#boardBody");
  if (!me){ paint(body, waitForMe() || emptyState("Sign in to use pool chat","Each pool you join gets a private group chat with contacts, a fare plan and safety tools.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin" data-say="Sign in with your UPES email to use your pools’ chats.">Sign in</button>')); return; }
  const w = waitForMine(); if (w){ paint(body, w); return; }
  const p = currentBoardPool();
  if (!p){ paint(body, emptyState("No pools to coordinate yet","Join a pool or start one, and its private chat appears here.",'<a class="btn btn-primary btn-sm btn-find" href="#find">Find a pool</a><a class="btn btn-ghost btn-sm" href="#start">Start a pool</a>')); return; }
  paint(body, BOARD_FRAME);
  const tab = boardTab(), mine = chatPools().sort((a,b)=>a.time-b.time), name = x => esc((x.cancelled ? "Cancelled: " : "")+fmtDay(x.time)+", "+fmt12(x.time)+" to "+ends(x)[1].name);
  if (chatOnScreen(p)){ p.unread = 0; markRead(p); ringsOver(p); }
  // when and where to come first: on a phone the end of a long line is cut off
  paint($("#sbBar"), (mine.length > 1 ? '<label class="sr" for="poolSel">Pool</label><select class="inp pool-select" id="poolSel">'+mine.map(x => '<option value="'+x.id+'">'+name(x)+'</option>').join("")+'</select>'
      : '<p class="pool-now">'+name(p)+esc(", from "+ends(p)[0].name)+'</p>')+
    (p.cancelled ? '' : '<button class="btn btn-soft btn-sm" type="button" data-act="contacts" data-id="'+p.id+'">'+ic("phone",16)+'Contacts</button>')+
    '<button class="btn btn-soft btn-sm" type="button" data-act="safety" data-id="'+p.id+'">'+ic("shield",16)+'Safety</button>'+
    (isDeparted(p) ? '' : '<button class="icon-btn" type="button" data-act="share" data-id="'+p.id+'" aria-label="Share pool">'+ic("share",17)+'</button>'));
  if ($("#poolSel")) $("#poolSel").value = p.id;
  const fold = $("#sbThanks details"), open = !!fold && fold.open && fold.dataset.pool === p.id;
  if (paint($("#sbThanks"), p.cancelled ? cancelledCard(p, true) : thanksFold(p)) && open && $("#sbThanks details")) $("#sbThanks details").open = true;
  paintTabs($("#boardTabs"), "btab", [["chat", ic("chat",15)+'Chat'+(p.unread ? ' <span class="cnt">'+p.unread+' new</span>' : '')], ["split", ic("calc",15)+'Fare plan'], ["trip", ic("ticket",15)+'Trip']].filter(t => t[0] !== "split" || !p.cancelled), tab, "boardTabBody");
  $(".chat-panel").classList.toggle("fit", tab === "chat");   // only the messages scroll in a box of their own
  paint($("#sbTrip"), ONE_COLUMN.matches ? "" : tripHTML(p));
  if (tab === "chat") renderChat(); else if (tab === "split") renderSplit(p); else paint($("#boardTabBody"), '<div class="trip-tab">'+tripHTML(p)+'</div>');
  renderTop();
}
/* Everything about the trip: beside the chat on laptops, the Trip tab on phones. */
function tripHTML(p){
  const e = ends(p), f = free(p), st = poolStatus(p);
  let crew = p.members.filter(m => m !== p.host).map(m => '<li>'+avatar(m,"sm")+'<div><b>'+esc(m==="me"?me.name+" (you)":nm(m))+'</b><small>'+(m==="me"?"You":isGone(m)?"Was on this ride":"Co-rider, email verified")+'</small></div></li>').join("");
  for (let i=0;i<f;i++) crew += '<li class="empty-seat"><span class="avatar sm">'+ic("plus",13)+'</span><div><small>Open seat</small></div></li>';
  return '<div class="tp-head"><b><span class="live-dot" aria-hidden="true"></span>Trip details</b>'+(p.cancelled?'<span class="status past">Cancelled</span>':underway(p)?'<span class="status open">Now</span>':st==="departed"?'<span class="status past">Completed</span>':st==="full"?'<span class="status full">Pool full</span>':'<span class="status open">'+f+' open</span>')+'</div>'+
    '<div class="trip"><span class="rt-dot"></span><div><span class="rt-lbl">Pickup</span><span class="rt-place" title="'+esc(e[0].addr||e[0].name)+'">'+esc(e[0].name)+'</span></div><span class="rt-conn"></span><div class="rt-mid"><span class="rt-time">'+ic("clock",13)+fmt12(p.time)+', '+fmtDay(p.time)+'</span></div><span class="rt-dot to"></span><div><span class="rt-lbl">Drop-off</span><span class="rt-place" title="'+esc(e[1].addr||e[1].name)+'">'+esc(e[1].name)+'</span></div></div>'+
    '<p class="hint">'+(e[0].addr && e[0].addr !== e[0].name ? 'Pickup: '+esc(e[0].addr)+'<br>' : '')+(e[1].addr && e[1].addr !== e[1].name ? 'Drop-off: '+esc(e[1].addr)+'<br>' : '')+'<a href="'+mapsUrl(e[0],e[1])+'" target="_blank" rel="noopener">Directions in Google Maps</a></p>'+
    (p.stops.length?'<p class="hint">Stops: '+esc(p.stops.join(", "))+'</p>':'')+
    '<div class="host-card">'+avatar(p.host)+'<div><b>'+esc(p.host==="me"?me.name+" (host, you)":nm(p.host)+" (host)")+'</b><small>'+(p.host==="me"?"You’re hosting this pool":isGone(p.host)?"Started this pool":"UPES student, email verified")+'</small>'+(isGone(p.host)?'':'<small class="hc-lock">'+ic("lock",12)+'Numbers show if both share</small>')+'</div></div>'+
    '<p class="hint">Target cab: <b>'+CABS[p.cab].name+' ('+cap(p)+' seats)</b>, '+BAGS[p.bags].toLowerCase()+'</p>'+
    (p.note?'<p class="hint">“'+esc(p.note)+'”</p>':'')+
    '<div><p class="flabel">Crew members ('+(p.members.length-1)+' joined)</p><ul class="crew-list">'+crew+'</ul></div>'+
    '<div class="fare-box"><div><small>Estimated total fare</small><b>'+(p.fare?rupees(p.fare):"Not set")+'</b></div><button class="btn btn-ghost btn-sm" type="button" data-act="split" data-id="'+p.id+'">Fare plan</button></div>'+
    '<div class="eco-box">'+ic("leaf",22)+'<div><b>'+kg(co2Now(p))+' of CO₂ avoided</b><small>'+(f>0?'Rises to '+kg(co2Full(p))+' when the pool fills. ':'Compared with everyone taking their own cab. ')+'<button class="link-btn" type="button" data-act="co2info">How we estimate</button></small></div></div>'+
    moveButton(p, ic("clock",16)+"Change the time", "btn-ghost btn-block")+
    (isDeparted(p) ? '' : '<button class="btn btn-danger btn-block" type="button" data-act="leave" data-id="'+p.id+'">'+(p.host==="me" ? "Cancel this pool" : "Leave this pool")+'</button>');
}

/* ---------- the messages ---------- */
const DAY_REPLIES = [SAYS.here, SAYS.cab, SAYS.late(5)], QUICK_REPLIES = ["I’ll book the cab 🙋", ...DAY_REPLIES, "Booked the cab ✅", "Reached, thanks all 🙌"];
/* On ride day (238) the ones about the pickup come first. Afterwards only "Reached" still makes sense, and "I paid for the cab", which
   opens a box (242). */
function quickReplies(p){
  const day = rideDay(p) ? DAY_REPLIES : [], after = isDeparted(p) && !day.length, chip = q => '<button class="chip" type="button" data-quick="'+esc(q)+'">'+esc(q)+'</button>';
  return day.map(chip).join("")+(canPay(p) && !payState(p).who.length ? payTap(p, "ask", "I paid for the cab 💸", "chip") : "")+QUICK_REPLIES.filter((q, i, all) => after ? i === all.length - 1 : day.indexOf(q) < 0).map(chip).join("");
}
const MESSAGE_BOX = '<div class="quick" id="quickRow" role="group" aria-label="Quick replies"></div>'+
  '<form class="composer" id="composer"><label class="sr" for="chatInput">Message your pool</label><input class="inp" id="chatInput" autocomplete="off" maxlength="300" enterkeyhint="send" placeholder="Message your pool…"><button class="send-btn" type="submit" aria-label="Send">'+ic("send",19)+'</button></form>';
function renderChat(){
  const p = currentBoardPool(), host = $("#boardTabBody"); if (!me || !p || !host || boardTab() !== "chat") return;
  const opened = paint(host, '<div id="crewBar"></div><div class="chat-wrap"><div class="chat-body" id="chatLog" role="log" aria-label="Messages" tabindex="0" data-pool="'+p.id+'"></div>'+
    '<button class="new-pill" type="button" id="chatNew" hidden>New messages ↓</button></div><div id="chatFoot"></div>');
  const log = $("#chatLog"), atEnd = opened || CHAT.toEnd || log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  paint($("#crewBar"), payLine(p) || crewBar(p));
  if (paint($("#chatFoot"), chatOpen(p) ? MESSAGE_BOX : '<p class="hint chat-over">'+(p.cancelled ? "This pool was cancelled" : "This ride left more than "+timing("chatGraceHours")+" hours ago")+', so its chat is closed. You can still read it.</p>') && chatOpen(p)) $("#chatInput").value = CHAT.drafts[p.id] || "";
  if ($("#quickRow")) paint($("#quickRow"), quickReplies(p));   // by itself: what's being typed below it stays as it is
  const added = paintList(log, chatItems(p)), mine = added.some(n => n.classList.contains("out"));
  if (opened){ added.forEach(n => n.classList.add("still")); if (roomWatch){ roomWatch.disconnect(); roomWatch.observe(log); } }   // a chat that was just opened is simply there
  // at the end of the chat new messages come into view; while you read older ones your place stays, and a button says there are new ones
  if (atEnd || mine){ log.scrollTop = log.scrollHeight; $("#chatNew").hidden = true; }
  else if (added.some(n => n.matches(".them"))) $("#chatNew").hidden = false;
  CHAT.toEnd = false; CHAT.atEnd = atEnd || mine;
}
/* The room for the messages changes without any new one: the strip above them opens (238), a line comes up under the top bar, or the font
   arrives late. Whoever was reading the newest message goes on seeing it (v59). */
function keepEnd(){ const log = $("#chatLog"); if (log && CHAT.atEnd) log.scrollTop = log.scrollHeight; }
const roomWatch = window.ResizeObserver ? new ResizeObserver(keepEnd) : null;
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", keepEnd);
function chatItems(p){
  const items = []; let day = "";
  const add = (key, at, html) => { const d = dayKey(at); if (d !== day){ day = d; items.push({key:"day"+d, html:'<div class="chat-day"><span>'+fmtDay(at)+'</span></div>'}); } items.push({key:key, html:html}); };
  const bubble = (m, cls, meta) => '<div class="msg '+cls+'">'+(m.from === "me" ? "" : avatar(m.from,"sm"))+'<div><div class="meta">'+meta+'</div><div class="bubble">'+esc(m.text)+'</div></div></div>';
  const waiting = stillOut(p);
  let offer = CHAT.offer && CHAT.offer.pool === p.id ? returnLine(p) : "";
  const wayBack = () => { if (offer) add("offer", CHAT.offer.at, offer); offer = ""; };
  p.messages.forEach((m, i) => {
    if (offer && m.at > CHAT.offer.at) wayBack();
    if (m.type === "sys") add("sys"+(+m.at)+m.text, m.at, '<div class="sys'+(m.big?" big":"")+'">'+esc(m.text)+(m.plain ? '' : '<small>'+fmt12(m.at)+'</small>')+'</div>');
    else add(m.id == null ? "no"+i : CHAT.twin[m.id] || "id"+m.id, m.at, bubble(m, m.from === "me" ? "me" : "them", (m.from === "me" ? "You" : esc(nm(m.from)))+", "+fmt12(m.at)));
  });
  wayBack();
  const shut = chatOpen(p) ? "" : "Not sent: this "+(p.cancelled ? "pool was cancelled" : "chat is closed"), later = o => !shut && goesLater(o);
  waiting.forEach(o => add(o.key, o.at, bubble({from:"me", text:o.text}, "me out"+(o.state === "sent" ? "" : later(o) ? " later" : " "+o.state),
    o.state === "failed" ? shut || '<button class="link-btn" type="button" data-resend="'+o.key+'">'+(later(o) ? "Goes out once you’re online. Try now" : "Not sent. Tap to try again")+'</button>' : o.state === "sent" ? "You, "+fmt12(o.at) : "Sending…")));
  const moved = movedCard(p); if (moved) items.push({key:"moved", html:moved});   // another time (237): the question stays last until it's answered
  if (p.members.length === 1 && !isDeparted(p)) items.push({key:"alone", html:'<div class="chat-alone"><b>Nobody has joined yet</b><p>Share the pool in your hostel or class group. You’ll get a notification when someone joins.</p><button class="btn btn-primary btn-sm" type="button" data-act="share" data-id="'+p.id+'">'+ic("share",15)+'Share this pool</button></div>'});
  if (state.typing && state.typing.pool === p.id && !offline()) items.push({key:"typing", html:'<div class="typing">'+avatar(state.typing.from,"sm")+'<span class="dots" role="img" aria-label="'+esc(nm(state.typing.from))+' is typing"><i></i><i></i><i></i></span></div>'});
  return items;
}
/* My messages to this pool that aren't in its chat yet. One is there once the chat has the same words from me, newer than
   everything it had when I sent them; that also catches a message that did arrive although its answer got lost. */
function stillOut(p){
  const arrived = p.messages.filter(m => m.type === "msg" && m.from === "me" && m.id != null && !CHAT.twin[m.id]);
  CHAT.out = CHAT.out.filter(o => {
    const i = o.pool === p.id ? arrived.findIndex(m => m.id > o.after && m.text === o.text) : -1;
    if (i < 0) return true;
    CHAT.twin[arrived[i].id] = o.key; arrived.splice(i, 1); return false;
  });
  return CHAT.out.filter(o => o.pool === p.id);
}
/* A message shows at once, as "Sending…"; liveSendAll (460-live-actions) takes them to the server one by one. say: what the student
   reads once it's there, for a message that was sent from another page than the chat (238). */
function sendMsg(p, text, say){
  text = String(text).trim().slice(0, 300); if (!text) return;
  if (!LIVE.on){ demoSends(p, text, say); return; }
  const ref = newRef(); CHAT.refs.add(ref);
  CHAT.out.push({key:"out"+(++CHAT.no), ref:ref, pool:p.id, text:text, at:new Date(), after:p.messages.reduce((n, m) => Math.max(n, m.id || 0), 0), state:"sending", say:say});
  keepUnsent(); showOut(); liveSendAll();
}
/* How far my messages are shows in the chat, on the Fare plan tab (242), and on Home's ticket on ride day. Only what's on the screen is
   drawn: a hidden chat can't go to its end, and opening it later would leave the newest messages out of sight. */
function showOut(){
  const p = state.view === "board" && boardTab() === "split" && currentBoardPool();
  if (p) renderSplit(p); else if (state.view === "board") renderChat(); else if (state.view === "explore") renderExplore();
}

/* ---------- what's tapped and typed on this page ---------- */
document.addEventListener("click", e => {
  const bt = e.target.closest("[data-btab]"); if (bt){ state.boardTab = bt.dataset.btab; renderBoardView(); return; }
  const bl = e.target.closest("[data-board]"); if (bl){ state.boardPool = bl.dataset.board; state.boardTab = "chat"; }
});
$("#boardBody").addEventListener("click", e => {
  const p = me && currentBoardPool(), b = e.target.closest("button"); if (!p || !b) return;
  // a second tap on the same quick reply while the first is still on its way is a slip, not a second message
  if (b.dataset.quick){ if (!CHAT.out.some(o => o.pool === p.id && o.text === b.dataset.quick && o.state !== "failed")) sendMsg(p, b.dataset.quick); }
  else if (b.dataset.resend) LIVE.on ? liveSendAgain(p) : toast("Still no signal. It goes out by itself.");
  else if (b.id === "chatNew"){ const log = $("#chatLog"); log.scrollTop = log.scrollHeight; b.hidden = true; }
  else planClick(p, b);
});
$("#boardBody").addEventListener("submit", e => {
  e.preventDefault(); const p = currentBoardPool(), inp = $("#chatInput"); if (!p || !inp || !inp.value.trim()) return;
  const text = inp.value; inp.value = ""; delete CHAT.drafts[p.id]; sendMsg(p, text);
});
$("#boardBody").addEventListener("input", e => {
  const p = me && currentBoardPool(); if (!p) return;
  if (e.target.id === "chatInput"){ CHAT.drafts[p.id] = e.target.value; keepUnsent(); } else planTyped(p, e.target);
});
$("#boardBody").addEventListener("change", e => { if (e.target.id === "poolSel"){ state.boardPool = e.target.value; renderBoardView(); } });
// on phones the keyboard stays open when Send is tapped: the message box keeps the focus
$("#boardBody").addEventListener("mousedown", e => { if (e.target.closest(".send-btn") && document.activeElement === $("#chatInput")) e.preventDefault(); });
$("#boardBody").addEventListener("scroll", e => { const l = e.target; if (l.id !== "chatLog") return; CHAT.atEnd = l.scrollHeight - l.scrollTop - l.clientHeight < 40; if (CHAT.atEnd) $("#chatNew").hidden = true; }, true);

/* ---------- the fare plan ---------- */
/* A fare plan is in exactly one of these states. */
function planState(p){
  const pl = p.plan; if (!pl) return "none";
  const same = Object.keys(pl.amounts).length === p.members.length && p.members.every(m => pl.amounts[m] != null);
  if (!same) return "outdated";
  return p.members.every(m => pl.accepted.indexOf(m) >= 0 || isGone(m)) ? "agreed" : "proposed";
}
function planKey(p){ return p.plan ? (p.plan.version != null ? "v" + p.plan.version : JSON.stringify([p.plan.total, p.plan.amounts, p.plan.by])) : "none"; }
/* The numbers on this screen: the group's plan, or what the student has typed since (dirty). baseKey: the plan they started from. */
function planDraft(p){
  const had = CHAT.plans[p.id]; if (had && (had.dirty || had.baseKey === planKey(p))) return had;
  return CHAT.plans[p.id] = {total:p.plan ? p.plan.total : p.fare || "", amounts:p.plan ? Object.assign({}, p.plan.amounts) : {}, baseKey:planKey(p), dirty:false};
}
/* True while your typed numbers differ from the current plan. Agree is hidden then, so you can't agree to numbers you aren't looking at. */
function draftDiffers(p){
  const S = planDraft(p); if (!S.dirty) return false;
  if (!p.plan) return true;
  if (Math.round(+S.total || 0) !== p.plan.total) return true;
  return p.members.some(m => Math.round(+S.amounts[m]) !== p.plan.amounts[m]);
}
function renderSplit(p){
  const host = $("#boardTabBody"), who = m => esc(m==="me"?"You":nm(m)), paid = payState(p);
  if (paid.who.length){ paint(host, payView(p, paid)); fillCodes(host); return; }   // somebody paid for the cab: from here on it's about paying them back (242)
  paint(host, '<div class="split"><h2>Fare plan</h2><div id="spPay"></div><p class="hint">Your group decides who pays what. '+(isDeparted(p) ? "" : "After the ride, whoever paid for the cab adds their UPI ID here. ")+'Travel Saathi never handles money.</p><div id="spNote"></div>'+
    '<div class="field sp-total"><label class="flabel" for="spTotal">Total fare</label><div class="money"><span>₹</span><input class="inp" type="number" inputmode="numeric" min="0" step="1" id="spTotal"></div></div>'+
    p.members.map(m => '<div class="split-row"><div class="who">'+avatar(m,"sm")+'<div><b>'+who(m)+'</b>'+(m===p.host?'<small class="sp-host">Host</small>':'')+'<small class="agreed-tag" data-agreed="'+m+'" hidden>'+ic("check",13)+'Agreed</small></div></div><div class="money"><span>₹</span><input class="inp" type="number" inputmode="numeric" min="0" step="1" data-amt="'+m+'" aria-label="Amount for '+(m==="me"?"you":who(m))+'"></div></div>').join("")+
    '<div class="split-status" id="spStatus" role="status"></div>'+
    '<div class="cta-row"><button class="btn btn-ghost btn-sm" type="button" id="spEqual">Fill in equal shares</button><button class="btn btn-primary btn-sm" type="button" id="spPost"></button></div></div>');
  paint($("#spPay"), payAsk(p));
  const S = planDraft(p), put = (inp, v) => { v = v == null ? "" : String(v); if (inp.value !== v && inp !== document.activeElement) inp.value = v; };
  put($("#spTotal"), S.total); $$("[data-amt]", host).forEach(inp => put(inp, S.amounts[inp.dataset.amt]));
  paintPlan(p);
}
/* The note on top, the "agreed" marks, whether it adds up and the button: they follow every number typed. */
function paintPlan(p){
  const S = planDraft(p), st = planState(p), editing = draftDiffers(p), shown = !!p.plan && !editing && (st === "proposed" || st === "agreed");
  const asked = p.members.filter(m => !isGone(m)), count = p.plan ? asked.filter(m => p.plan.accepted.indexOf(m) >= 0).length : 0, who = p.plan ? esc(p.plan.by === "me" ? "You" : nm(p.plan.by)) : "";
  const note = (cls, icon, text, button) => '<div class="plan-note'+cls+'">'+(icon ? ic(icon,16) : "")+'<span>'+text+'</span>'+(button || "")+'</div>';
  let html;
  if (editing && p.plan){
    const newer = S.baseKey !== planKey(p);
    html = note(" warn", "edit", (newer ? who+' proposed a new plan while you were editing. The numbers below are your draft, not their plan.' : 'You’ve changed the numbers, so they no longer match the current plan.')+' Propose your numbers as a new plan, or discard your changes.',
      '<button class="btn btn-ghost btn-sm" type="button" id="spDiscard">'+(newer ? "Show their plan" : "Discard my changes")+'</button>');
  } else if (st === "none") html = note("", "", "No plan yet. "+(p.fare && +S.total === p.fare ? rupees(p.fare)+" is the host’s estimate: put in the real fare once you know it. " : "")+"Fill in who pays what, then propose it to the group.");
  else if (st === "outdated") html = note(" warn", "alert", "The people in this pool changed after the last plan. Propose a new one.");
  else if (st === "agreed") html = note(" ok", "check", "Everyone agreed to this plan. Pay each other by UPI after the ride.");
  else html = note("", "users", who+' proposed the plan shown below. Agreed so far: '+count+' of '+asked.length+'.',
    p.plan.accepted.indexOf("me") >= 0 ? "" : '<button class="btn btn-primary btn-sm" type="button" id="spAgree">Agree to this plan</button>');
  paint($("#spNote"), html);
  $$("[data-agreed]").forEach(t => { t.hidden = !(shown && p.plan.accepted.indexOf(t.dataset.agreed) >= 0); });
  paint($("#spPost"), ic("send",15)+(p.plan ? "Propose a new plan" : "Propose this plan"));
  $("#spPost").hidden = shown;   // the same numbers once more would only undo what everyone agreed to
  const sum = shown ? {cls:"plain", text:"Adds up to "+rupees(p.plan.total)+". To suggest other shares, change the numbers."} : planSum(p), el = $("#spStatus");
  el.className = "split-status "+(sum.cls || (sum.ok ? "ok" : S.dirty ? "warn" : "plain"));   // nothing typed yet isn't a mistake
  if (el.textContent !== sum.text) el.textContent = sum.text;
}
function planSum(p){
  const S = planDraft(p), total = +S.total || 0; let sum = 0, filled = 0;
  p.members.forEach(m => { const v = S.amounts[m]; if (v !== "" && v != null){ sum += Math.round(+v); filled++; } });   // whole rupees, as they are sent
  if (!total) return {ok:false, text:"Enter the total fare first."};
  if (filled < p.members.length) return {ok:false, text:"Add an amount for everyone ("+filled+" of "+p.members.length+" done)."};
  if (sum !== Math.round(total)) return {ok:false, text:"Amounts add up to "+rupees(sum)+", but the total is "+rupees(total)+"."};
  return {ok:true, text:"Adds up to "+rupees(total)+". Propose it so everyone can agree."};
}
function planTyped(p, inp){
  const S = planDraft(p);
  if (inp.id === "spTotal") S.total = inp.value; else if (inp.dataset.amt) S.amounts[inp.dataset.amt] = inp.value; else return;
  S.dirty = true; paintPlan(p);
}
function planClick(p, b){
  if (b.id === "spDiscard"){ delete CHAT.plans[p.id]; renderSplit(p); }
  else if (b.id === "spEqual"){
    const S = planDraft(p), total = Math.round(+S.total || 0); if (!total){ toast("Enter the total fare first."); $("#spTotal").focus(); return; }
    const n = p.members.length, base = Math.floor(total/n); let rem = total - base*n;
    p.members.forEach(m => { S.amounts[m] = base + (rem>0 ? 1 : 0); if (rem>0) rem--; });
    S.dirty = true; renderSplit(p);
  }
  else if (b.id === "spAgree") planAgree(p, b);
  else if (b.id === "spPost") planPropose(p, b);
}
async function planAgree(p, b){
  if (draftDiffers(p)){ paintPlan(p); return; }
  if (LIVE.on){
    const done = working(b, "Saving…"), res = await LIVE.sb.rpc("accept_fare_plan", p.plan.version != null ? {p_pool:p.id, p_version:p.plan.version} : {p_pool:p.id});
    await liveRefresh(); done(); toast(res.error ? liveErr(res.error) : "You agreed to the fare plan."); return;
  }
  p.plan.accepted.push("me"); delete CHAT.plans[p.id]; renderSplit(p); toast("You agreed to the fare plan.");
}
/* Makes these numbers the group's plan. "" when it worked, or what went wrong. */
async function setPlan(p, total, amounts){
  let now = p;
  if (LIVE.on){
    const sent = {}; p.members.forEach(m => { sent[m === "me" ? LIVE.uid : m] = amounts[m]; });
    const res = await LIVE.sb.rpc("propose_fare_plan", {p_pool:p.id, p_total:total, p_amounts:sent}); if (res.error) return liveErr(res.error);
    now = findPool(p.id);
  }
  if (now) now.plan = {total:total, amounts:amounts, by:"me", accepted:["me"], version:null};   // until the board has loaded again
  delete CHAT.plans[p.id]; return "";
}
async function planPropose(p, b){
  if (!planSum(p).ok){ paintPlan(p); toast(planSum(p).text); return; }
  const S = planDraft(p), total = Math.round(+S.total), amounts = {};
  p.members.forEach(m => { amounts[m] = Math.round(+S.amounts[m]); });
  const line = "Fare plan: "+p.members.map(m => (m==="me"?"me":firstName(m))+" "+rupees(amounts[m])).join(", ")+". Total "+rupees(total)+". Okay with everyone?";
  b.disabled = true; b.textContent = "Sending…";
  const no = await setPlan(p, total, amounts);
  b.disabled = false; b.painted = null;
  if (no){ if (b.isConnected) paintPlan(p); toast(no); return; }
  if (!LIVE.on) setTimeout(() => { if (p.plan){ p.plan.accepted = p.members.slice(); if (state.view === "board" && state.boardPool === p.id && state.boardTab === "split") renderSplit(p); } }, 2600);
  if (state.boardPool === p.id){ state.boardTab = "chat"; renderBoardView(); }
  sendMsg(p, line);
}
