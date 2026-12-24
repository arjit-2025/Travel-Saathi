/* ---------- Without a connection (v59) ----------
   There is a board on the page, but it can't be asked for again: the connection got lost, or the app was opened without one and shows
   what this phone has saved (425). Then the page says from when it is, "Join" rests, and Home's ticket has what a student needs on the
   road (095). */
function offline(){ return LIVE.noSignal || !LIVE.blank && (LIVE.mode === "stale" || LIVE.mode === "slow"); }
function device(){ return TOUCH.matches ? "phone" : "computer"; }
/* A small phone, or a larger one with the browser's bars: in the chat every line above the messages costs one of them. */
function lowWindow(){ return !window.matchMedia("(min-height:700px)").matches; }
/* When the board on the page was loaded: "at 3:58 pm", "yesterday at 3:58 pm", "on Sun, 20 Dec at 3:58 pm". */
function boardTime(){
  const at = new Date(LIVE.boardAt || Date.now()), day = dayWords(at);
  return (day === "today" ? "" : day === "yesterday" ? "yesterday " : "on "+day+" ")+"at "+fmt12(at);
}
/* The line above the pools on Home and Search. "" = they're from this moment. */
function boardAsOf(){
  const at = new Date(LIVE.boardAt || Date.now()), day = fmtDay(at);
  return offline() ? "As of "+(day === "Today" ? "" : dayWords(at)+", ")+fmt12(at)+". You can join once you’re back online." : "";
}
/* Near the top of the page the new band comes into sight; further down everything stays where it is. A page that is loaded again, as people
   do without signal, is put back where it was by the browser, and that's too low by just this band. */
function bandInSight(){
  const look = () => requestAnimationFrame(() => { if (scrollY && scrollY <= $("#notes").offsetHeight + 40) window.scrollTo({top:0, behavior:"instant"}); });
  look(); if (document.readyState !== "complete") window.addEventListener("load", look, {once:true});
}
/* Without signal ARIS isn't on every phone: a browser keeps a picture for a week after it was loaded (vercel.json). When one can't be
   loaded, the words get its room, and nobody sees a broken icon. Once the server answers again it's asked for anew. */
document.addEventListener("error", e => { if (e.target.matches('img[src^="aris-"]')) e.target.hidden = true; }, true);
function arisBack(){
  $$('img[src^="aris-"][hidden]').forEach(async i => { const src = i.getAttribute("src"); if (await loadImg(src)){ i.src = src; i.hidden = false; } });
}
/* The band under the top bar, for every state of the connection (setMode, 400). */
const MODE_NOTES = {slow:"Still connecting. Your internet seems slow.", down:"Can’t reach the Travel Saathi server right now. We’ll keep trying."};
function paintNet(){
  const off = offline(), note = $("#netNote"), words = MODE_NOTES[LIVE.mode === "stale" ? "down" : LIVE.mode] || "";
  const waits = LIVE.mode === "down" && keptOut(signInId()).some(o => Date.now() - o.at < 3600000);   // written before the page was closed (240)
  const fresh = note.hidden; note.classList.toggle("off", off); note.hidden = !off && !words; if (fresh && !note.hidden) bandInSight();
  paint($("p", note), off ? ic("ban",18)+'<span><b>'+(LIVE.mode === "slow" ? "Still connecting." : LIVE.sick ? "Our server has a problem." : "No connection.")+'</b> '+
      (state.view === "board" && lowWindow() ? "Saved " : me && ridesNearest().length ? "You see what your "+device()+" saved " : "You see how it was ")+boardTime()+'.</span>'
    : esc(words)+(waits ? " Your message to the pool is kept and goes out by itself." : ""));
}
