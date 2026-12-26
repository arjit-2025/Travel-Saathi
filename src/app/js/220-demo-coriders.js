/* ---------- Simulated co-riders ---------- */
/* What the server would tell a student: in the bell, and in one line under the top bar unless the page shows it already (tellNews, 050). */
function demoNews(p, kind, text){
  const n = {kind:kind, pool:p.id, text:text, at:new Date(), read:false, view:"board"};
  state.notifs.unshift(n); redraw(); LIVE.news = [n]; tellNews();
}
/* Something the others do in a while: never while the demo is without signal (demoSignal), but right after. */
function demoLater(fn, ms){ setTimeout(() => LIVE.noSignal ? demoLater(fn, 1000) : fn(), ms); }
function replyLater(p, from, text, delay, then){
  demoLater(() => {
    if (!isMember(p) || p.cancelled) return;
    state.typing = {pool:p.id, from:from}; if (chatOnScreen(p)) renderChat();
    demoLater(() => {
      state.typing = null;
      p.messages.push({type:"msg", from:from, text:text, at:new Date()});
      if (!chatOnScreen(p)){ p.unread++; notify(nm(from)+": "+text, "board", p.id); }
      redraw(); if (then) then();
    }, 1400);
  }, delay);
}
/* What I send is there at once; without signal it waits, as on the live site. */
function demoSends(p, text, say){
  if (LIVE.noSignal) CHAT.out.push({key:"out"+(++CHAT.no), pool:p.id, text:text, at:new Date(), after:0, state:"failed", lost:true});
  else p.messages.push({type:"msg", from:"me", text:text, at:new Date()});
  CHAT.toEnd = true; showOut();
  if (!LIVE.noSignal){ autoReply(p, text); if (say) toast(say); }
}
/* The demo without signal (087): with the link in the line at the top, or when the phone itself has none. */
function demoSignal(on){
  if (LIVE.on || !LIVE.noSignal === on) return;
  const waited = CHAT.out; LIVE.noSignal = !on; LIVE.boardAt = Date.now(); $("#demoSignal").textContent = on ? "See it without signal" : "Switch the signal back on";
  if (on){
    CHAT.out = []; waited.forEach(o => { const p = findPool(o.pool); if (p){ p.messages.push({type:"msg", from:"me", text:o.text, at:o.at}); autoReply(p, o.text); } });
    toast(waited.length ? "You’re back online, and your message to the pool has gone out." : "Back online.");
  }
  redraw();
}
$("#demoSignal").addEventListener("click", () => demoSignal(!!LIVE.noSignal));
window.addEventListener("offline", () => demoSignal(false)); window.addEventListener("online", () => demoSignal(true));
document.addEventListener("click", e => { const c = e.target.closest("[data-demo-call]"); if (c) toast("This is the demo. On travelsaathi.site this calls "+firstName(c.dataset.demoCall)+"."); });
/* On ride day (238), once I'm there: the others arrive one after another, and then the cab does. */
function simulateDay(p){
  const d = rideDay(p); if (!d || d.me.is !== "here" || d.cab) return;
  const next = d.crew.find(c => c.is !== "here");
  replyLater(p, next ? next.id : p.members.find(m => m !== "me"), next ? SAYS.here : SAYS.cab, 3000, () => simulateDay(p));
}
/* Once I've said that I paid for the cab (242), the others pay their share, one after another; and whoever I paid says thanks. */
let demoPays = 0;
function simulatePaid(p){
  const no = ++demoPays, next = () => demoLater(() => {
    const s = payState(p), r = no === demoPays && s.by === "me" && s.rows.find(x => x.owes); if (r) replyLater(p, r.id, PAY.share(r.left), 0, next);
  }, 3000);
  next();
}
function autoReply(p, text){
  const others = p.members.filter(m => m!=="me"), pay = saysPaid(text); if (!others.length) return;
  if (pay){ if (pay.is === "paid") simulatePaid(p); else if (pay.is === "share" && payState(p).by) replyLater(p, payState(p).by, "Got it, thanks! 🙌", 900); return; }
  if (rideDay(p) && /^(here|cab)$/.test((saysWhere(text) || {}).is)){ simulateDay(p); return; }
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
  noAnswerYet(p).forEach((m, i, all) => demoLater(() => {
    if (p.cancelled || !sameTime(p.time, to) || p.members.indexOf(m) < 0) return;
    p.okAt[m] = to;
    if (i < all.length - 1) redraw(); else demoNews(p, "agreed", (all.length > 1 ? "Everyone" : nm(m))+" in your pool "+routeText(p)+" is fine with the new time.");
  }, 3000 + i*2500));
}
let demoMoved = false;
function simulateMove(p, ms){
  if (demoMoved || rideDay(p)) return;   // on ride day there's enough going on
  demoMoved = true;
  demoLater(() => {
    if (!isMember(p) || p.cancelled || isDeparted(p)) return;
    const was = p.time; moveHere(p, new Date(+was + 45*MIN));
    demoNews(p, "moved", nm(p.host)+" moved the pool "+routeText(p)+" to "+fmt12(p.time)+" ("+fullDay(p.time)+"). It was "+fmt12(was)+". Does that still work for you?");
  }, ms || 14000);
}
function simulateJoin(p){
  demoLater(() => {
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

