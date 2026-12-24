/* ---------- Simulated co-riders ---------- */
/* What the server would tell a student: in the bell, and in one line under the top bar unless the page shows it already (tellNews, 050). */
function demoNews(p, kind, text){
  const n = {kind:kind, pool:p.id, text:text, at:new Date(), read:false, view:"board"};
  state.notifs.unshift(n); redraw(); LIVE.news = [n]; tellNews();
}
function replyLater(p, from, text, delay){
  setTimeout(() => {
    if (!isMember(p) || p.cancelled) return;
    state.typing = {pool:p.id, from:from}; if (chatOnScreen(p)) renderChat();
    setTimeout(() => {
      state.typing = null;
      p.messages.push({type:"msg", from:from, text:text, at:new Date()});
      if (!chatOnScreen(p)){ p.unread++; notify(nm(from)+": "+text, "board", p.id); }
      redraw();
    }, 1400);
  }, delay);
}
function autoReply(p, text){
  const others = p.members.filter(m => m!=="me"); if (!others.length) return;
  const from = others[Math.floor(Math.random()*others.length)];
  const t = text.toLowerCase(); let reply;
  if (/late|delay|minute/.test(t)) reply = "No worries, we’ll wait a few minutes.";
  else if (/book|booked|uber|ola|cab/.test(t)) reply = "Great, share the cab number here when you have it.";
  else if (/gate|pickup|here|reached|at the/.test(t)) reply = "Coming, 2 minutes away.";
  else if (/split|fare|pay|upi|₹/.test(t)) reply = "Works for me. I’ll UPI after the ride.";
  else if (/thank/.test(t)) reply = "Thanks, safe travels!";
  else reply = ["Sounds good!","Okay 👍","Perfect, see you there.","Noted."][Math.floor(Math.random()*4)];
  replyLater(p, from, reply, 900);
}
/* The riders of a pool that the student moved say yes, one after another; and the host of the first pool they join moves it a little
   later, so that both sides can be tried (237). */
function simulateYes(p){
  const to = p.time;
  noAnswerYet(p).forEach((m, i, all) => setTimeout(() => {
    if (p.cancelled || !sameTime(p.time, to) || p.members.indexOf(m) < 0) return;
    p.okAt[m] = to;
    if (i < all.length - 1) redraw(); else demoNews(p, "agreed", (all.length > 1 ? "Everyone" : nm(m))+" in your pool "+routeText(p)+" is fine with the new time.");
  }, 3000 + i*2500));
}
let demoMoved = false;
function simulateMove(p, ms){
  if (demoMoved) return;
  demoMoved = true;
  setTimeout(() => {
    if (!isMember(p) || p.cancelled || isDeparted(p)) return;
    const was = p.time; moveHere(p, new Date(+was + 45*MIN));
    demoNews(p, "moved", nm(p.host)+" moved the pool "+routeText(p)+" to "+fmt12(p.time)+" ("+fullDay(p.time)+"). It was "+fmt12(was)+". Does that still work for you?");
  }, ms || 14000);
}
function simulateJoin(p){
  setTimeout(() => {
    if (p.cancelled || free(p)===0 || isDeparted(p)) return;
    const pool = Object.keys(users).filter(id => id!=="u0" && p.members.indexOf(id)<0 && state.blocked.indexOf(id)<0 && (!p.women || users[id].gender==="woman"));
    if (!pool.length) return;
    const who = pool[Math.floor(Math.random()*pool.length)];
    p.members.push(who);
    p.messages.push({type:"sys", text:nm(who)+" joined the pool.", at:new Date()});
    const full = free(p)===0;
    if (full){ p.messages.push({type:"sys", text:"Pool is full. Time to book the cab together!", at:new Date(), big:true}); p.messages.push({type:"sys", text:"Together you avoid about "+kg(co2Now(p))+" of CO₂ compared with everyone riding alone.", at:new Date()}); }
    if (!chatOnScreen(p)) p.unread++;
    demoNews(p, "joined", nm(who)+" joined your pool to "+ends(p)[1].name+".");
    if (full) setTimeout(() => celebrateFull(p), 300);
    replyLater(p, who, "Hi! Joined. Which gate are we meeting at?", 1500);
  }, 7000);
}

