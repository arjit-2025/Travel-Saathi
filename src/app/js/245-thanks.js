/* ---------- Thanks after a ride (v52), with a heart (v66) ----------
   Once a ride is over (isOver, 030), everyone who rode in it can thank each co-rider, the host too, until boardDays (7) days after
   it left: with the heart beside their name, on that ride in My rides and above the messages of its chat. Once per person per ride,
   positive only (problems go to Report). The person thanked gets a notice; only they see who thanked them, other signed-in students
   see just the number (join box).
   One tap fills the heart. It goes out HEARTS.wait later, and until then a second tap takes it back: the database can't, and the
   co-rider's phone rings at once. Nobody should have thanked somebody by accident whom they'd rather report. In words it's always
   "thanks", never "your heart": that would say something else.
   The demo shows it with made-up students. */
const HEARTS = {wait:4000};
const DEMO_THANKS = {u1:12, u2:9, u3:4, u4:2, u5:7, u6:1, u7:5, u8:6, u9:3, u11:8, u12:2, u13:3, u14:1};

/* state.thanks: count = how often I was thanked, counts = the same of the hosts on the board, sent = whom I've thanked
   ("pool:student") as the database says, mine = the hearts of this visit: {pool, to, at, timer}, the timer only while one waits.
   On sign-out the next student on this phone starts with none of it, and a heart that still waits doesn't go. */
function thanksReset(){ state.thanks = {count:0, sent:{}, mine:{}, counts:{}, demoBack:false}; }
function thanksCount(id){ return LIVE.on ? (state.thanks.counts[id] || 0) : (DEMO_THANKS[id] || 0); }
function thanksSent(p, id){ const key = p.id + ":" + id; return !!(state.thanks.sent[key] || state.thanks.mine[key]); }
/* Who you can thank on a ride: everyone else who rode, except students you've blocked (the database also refuses thanks
   between a student and someone who blocked them) and accounts that were deleted. */
function thanksPeople(p){ return p.members.filter(m => m !== "me" && !isGone(m) && state.blocked.indexOf(m) < 0); }
function canThank(p){
  return !!me && isMember(p) && !p.cancelled && isOver(p) &&
    Date.now() - p.time.getTime() < timing("boardDays")*86400000 && thanksPeople(p).length > 0;
}
/* On a finished ride in My rides. */
function thanksStrip(p){
  return canThank(p) ? '<div class="thx"><b>Good ride?</b><small><span>A heart says thanks.</span> <span>Only they see it’s from you.</span></small>'+hearts(p)+'</div>' : "";
}
/* In the pool chat everything above the messages costs room for them: one line. Once everyone has a heart it's gone, but only the
   next time this page is opened (state.since, 070), so that nothing moves under the finger. */
function thanksBar(p){
  const now = m => { const h = state.thanks.mine[p.id + ":" + m]; return !!h && h.at > state.since; };
  return canThank(p) && thanksPeople(p).some(m => !thanksSent(p, m) || now(m)) ? '<div class="thx bar"><b>Good ride?</b>'+hearts(p)+'</div>' : "";
}
function hearts(p){
  return '<div class="hearts" role="group" aria-label="A heart says thanks">'+thanksPeople(p).map(m => { const on = thanksSent(p, m);
    return '<button class="heart" type="button" data-thank="'+esc(m)+'" data-pool="'+esc(p.id)+'" aria-pressed="'+on+'" aria-label="Thank '+esc(nm(m))+'"'+(offline() && !on ? ' aria-disabled="true"' : "")+'>'+
      avatar(m,"sm")+'<span>'+esc(firstName(m))+'</span>'+ic("heart",20)+'</button>'; }).join("")+'</div>';
}
/* Profile: how many thanks. */
function thanksCardHTML(){
  const T = state.thanks; if (T.lost && !T.count) return '<div class="panel"><p class="hint" style="margin:0">Your thanks didn’t load. They show here once the connection is better.</p></div>';
  return '<div class="panel thx-me"><span>'+ic("heart",20)+'</span><div><div class="thx-big">'+T.count+'</div><small>'+
    (T.count ? "Thanks from co-riders" : "No thanks yet. After a ride, your co-riders can thank you here.")+'</small></div></div>';
}
/* The join box: a small line other signed-in students see before joining this host's pool. */
function thanksLine(id){
  const n = me ? thanksCount(id) : 0;
  return n ? '<p class="thx-host">'+ic("heart",14)+'Thanked '+n+(n === 1 ? " time" : " times")+' by co-riders</p>' : "";
}

/* A tapped heart changes where it stands, and so does one that couldn't go: paint() (035) knows what it drew last, not this. */
function showHearts(){
  $$(".heart").forEach(b => { const p = findPool(b.dataset.pool); if (p) b.setAttribute("aria-pressed", String(thanksSent(p, b.dataset.thank))); });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-thank]"), p = b && findPool(b.dataset.pool), id = b && b.dataset.thank;
  if (!p || !canThank(p) || thanksPeople(p).indexOf(id) < 0) return;
  const key = p.id + ":" + id, mine = state.thanks.mine, h = mine[key];
  if (h && h.timer){
    if (Date.now() - h.at < 600) return;   // the second half of a double tap
    clearTimeout(h.timer); delete mine[key]; showHearts(); return;
  }
  if (thanksSent(p, id)){ toast(firstName(id)+" already has your thanks."); return; }
  if (offline()){ toast("No connection. You can say thanks once you’re back online."); return; }
  mine[key] = {pool:p.id, to:id, at:Date.now(), timer:setTimeout(sendHeart, HEARTS.wait, key)};
  showHearts();
  const heart = $(".ic", b); if (!reduce && heart.animate) heart.animate([{transform:"none"}, {transform:"scale(1.4)"}, {transform:"none"}], {duration:320, easing:"ease-out"});
});
async function sendHeart(key, last){
  const T = state.thanks, h = T.mine[key]; if (!h || !h.timer) return;   // taken back, or on its way already
  clearTimeout(h.timer); h.timer = 0;
  const p = findPool(h.pool); if (!p || thanksPeople(p).indexOf(h.to) < 0){ delete T.mine[key]; return; }   // blocked in these few seconds
  const no = LIVE.on ? await liveThank(p, h.to, last) : demoThank(p, h.to);
  if (!no || state.thanks !== T) return;   // it arrived, or this student has signed out meanwhile
  delete T.mine[key]; showHearts(); toast(firstName(h.to)+" didn’t get your thanks. "+no);
}
/* The page goes out of sight, maybe for good: what still waits goes out now. */
function lastHearts(){ Object.keys(state.thanks.mine).forEach(key => sendHeart(key, true)); }
document.addEventListener("visibilitychange", () => { if (document.hidden) lastHearts(); });
window.addEventListener("pagehide", lastHearts);   // older Safari says only this when a page is left
/* The demo: after the first heart you give, a co-rider thanks you, too. "" = it arrived, as in liveThank (475). */
function demoThank(p, id){
  if (state.thanks.demoBack) return "";
  state.thanks.demoBack = true;
  const back = thanksPeople(p).find(m => m !== id) || id;
  setTimeout(() => {
    if (!me || LIVE.on) return;
    state.thanks.count++;
    state.notifs.unshift({text:nm(back)+" thanked you for the ride to "+ends(p)[1].name+".", at:new Date(), read:false, view:"profile", pool:null, kind:"thanks"});
    renderTop(); if (state.view === "profile") renderView();
  }, 2500);
  return "";
}
