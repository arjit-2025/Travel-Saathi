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
function closeDialog(){ const d = $("#dlg"); if (d.open) d.close(); }
function dialogIs(t){ return t === dlgTicket && $("#dlg").open; }
/* For flows that wait before opening: nothing newer was opened, and if a box was open when they
   started (they are refreshing their own), the student hasn't closed it meanwhile. */
function dialogStillMine(before, wasOpen){ return dlgTicket === before && (!wasOpen || $("#dlg").open); }
/* Anything already on screen: the box, the sign-in box, Saathi Wrapped or ARIS's "Pool full!" (v34). */
function dialogBusy(){ const si = $("#dlgSignin"), ap = $("#arisPop"); return $("#dlg").open || !!(si && si.open) || !!$("#wrapView") || !!(ap && !ap.hidden); }
$$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target.closest("[data-close]") || e.target===d) d.close(); }));
$$("dialog").forEach(d => d.addEventListener("close", () => flushAris()));  // a waiting "Pool full!" can show now (v34)

function joinPool(p){
  if (isMember(p)) { state.boardPool = p.id; go("board"); return; }
  if (p.women && !canWomen()){ openWomenCheck(); return; }
  if (free(p)===0){ toast("This pool just filled up."); return; }
  openDialog("Join this pool",
    '<div class="summary"><p class="big">'+esc(routeText(p))+'</p><p>'+fmtDay(p.time)+', '+fmt12(p.time)+'. Hosted by '+esc(nm(p.host).replace(/\.$/, ""))+'.</p>'+thanksLine(p.host)+'<p>'+CABS[p.cab].name+', '+free(p)+' of '+cap(p)+' seats free'+(p.fare?', est. total '+rupees(p.fare):'')+'.</p></div>'+
    '<p class="hint">You’ll get the pool chat: group messages, contacts (only if both opt in) and a fare plan your group agrees on.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" id="confirmJoin">'+ic("users",16)+'Join pool</button></div>',
    body => $("#confirmJoin", body).addEventListener("click", () => { closeDialog(); doJoin(p); }));
}
function doJoin(p){
  if (poolStatus(p) === "departed" || poolStatus(p) === "cancelled"){ toast("This pool has already left."); renderView(); return; }
  if (LIVE.on){ liveJoin(p); return; }
  p.members.push("me"); p.shareMe = !!me.shareDefault;
  p.messages.push({type:"sys", text:me.name+" joined the pool.", at:new Date()});
  const full = free(p)===0;
  if (full){ p.messages.push({type:"sys", text:"Pool is full. Time to book the cab together!", at:new Date(), big:true}); p.messages.push({type:"sys", text:"Together you avoid about "+kg(co2Now(p))+" of CO₂ compared with everyone riding alone.", at:new Date()}); notify("Your pool to "+ends(p)[1].name+" is full. Book the cab together.", "board", p.id); }
  state.boardPool = p.id;
  go("board");
  if (full) setTimeout(() => celebrateFull(p), 250);
  toast(full ? "You’re in, and the pool is full!" : "You joined the pool. Say hi to your co-riders.");
  offerReturn(p);
  const host = p.host;
  if (host !== "me") replyLater(p, host, "Welcome! Let’s meet at the pickup point 10 minutes before we leave.", 1600);
}
function leavePool(p){
  const hosting = p.host==="me";
  openDialog(hosting?"Cancel this pool?":"Leave this pool?",
    '<p>'+(hosting?"Your co-riders will be told the pool is cancelled.":"Your seat opens up for someone else, and you’ll leave the group chat.")+'</p>'+
    // once out of the pool, its chat and Safety centre are gone too (v55)
    (p.members.length > 1 ? '<p class="hint" style="margin:0">Trouble with someone? <button class="link-btn" type="button" id="leaveReport">Report or block them first</button></p>' : '')+'<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Keep it</button><button class="btn btn-danger" type="button" id="confirmLeave">'+(hosting?"Cancel pool":"Leave pool")+'</button></div>',
    body => { const rp = $("#leaveReport", body); if (rp) rp.addEventListener("click", () => openSafety(p));
    $("#confirmLeave", body).addEventListener("click", () => {
      closeDialog();
      if (LIVE.on){ liveLeave(p, hosting); return; }
      if (hosting){ p.cancelled = true; toast("Pool cancelled."); }
      else { p.members = p.members.filter(m=>m!=="me"); p.messages.push({type:"sys", text:me.name+" left the pool. A seat is open again.", at:new Date()}); toast("You left the pool."); }
      if (state.boardPool===p.id) state.boardPool = null;
      renderTop(); renderView();
    }); });
}
const WA_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/></svg>';
/* The link always points at the live site, even from a preview copy. */
function poolLink(p){
  const live = /^https?:$/.test(location.protocol) && !/(^|\.)(claude\.ai|claudeusercontent\.com|anthropic\.com)$/.test(location.hostname);
  return (live ? location.origin + location.pathname : "https://travelsaathi.site/app.html") + "#pool=" + encodeURIComponent(p.id);
}
function shareText(p){
  const f = free(p), day = p.time.toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"});
  return "🚕 Cab pool on Travel Saathi\n" + routeText(p) + "\n" + day + ", " + fmt12(p.time) + (p.women ? " · Women only" : "") + "\n" +
    f + (f===1 ? " seat" : " seats") + " left" + (p.fare ? ", est. total " + rupees(p.fare) + " split between us" : "") + ".\nJoin here: ";
}
const IG_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/></svg>';

