/* ---------- Pool chat ---------- */
function currentBoardPool(){
  const mine = myPools();
  let p = mine.find(x => x.id===state.boardPool);
  if (!p){ p = mine.filter(x=>!isDeparted(x)).sort((a,b)=>a.time-b.time)[0] || mine.sort((a,b)=>b.time-a.time)[0] || null; state.boardPool = p ? p.id : null; }
  return p;
}
function renderBoardView(){
  const body = $("#boardBody");
  if (!me){ body.innerHTML = emptyState("chat","Sign in to use pool chat","Each pool you join gets a private group chat with contacts, a fare plan and safety tools.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin">Sign in</button>'); return; }
  const p = currentBoardPool();
  if (!p){ body.innerHTML = emptyState("inbox","No pools to coordinate yet","Join a pool or start one, and its private chat appears here.",'<a class="btn btn-primary btn-sm btn-find" href="#find">Find a pool</a><a class="btn btn-ghost btn-sm" href="#start">Start a pool</a>'); return; }
  if (state.boardTab === "chat"){ p.unread = 0; markRead(p); }
  const mine = myPools().sort((a,b)=>a.time-b.time);
  const e = ends(p), f = free(p), past = isDeparted(p);
  const crew = p.members.filter(m=>m!==p.host);
  let crewHtml = crew.map(m => '<li>'+avatar(m,"sm")+'<div><b>'+esc(m==="me"?me.name+" (you)":nm(m))+'</b><small>'+(m==="me"?"You":"Co-rider, email verified")+'</small></div></li>').join("");
  for (let i=0;i<f;i++) crewHtml += '<li class="empty-seat"><span class="avatar sm">'+ic("plus",13)+'</span><div><small>Open seat</small></div></li>';
  body.innerHTML =
    '<div class="sb-bar"><label class="sr" for="poolSel">Active pool</label><select class="inp pool-select" id="poolSel">'+mine.map(x => '<option value="'+x.id+'"'+(x.id===p.id?" selected":"")+'>'+esc(routeText(x))+' ('+fmtDay(x.time)+', '+fmt12(x.time)+')</option>').join("")+'</select>'+
      '<button class="btn btn-soft btn-sm" type="button" data-act="split" data-id="'+p.id+'">'+ic("calc",16)+'Fare split</button>'+
      '<button class="btn btn-soft btn-sm" type="button" data-act="contacts" data-id="'+p.id+'">'+ic("phone",16)+'Contacts</button>'+
      '<button class="btn btn-soft btn-sm" type="button" data-act="safety" data-id="'+p.id+'">'+ic("shield",16)+'Safety</button>'+
      (past?'':'<button class="icon-btn" type="button" data-act="share" data-id="'+p.id+'" aria-label="Share pool">'+ic("share",17)+'</button>')+'</div>'+
    '<div class="sb-layout">'+
      '<aside class="panel trip-panel">'+
        '<div class="tp-head"><b><span class="live-dot" aria-hidden="true"></span>Trip details</b>'+(poolStatus(p)==="departed"?'<span class="status past">Completed</span>':poolStatus(p)==="full"?'<span class="status full">Pool full</span>':'<span class="status open">'+f+' open</span>')+'</div>'+
        '<div class="trip"><span class="rt-dot"></span><div><span class="rt-lbl">Pickup</span><span class="rt-place" title="'+esc(e[0].addr||e[0].name)+'">'+esc(e[0].name)+'</span></div><span class="rt-conn"></span><div class="rt-mid"><span class="rt-time">'+ic("clock",13)+fmt12(p.time)+', '+fmtDay(p.time)+'</span></div><span class="rt-dot to"></span><div><span class="rt-lbl">Drop-off</span><span class="rt-place" title="'+esc(e[1].addr||e[1].name)+'">'+esc(e[1].name)+'</span></div></div>'+
        '<p class="hint" style="margin:0">'+(e[0].addr && e[0].addr !== e[0].name ? 'Pickup: '+esc(e[0].addr)+'<br>' : '')+(e[1].addr && e[1].addr !== e[1].name ? 'Drop-off: '+esc(e[1].addr)+'<br>' : '')+'<a href="'+mapsUrl(e[0],e[1])+'" target="_blank" rel="noopener">Directions in Google Maps</a></p>'+
        (p.stops.length?'<p class="hint" style="margin:0">Stops: '+esc(p.stops.join(", "))+'</p>':'')+
        '<div class="host-card">'+avatar(p.host)+'<div><b>'+esc(p.host==="me"?me.name+" (host, you)":nm(p.host)+" (host)")+'</b><small>'+(p.host==="me"?"You’re hosting this pool":hostLine(p.host).replace(/<[^>]+>/g,""))+'</small><small>'+ic("lock",12).replace('class="ic"','class="ic" style="display:inline;vertical-align:-1px"')+' Numbers shared only if both opt in</small></div></div>'+
        '<p class="hint" style="margin:0">Target cab: <b>'+CABS[p.cab].name+' ('+cap(p)+' seats)</b>, '+BAGS[p.bags].toLowerCase()+'</p>'+
        (p.note?'<p class="hint" style="margin:0">“'+esc(p.note)+'”</p>':'')+
        '<div><p class="flabel">Crew members ('+(p.members.length-1)+' joined)</p><ul class="crew-list">'+crewHtml+'</ul></div>'+
        '<div class="fare-box"><div><small>Estimated total fare</small><b>'+(p.fare?rupees(p.fare):"Not set")+'</b></div><button class="btn btn-ghost btn-sm" type="button" data-btab="split">Plan the split</button></div>'+
        '<div class="eco-box">'+ic("leaf",22)+'<div><b>'+kg(co2Now(p))+' of CO₂ avoided</b><small>'+(f>0?'Rises to '+kg(co2Full(p))+' when the pool fills. ':'Compared with everyone taking their own cab. ')+'<button class="link-btn" type="button" data-act="co2info">How we estimate</button></small></div></div>'+
      '</aside>'+
      '<section class="chat-panel" aria-label="Pool chat">'+
        '<div class="chat-head"><div class="chips" role="tablist"><button class="chip" role="tab" type="button" data-btab="chat" aria-selected="'+(state.boardTab==="chat")+'">'+ic("chat",15)+'Group chat <span class="cnt">'+p.messages.filter(m=>m.type==="msg").length+'</span></button><button class="chip" role="tab" type="button" data-btab="split" aria-selected="'+(state.boardTab==="split")+'">'+ic("calc",15)+'Fare plan</button></div><span class="trip-time">'+ic("clock",15)+fmtDay(p.time)+', '+fmt12(p.time)+'</span></div>'+
        '<div id="boardTabBody" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>'+
      '</section>'+
    '</div>';
  $("#poolSel").addEventListener("change", ev => { state.boardPool = ev.target.value; renderBoardView(); });
  if (state.boardTab==="chat") renderChat(); else renderSplit(p);
  renderTop();
}
function renderChat(){
  const p = currentBoardPool(); const host = $("#boardTabBody"); if (!p || !host) return;
  if (!$("#chatLog", host)){
    host.innerHTML = '<div class="chat-body" id="chatLog" role="log" aria-live="polite"></div>'+
      (!chatOpen(p)?'<p class="hint" style="padding:10px 14px;border-top:1px solid var(--line);margin:0">This trip ended more than 6 hours ago. The chat is read-only.</p>':
      '<div class="quick" aria-label="Quick replies">'+["I’m at the pickup point 📍","Cab’s here 🚕","Running 5 min late ⏳","Booked the cab ✅","Reached, thanks all 🙌"].map(q=>'<button class="chip" type="button" data-quick="'+esc(q)+'">'+esc(q)+'</button>').join("")+'</div>'+
      '<form class="composer" id="composer"><label class="sr" for="chatInput">Message your pool</label><input class="inp" id="chatInput" autocomplete="off" maxlength="300" placeholder="Coordinate with your pool…"><button class="send-btn" type="submit" aria-label="Send">'+ic("send",19)+'</button></form>');
    const form = $("#composer", host);
    if (form) form.addEventListener("submit", ev => { ev.preventDefault(); const v = $("#chatInput").value.trim(); if (!v) return; if (LIVE.on){ liveSend(p, v, true); return; } $("#chatInput").value = ""; sendMsg(p, v); });
  }
  const log = $("#chatLog", host);
  log.innerHTML = p.messages.map(m => {
    if (m.type==="sys") return '<div class="sys'+(m.big?" big":"")+'">'+esc(m.text)+'<small>'+fmt12(m.at)+'</small></div>';
    const mine = m.from==="me";
    return '<div class="msg '+(mine?"me":"them")+'">'+(mine?"":avatar(m.from,"sm"))+'<div><div class="meta">'+(mine?"You":esc(nm(m.from)))+', '+fmt12(m.at)+'</div><div class="bubble">'+esc(m.text)+'</div></div></div>';
  }).join("") + (state.typing && state.typing.pool===p.id ? '<div class="typing">'+avatar(state.typing.from,"sm")+'<span class="dots" aria-label="'+esc(nm(state.typing.from))+' is typing"><i></i><i></i><i></i></span></div>' : "");
  log.scrollTop = log.scrollHeight;
  log.addEventListener("scroll", () => { if (log.scrollHeight - log.scrollTop - log.clientHeight < 40){ const pill = $(".new-pill", log); if (pill) pill.remove(); } });
  paintSending();
}
/* One message is sent at a time; the send button and quick replies wait while it goes. */
let sendBusy = false;
function paintSending(){
  const b = $("#composer .send-btn"); if (b){ b.disabled = sendBusy; b.setAttribute("aria-label", sendBusy ? "Sending" : "Send"); }
  $$("[data-quick]").forEach(q => { q.disabled = sendBusy; });
}
function sendMsg(p, text){
  if (LIVE.on){ liveSend(p, text); return; }
  p.messages.push({type:"msg", from:"me", text:text, at:new Date()});
  renderChat();
  autoReply(p, text);
}
document.addEventListener("click", e => {
  const q = e.target.closest("[data-quick]"); if (q){ const p = currentBoardPool(); if (p) sendMsg(p, q.dataset.quick); return; }
  const bt = e.target.closest("[data-btab]"); if (bt){ state.boardTab = bt.dataset.btab; renderBoardView(); return; }
  const bl = e.target.closest("[data-board]"); if (bl){ state.boardPool = bl.dataset.board; }
});
/* A fare plan is in exactly one of these states. */
function planState(p){
  const pl = p.plan; if (!pl) return "none";
  const same = Object.keys(pl.amounts).length === p.members.length && p.members.every(m => pl.amounts[m] != null);
  if (!same) return "outdated";
  return p.members.every(m => pl.accepted.indexOf(m) >= 0) ? "agreed" : "proposed";
}
function planKey(p){ return p.plan ? (p.plan.version != null ? "v" + p.plan.version : JSON.stringify([p.plan.total, p.plan.amounts, p.plan.by])) : "none"; }
/* True while your typed numbers differ from the current plan. Agree is hidden then, so you can't agree to numbers you aren't looking at. */
function draftDiffers(p){
  const S = p.split; if (!S || !S.dirty) return false;
  if (!p.plan) return true;
  if (Math.round(+S.total || 0) !== p.plan.total) return true;
  return p.members.some(m => Math.round(+S.amounts[m]) !== p.plan.amounts[m]);
}
function renderSplit(p){
  const host = $("#boardTabBody");
  if (!p.split) p.split = p.plan ? {total:p.plan.total, amounts:Object.assign({}, p.plan.amounts), baseKey:planKey(p)} : {total:p.fare || "", amounts:{}, baseKey:planKey(p)};
  const S = p.split;
  const tick = m => { const st = planState(p); return (p.plan && !draftDiffers(p) && (st === "proposed" || st === "agreed") && p.plan.accepted.indexOf(m) >= 0) ? ' <small class="agreed-tag">agreed</small>' : ''; };
  host.innerHTML = '<div class="split"><h3>Fare plan</h3><p class="hint" style="margin:0 0 14px">Your group decides who pays what. Travel Saathi never handles money; pay each other by UPI after the ride.</p><div id="spNote"></div>'+
    '<div class="field" style="max-width:220px"><label class="flabel" for="spTotal">Total fare on the meter</label><div class="money"><span>₹</span><input class="inp" type="number" min="0" step="1" id="spTotal" value="'+esc(S.total)+'"></div></div>'+
    p.members.map(m => '<div class="split-row"><div class="who">'+avatar(m,"sm")+'<b>'+esc(m==="me"?"You":nm(m))+(m===p.host?' <small style="color:var(--ink-2);font-weight:500">(host)</small>':'')+tick(m)+'</b></div><div class="money"><span>₹</span><input class="inp" type="number" min="0" step="1" data-amt="'+m+'" value="'+esc(S.amounts[m]==null?"":S.amounts[m])+'" aria-label="Amount for '+esc(m==="me"?"you":nm(m))+'"></div></div>').join("")+
    '<div class="split-status" id="spStatus"></div>'+
    '<div class="cta-row"><button class="btn btn-ghost btn-sm" type="button" id="spEqual">Fill in equal shares</button><button class="btn btn-primary btn-sm" type="button" id="spPost">'+ic("send",15)+(p.plan ? "Propose a new plan" : "Propose this plan")+'</button></div></div>';
  hydrateIcons(host);

  function paintNote(){
    const st = planState(p), editing = draftDiffers(p);
    const iAgreed = !!p.plan && p.plan.accepted.indexOf("me") >= 0;
    const count = p.plan ? p.members.filter(m => p.plan.accepted.indexOf(m) >= 0).length : 0;
    const who = p.plan ? esc(p.plan.by === "me" ? "You" : nm(p.plan.by)) : "";
    let html;
    if (editing && p.plan){
      const newer = S.baseKey !== planKey(p);
      html = '<div class="plan-note warn">'+ic("edit",16)+'<span>'+(newer ? who+' proposed a new plan while you were editing. The numbers below are your draft, not their plan.' : 'You’ve changed the numbers, so they no longer match the current plan.')+' Propose your numbers as a new plan, or discard your changes.</span><button class="btn btn-ghost btn-sm" type="button" id="spDiscard">'+(newer ? "Show their plan" : "Discard my changes")+'</button></div>';
    } else if (st === "none") html = '<div class="plan-note"><span>No plan yet. Fill in who pays what, then propose it to the group.</span></div>';
    else if (st === "outdated") html = '<div class="plan-note warn">'+ic("alert",16)+'<span>The people in this pool changed after the last plan. Propose a new one.</span></div>';
    else if (st === "agreed") html = '<div class="plan-note ok">'+ic("check",16)+'<span>Everyone agreed to this plan. Pay each other by UPI after the ride.</span></div>';
    else html = '<div class="plan-note">'+ic("users",16)+'<span>'+who+' proposed the plan shown below. Agreed so far: '+count+' of '+p.members.length+'.</span>'+(iAgreed ? '' : '<button class="btn btn-primary btn-sm" type="button" id="spAgree">Agree to this plan</button>')+'</div>';
    const box = $("#spNote"); box.innerHTML = html; hydrateIcons(box);
    const dc = $("#spDiscard"); if (dc) dc.addEventListener("click", () => { p.split = null; renderSplit(p); });
    const ag = $("#spAgree");
    if (ag) ag.addEventListener("click", async () => {
      if (draftDiffers(p)){ paintNote(); return; }
      if (LIVE.on){
        ag.disabled = true;
        const res = p.plan.version != null ? await LIVE.sb.rpc("accept_fare_plan", {p_pool:p.id, p_version:p.plan.version})
                                           : await LIVE.sb.rpc("accept_fare_plan", {p_pool:p.id});
        if (res.error){ toast(liveErr(res.error)); await liveRefresh(); return; }
        await liveRefresh(); toast("You agreed to the fare plan."); return;
      }
      p.plan.accepted.push("me"); p.split = null; renderSplit(p); toast("You agreed to the fare plan.");
    });
  }
  function status(){
    const total = +S.total || 0; let sum = 0, filled = 0;
    p.members.forEach(m => { const v = S.amounts[m]; if (v!=="" && v!=null){ sum += +v; filled++; } });
    const el = $("#spStatus");
    if (!total){ el.className = "split-status warn"; el.textContent = "Enter the total fare first."; return false; }
    if (filled < p.members.length){ el.className = "split-status warn"; el.textContent = "Add an amount for everyone ("+filled+" of "+p.members.length+" done)."; return false; }
    if (Math.round(sum) !== Math.round(total)){ el.className = "split-status warn"; el.textContent = "Amounts add up to "+rupees(sum)+", but the total is "+rupees(total)+"."; return false; }
    el.className = "split-status ok"; el.textContent = "Adds up to "+rupees(total)+". Propose it so everyone can agree."; return true;
  }
  const edited = () => { S.dirty = true; status(); paintNote(); };
  $("#spTotal").addEventListener("input", ev => { S.total = ev.target.value; edited(); });
  $$("[data-amt]", host).forEach(inp => inp.addEventListener("input", ev => { S.amounts[ev.target.dataset.amt] = ev.target.value; edited(); }));
  $("#spEqual").addEventListener("click", () => {
    const total = Math.round(+S.total || 0); if (!total){ toast("Enter the total fare first."); return; }
    const n = p.members.length, base = Math.floor(total/n); let rem = total - base*n;
    p.members.forEach(m => { S.amounts[m] = base + (rem>0 ? 1 : 0); if (rem>0) rem--; });
    S.dirty = true;
    renderSplit(p);
  });
  $("#spPost").addEventListener("click", async () => {
    if (!status()) return;
    const line = "Fare plan: "+p.members.map(m => (m==="me"?"me":firstName(m))+" "+rupees(S.amounts[m])).join(", ")+". Total "+rupees(+S.total)+". Okay with everyone?";
    const total = Math.round(+S.total), amounts = {};
    p.members.forEach(m => { amounts[m] = Math.round(+S.amounts[m]); });
    if (LIVE.on){
      if (featureOn("plans")){
        const sent = {}; p.members.forEach(m => { sent[m === "me" ? LIVE.uid : m] = amounts[m]; });
        const res = await LIVE.sb.rpc("propose_fare_plan", {p_pool:p.id, p_total:total, p_amounts:sent});
        if (res.error){ toast(liveErr(res.error)); return; }
      }
    } else {
      p.plan = {total:total, amounts:amounts, by:"me", accepted:["me"]};
      setTimeout(() => { if (p.plan){ p.plan.accepted = p.members.slice(); if (state.view === "board" && state.boardPool === p.id && state.boardTab === "split") renderSplit(p); } }, 2600);
    }
    p.split = null;
    state.boardTab = "chat"; renderBoardView(); sendMsg(p, line);
  });
  status(); paintNote();
}

