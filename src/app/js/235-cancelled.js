/* ---------- A pool that was cancelled (v57) ----------
   Its riders still have to get there. So the pool stays on Home, in My rides and in Chats until two hours after it was to leave,
   marked as cancelled: why, if the host said so, what was written in its chat, pools that go the same way that day, and "Start it
   again". It goes as soon as the student is in another pool for that trip, or hides it. Whoever cancelled it doesn't see it. */
const CANCEL_WORDS = "I have to cancel: ";   // how the host's reason starts in the chat, where it's written just before cancelling
function hiddenPools(){ try { return JSON.parse(localStorage.getItem("ts-hidden")) || []; } catch(e){ return []; } }
function fellThrough(){
  const gone = me ? pools.filter(p => p.cancelled && p.host !== "me" && isMember(p) && Date.now() - p.time < RIDE_TIME) : [];
  if (!gone.length) return gone;
  const hidden = hiddenPools();
  return gone.filter(p => hidden.indexOf(p.id) < 0 && !myPools().some(q => Math.abs(q.time - p.time) < 12*3600000 && routeMatches(q, p.from, p.to))).sort((a, b) => a.time - b.time);
}
function hidePool(p){
  try { localStorage.setItem("ts-hidden", JSON.stringify(hiddenPools().concat(p.id).slice(-20))); } catch(e){}
  noticesOver(p); if (state.boardPool === p.id) state.boardPool = null;
  renderTop(); renderView();
}
/* The host's words, "" when there are none. */
function cancelReason(p){
  const said = p.messages.filter(m => m.type === "msg" && m.from === p.host && m.text.indexOf(CANCEL_WORDS) === 0).pop();
  return said ? said.text.slice(CANCEL_WORDS.length) : "";
}
/* Pools with a free seat that go the same way that day. */
function sameWay(p){ return openPools().filter(x => x !== p && !isMember(x) && free(x) > 0 && dayKey(x.time) === dayKey(p.time) && routeMatches(x, p.from, p.to)); }
/* What was cancelled and what to do now. inChat: above its messages, where the way and the time already stand. */
function cancelledCard(p, inChat){
  const why = cancelReason(p), like = sameWay(p).length, btn = (act, words, main) => '<button class="btn '+(main ? "btn-primary" : "btn-ghost")+'" type="button" data-act="'+act+'" data-id="'+p.id+'">'+words+'</button>';
  return '<article class="ride gone'+(inChat ? " in-chat" : "")+'">'+(inChat ? "" : '<div class="ride-top">'+whenHTML(p)+'<span class="status off">Cancelled</span></div>'+routeHTML(p))+
    '<p class="gone-why"><b>This pool was cancelled.</b>'+(why ? ' '+esc(firstName(p.host))+': “'+esc(why)+'”' : (isGone(p.host) ? ' Its host has deleted their account.' : '')+' You still need a ride?')+'</p>'+
    '<div class="ride-actions">'+(like ? btn("findLike", "See "+like+(like === 1 ? " pool" : " pools")+" that day", true)+btn("startLike", "Start it again") : btn("startLike", "Start it again", true)+btn("alertLike", "Get notified"))+
      (inChat ? "" : btn("board", "Read the chat"))+'<button class="link-btn gone-hide" type="button" data-act="hidePool" data-id="'+p.id+'">Hide this</button></div></article>';
}
