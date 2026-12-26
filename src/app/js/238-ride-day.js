/* ---------- Ride day (v59) ----------
   From an hour before a ride, Home's ticket (095) and the chat show who's at the pickup, who's late and whether the cab is there. All of
   it is read from the chat: the quick messages, or the same words typed by hand. It's what people said, never where they are: no
   location is asked for, and about somebody who hasn't said anything the app says just that ("No word yet"). "I'm here" on the ticket
   sends the ordinary quick message, so it rings on the co-riders' phones like any other and can't arrive twice. */
const RIDE_DAY = 60*MIN;
const SAYS = {here:"I’m at the pickup point 📍", cab:"Cab’s here 🚕", late:n => "Running "+n+" min late ⏳"};
/* What a message says about whoever wrote it. The whole message has to say it, and as a fact: "I'm at the pickup point in 5 min" and
   "Cab's here?" don't count. */
function saysWhere(text){
  if ((saysPaid(text) || {}).is === "paid") return {is:"done"};   // the cab is paid for (242): they were on their way
  const t = /\?/.test(text) ? "" : String(text).toLowerCase().replace(/[’'`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  if (/^(?:im |i am )?(?:here|at (?:the )?pick ?up(?: point)?)$/.test(t)) return {is:"here"};
  if (/^(?:the |our )?cab(?:s| is| has)? (?:here|arrived)$/.test(t)) return {is:"cab"};
  const late = /^(?:sorry )?(?:im |i am |ill be |i will be )?(?=running|\d)(?:running )?(?:(\d{1,3}) ?(?:mins?|minutes?) )?late$/.exec(t);
  return late ? {is:"late", min:+late[1] || 0} : t === "reached thanks all" ? {is:"done"} : null;
}
/* My messages that are still on their way to this pool. They count from the tap on; what the server refused doesn't, and what has arrived is
   in the chat already (stillOut). */
function outNow(p){ return stillOut(p).filter(o => o.state !== "failed" || goesLater(o)).map(o => ({type:"msg", from:"me", at:o.at, text:o.text, wait:o.state === "sent" ? "" : o.state === "failed" ? "later" : "now"})); }
/* The ride day of a pool, or null when it isn't one: from an hour before the planned time until an hour after it, and only until everyone
   is there or the cab is (plus 20 minutes), or somebody writes "Reached" or that they paid for the cab. A new time that I haven't answered comes first (237).
   crew: everybody in the pool, me last: {id, is: "here", "late" or "", words}. here: how many. cab: who said that it's there. */
function rideDay(p){
  const now = Date.now(), start = +p.time, others = p.members.filter(m => m !== "me" && !isGone(m));
  if (!me || p.cancelled || !isMember(p) || !others.length || now < start - RIDE_DAY || now >= start + RIDE_DAY || askedMe(p)) return null;
  const said = {}; let cab = null, done = false, last = start;
  // from two hours before: somebody can be early. Whoever was there before the time moved by more than half an hour may have gone again
  const move = p.moves[p.moves.length - 1], since = Math.max(start - 2*RIDE_DAY, move && Math.abs(start - move.was) > 30*MIN ? +move.at : 0);
  p.messages.concat(outNow(p)).forEach(m => {
    const s = m.type === "msg" && m.at > since && p.members.indexOf(m.from) >= 0 && saysWhere(m.text); if (!s) return;
    if (s.is === "done"){ done = done || m.at > start; return; }
    if (s.is === "cab" && !cab) cab = m;
    said[m.from] = {is:s.is === "late" ? "late" : "here", min:s.min, wait:m.wait}; last = Math.max(last, m.at);
  });
  const crew = others.concat("me").map(id => { const s = said[id] || {is:""}; return {id:id, is:s.is, wait:s.wait || "", words:crewWords(id, s, start)}; });
  const here = crew.filter(c => c.is === "here").length, set = cab ? +cab.at : here === crew.length ? last : 0;
  return done || set && now - set > 20*MIN ? null : {crew:crew, me:crew[crew.length - 1], here:here, cab:cab && cab.from};
}
/* "5 min late" is true until five minutes after that; from then on nobody knows how late. */
function crewWords(id, s, start){
  if (s.wait) return s.wait === "now" ? "Sending…" : "Not sent yet";
  return s.is === "here" ? "At the pickup" : s.is === "late" ? (s.min && Date.now() < start + (s.min + 5)*MIN ? s.min+" min late" : "Running late") : id === "me" ? "Not there yet" : "No word yet";
}
function crewTitle(d){
  const n = d.crew.length;
  return d.here === n ? (n === 2 ? "You’re both" : "All "+n+" are")+" at the pickup" : d.here ? d.here+" of "+n+(d.here === 1 ? " is" : " are")+" at the pickup" : "Who’s at the pickup?";
}
function crewFace(c, i, all){ return '<span class="cn-face '+(c.is || "none")+'" style="--z:'+(all.length - i)+'">'+avatar(c.id)+'<i></i></span>'; }
function crewHTML(d){
  return '<ul class="crew-now" data-n="'+d.crew.length+'">'+d.crew.map((c, i, all) => '<li>'+crewFace(c, i, all)+'<b>'+(c.id === "me" ? "You" : esc(firstName(c.id)))+'</b><small>'+c.words+'</small></li>').join("")+'</ul>';
}
/* The same on top of the chat. In a low window, which is most phones with the browser's bars, it's one line with small faces, so that the
   messages keep their place; a tap opens and closes it, and it stays that way. Without a connection it isn't there in a low window:
   it would only repeat old messages. */
let crewOpen = null;
function crewBar(p){
  const d = rideDay(p); if (!d || offline() && lowWindow()) return "";
  const near = leavesIn(p), open = crewOpen == null ? window.matchMedia("(min-height:780px)").matches : crewOpen;
  return '<details class="crew-bar"'+(open ? " open" : "")+'><summary><span class="cb-faces" data-n="'+d.crew.length+'" aria-hidden="true">'+d.crew.map(crewFace).join("")+'</span><span class="cb-words"><b>'+crewTitle(d)+'</b>'+
    '<small'+(d.cab ? ' class="cab"' : '')+'>'+(d.cab ? "Cab’s here" : near ? "Leaves "+near : "Planned for "+fmt12(p.time))+'</small></span></summary>'+crewHTML(d)+'</details>';
}
/* A click, not the "toggle" event: that one also comes when the page itself draws an open one. */
$("#boardBody").addEventListener("click", e => { const bar = e.target.closest(".crew-bar summary"); if (bar) crewOpen = !bar.parentNode.open; });

/* ---------- what I say from the ticket ---------- */
/* The third word is what the student reads once the co-riders have it. "Cab's here" comes up where "I'm here" was: the second half of a
   double tap doesn't count. */
let hereAt = 0;
function imHere(p){ hereAt = Date.now(); sendMsg(p, SAYS.here, "Your co-riders know that you’re here."); }
function cabHere(p){ if (Date.now() - hereAt > 1200) sendMsg(p, SAYS.cab, "Your co-riders know that the cab is here."); }
/* How late, before it's said: "5 min" would be the app's word, not theirs. */
function openLate(p){
  openDialog(ic("clock",22)+" How late will you be?", '<p class="hint" style="margin:0 0 12px">Your co-riders read it in the chat.</p><div class="late-picks">'+
      [5, 10, 15, 20].map(n => '<button class="btn btn-ghost" type="button" data-late="'+n+'">'+n+' min</button>').join("")+'</div>'+
      '<p class="hint late-more">Longer, or not coming? <button class="link-btn" type="button" id="lateChat">Write it in the chat</button></p>',
    b => {
      $(".late-picks", b).addEventListener("click", e => { const n = e.target.closest("[data-late]"); if (n){ closeDialog(); sendMsg(p, SAYS.late(n.dataset.late), "Your co-riders know: "+n.dataset.late+" min late."); } });
      $("#lateChat", b).addEventListener("click", () => { closeDialog(); state.boardPool = p.id; state.boardTab = "chat"; go("board"); setTimeout(() => { const i = $("#chatInput"); if (i) i.focus(); }, 120); });
    });
}
