/* ---------- Join, leave, share ---------- */
/* The one shared pop-up box. Every opening gets a new ticket, so a flow that waited for the network
   only touches the box if it is still its own and still open (dialogIs). */
let dlgTicket = 0;
function openDialog(title, html, onReady){
  dlgTicket++;
  $("#dlgTitle").innerHTML = title; $("#dlgBody").innerHTML = html; hydrateIcons($("#dlg"));
  const d = $("#dlg"); if (!d.open) d.showModal(); if (onReady) onReady($("#dlgBody"));
  return dlgTicket;
}
/* A button that says what is happening ("Joining…") until the function this returns puts it back; the buttons next to it rest
   meanwhile. */
function working(btn, text){
  const was = btn.innerHTML, near = $$("button", btn.parentNode).filter(b => !b.disabled);
  near.forEach(b => { b.disabled = true; }); btn.textContent = text;
  return () => { near.forEach(b => { b.disabled = false; }); btn.innerHTML = was; };
}
/* What went wrong, written in the box it belongs to; as a toast when the student has closed that box meanwhile. */
function boxError(ticket, text){
  const er = dialogIs(ticket) && $("#dlgBody .error");
  if (er){ er.textContent = text; er.hidden = false; } else toast(text);
}
function closeDialog(){ const d = $("#dlg"); if (d.open) d.close(); }
function dialogIs(t){ return t === dlgTicket && $("#dlg").open; }
/* Anything already on screen: the box, the sign-in box, Saathi Wrapped or ARIS's "Pool full!" (v34). On the install page (327) nothing else opens by
   itself, either. */
function dialogBusy(){ const si = $("#dlgSignin"), ap = $("#arisPop"); return state.view === "install" || $("#dlg").open || !!(si && si.open) || !!$("#wrapView") || !!(ap && !ap.hidden); }
$$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target.closest("[data-close]") || e.target===d) d.close(); }));
$$("dialog").forEach(d => d.addEventListener("close", () => { placeToasts(); flushAris(); }));  // a waiting "Pool full!" can show now (v34)

function joinPool(p){
  if (isMember(p)) { state.boardPool = p.id; go("board"); return; }
  if (p.women && !canWomen()){ openWomenCheck(); return; }
  if (free(p)===0){ openPool(p.id, JUST_FULL); return; }
  const ticket = openDialog("Join this pool", joinFacts(p)+
    shareSwitch("joinShare")+'<p class="hint">You get the pool’s chat and a fare plan. The host books the cab, unless you all agree otherwise.</p><p class="error" role="alert" hidden></p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" id="confirmJoin">'+ic("users",16)+'Join pool</button></div>',
    body => $("#confirmJoin", body).addEventListener("click", e => doJoin(p, ticket, e.currentTarget)));
}
const JUST_FULL = "This pool just filled up";
/* Everything the host wrote (v57): students found out about luggage, stops and rules only after joining. And two things worth knowing
   first: it leaves in a few minutes, or you're already in a pool at about that time. */
