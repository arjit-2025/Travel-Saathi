/* ---------- Students waiting for a trip (v61) ----------
   On Start, under the day and the time: how many students set an alert for such a trip ("Get notified") and have no ride that way yet.
   The database says how many, never who (students_waiting, update 21), and only to signed-in students. When nobody is waiting or no
   answer comes, nothing shows. */
const WAIT = {trip:"", shown:"", n:0, women:false, at:0, later:null};   // trip: the one asked about last; shown: the one the number is for
/* The demo's made-up students: from, to, how many wait, how many of them are women. */
const WAIT_DEMO = [["bidholi","isbt",6,2], ["bidholi","rail",4,1], ["bidholi","airport",1,0], ["rail","bidholi",3,1], ["airport","bidholi",2,1]];

/* After every change in the form, and with every refresh of the board: asks when it's another trip, or when the number is as old as the
   board. An alert knows only morning, afternoon, evening and night, so 6:10 instead of 6:20 is no other trip. */
function checkWaiting(d = readStart()){
  const trip = me && hasFeature("waiting") && d.from && d.to && d.time > Date.now() ? [d.from.lat, d.from.lng, d.to.lat, d.to.lng, isoDate(d.time), Math.floor(d.time.getHours()/6), d.women].join() : "";
  if (trip === WAIT.trip && (!trip || offline() || Date.now() - WAIT.at < 40000)) return;
  clearTimeout(WAIT.later);
  if (!trip || offline()){ Object.assign(WAIT, {trip:"", shown:"", n:0}); paintWaiting(); return; }
  WAIT.trip = trip; WAIT.at = Date.now(); paintWaiting();
  // without an answer (n is null) the number of the trip before goes, and this trip's own stays
  const show = n => { if (WAIT.trip === trip && (n != null || WAIT.shown !== trip)){ Object.assign(WAIT, {shown:trip, n:n || 0, women:d.women}); paintWaiting(); } };
  WAIT.later = setTimeout(() => {
    WAIT.later = setTimeout(show, 3000);   // a slow line: the same as no answer, until it comes
    studentsWaiting(d).then(show);
  }, 300);
}
/* A number, or null when there was no answer. */
async function studentsWaiting(d){
  if (LIVE.on) return liveWaiting(d);
  const w = WAIT_DEMO.find(x => near(d.from, PLACES[x[0]]) && near(d.to, PLACES[x[1]]));
  return w ? w[d.women ? 3 : 2] : 0;
}
/* While the new number is on its way, the old one stays, paler. */
function paintWaiting(){
  const el = $("#sWait"), n = WAIT.n, who = WAIT.women ? (n === 1 ? "1 woman is" : n+" women are") : n === 1 ? "1 student is" : n+" students are";
  el.classList.toggle("old", WAIT.shown !== WAIT.trip);
  holdStill(el, () => paint(el, !n ? "" : '<div class="wait-note"><span>'+ic("bell",20)+'</span><p><b>'+who+' waiting for this trip</b>They get a notice the moment you publish.</p></div>'));
}
/* The note comes and goes in the middle of the form. Whoever writes further down, or has scrolled past its place, sees nothing move. */
function holdStill(el, change){
  const at = document.activeElement, next = el.nextElementSibling, top = e => e.getBoundingClientRect().top;
  const writes = $("#startForm").contains(at) && el.compareDocumentPosition(at) & Node.DOCUMENT_POSITION_FOLLOWING && top(at) > 0 && top(at) < window.innerHeight;
  const keep = writes ? at : top(next) < 80 ? next : null, y = keep && top(keep);
  change();
  if (keep) window.scrollBy({top:top(keep) - y, behavior:"instant"});
}