function joinFacts(p){
  const near = leavesIn(p), mins = (p.time - Date.now())/MIN, on = (p.arrival || "").replace(/^(Travelling|Arriving) on /, "");
  const same = myPools().filter(q => !isDeparted(q) && Math.abs(q.time - p.time) < 3*3600000).sort((a, b) => Math.abs(a.time - p.time) - Math.abs(b.time - p.time))[0];
  const row = (name, value) => '<dt>'+name+'</dt><dd>'+value+'</dd>', warn = (icon, text) => '<p class="join-warn">'+ic(icon,18)+'<span>'+text+'</span></p>';
  return '<div class="summary"><p class="big">'+esc(routeText(p))+'</p><p>'+fmtDay(p.time)+', '+fmt12(p.time)+(near && mins >= 30 ? ", "+near : "")+'</p></div>'+
    (mins < 30 ? warn("clock", 'It leaves '+near+'. Can you be at '+esc(p.from.name)+' by then?') : '')+
    (same ? warn("alert", 'You’re already in a pool to '+esc(same.to.name)+', '+dayWords(same.time)+' at '+fmt12(same.time)+'. If you switch, leave that one, so that its seat opens up.') : '')+
    '<dl class="join-facts">'+row("Host", esc(nm(p.host).replace(/\.$/, ""))+thanksLine(p.host))+
      row("Cab", CABS[p.cab].name+", "+free(p)+" of "+cap(p)+" seats free")+row("Luggage", BAGS[p.bags])+
      (p.stops.length ? row("Stops", esc(p.stops.join(", "))) : '')+(on ? row("Trip", esc(on)) : '')+
      row("Fare", p.fare ? '≈ '+rupees(Math.round(p.fare / cap(p)))+' each if full ('+rupees(p.fare)+' in total)' : 'You agree on it in the chat')+
      (p.note ? row("Note", '“'+esc(p.note)+'”') : '')+'</dl>';
}
function doJoin(p, ticket, btn){
  if (isDeparted(p)){ closeDialog(); toast(p.cancelled ? "This pool was cancelled." : "This pool has already left."); renderView(); return; }
  const share = shareChosen("joinShare");
  if (LIVE.on){ liveJoin(p, ticket, btn, share); return; }
  closeDialog();
  p.members.push("me"); p.shareMe = share; p.okAt.me = p.time;
  p.messages.push({type:"sys", text:me.name+" joined the pool.", at:new Date()});
  const full = free(p)===0;
  if (full){ p.messages.push({type:"sys", text:"Pool is full. Time to book the cab together!", at:new Date(), big:true}); p.messages.push({type:"sys", text:"Together you avoid about "+kg(co2Now(p))+" of CO₂ compared with everyone riding alone.", at:new Date()}); notify("Your pool to "+ends(p)[1].name+" is full. Book the cab together.", "board", p.id); }
  state.boardPool = p.id; state.boardTab = "chat"; offerReturn(p);
  go("board");
  if (full) setTimeout(() => celebrateFull(p), 250);
  toast(full ? "You’re in, and the pool is full!" : "You joined the pool. Say hi to your co-riders.");
  const host = p.host;
  if (host !== "me"){ replyLater(p, host, rideDay(p) ? "Welcome! We’re waiting at the main gate." : "Welcome! Let’s meet at the pickup point 10 minutes before we leave.", 1600); simulateMove(p); }
}
function leavePool(p){
  const hosting = p.host==="me", others = p.members.length > 1, told = hosting ? cancelReason(p) : "";   // told: said already, and then the cancelling didn't go through (sayWhy, 460)
  const ticket = openDialog(hosting?"Cancel this pool?":"Leave this pool?",
    '<p>'+(!hosting ? "Your seat opens up for someone else, and you’ll leave the group chat." : others ? "Your co-riders are told at once, and see which other pools go their way." : "Nobody has joined yet, so nobody is left waiting.")+'</p>'+
    (hosting && others ? '<div class="field"><label class="flabel" for="leaveWhy">'+(told ? "Why (your riders can already read this)" : "Tell them why (optional)")+'</label><input class="inp" id="leaveWhy" maxlength="140" autocomplete="off" value="'+esc(told)+'" placeholder="e.g. my train was cancelled"></div>' : '')+
    (canMove(p) && p.moves.length < timing("maxTimeChanges") ? '<p class="hint" style="margin:0">Only the time doesn’t work any more? <button class="link-btn" type="button" data-act="move" data-id="'+p.id+'">Change the time</button></p>' : '')+
    // once out of the pool, its chat and Safety centre are gone too (v55)
    (others ? '<p class="hint" style="margin:0">Trouble with someone? <button class="link-btn" type="button" id="leaveReport">Report or block them first</button></p>' : '')+'<p class="error" role="alert" hidden></p><div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Keep it</button><button class="btn btn-danger" type="button" id="confirmLeave">'+(hosting?"Cancel pool":"Leave pool")+'</button></div>',
    body => { const rp = $("#leaveReport", body); if (rp) rp.addEventListener("click", () => openSafety(p));
    $("#confirmLeave", body).addEventListener("click", e => {
      const why = $("#leaveWhy", body) ? $("#leaveWhy", body).value.trim() : "";
      if (LIVE.on){ liveLeave(p, hosting, ticket, e.currentTarget, why); return; }
      closeDialog();
      if (hosting){ if (why) p.messages.push({type:"msg", from:"me", text:CANCEL_WORDS+why, at:new Date()}); p.cancelled = true; toast("Pool cancelled."); }
      else { p.members = p.members.filter(m=>m!=="me"); p.messages.push({type:"sys", text:me.name+" left the pool. A seat is open again.", at:new Date()}); toast("You left the pool."); }
      noticesOver(p); if (state.boardPool===p.id) state.boardPool = null;
      renderTop(); renderView();
    }); });
}
const WA_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/></svg>';
/* The link always points at the live site, even from a preview copy. */
function poolLink(p){
  const live = /^https?:$/.test(location.protocol) && !/(^|\.)(claude\.ai|claudeusercontent\.com|anthropic\.com)$/.test(location.hostname);
  return (live ? location.origin.replace("//www.", "//") + location.pathname : "https://travelsaathi.site/app.html") + "#pool=" + encodeURIComponent(p.id);
}
function shareText(p){
  const f = free(p), day = fullDay(p.time);
  return "🚕 Cab pool on Travel Saathi\n" + routeText(p) + "\n" + day + ", " + fmt12(p.time) + (p.women ? " · Women only" : "") + "\n" +
    f + (f===1 ? " seat" : " seats") + " left" + (p.fare ? ", est. total " + rupees(p.fare) + " split between us" : "") + ".\nJoin here: ";
}
const IG_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/></svg>';

