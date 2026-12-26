/* ---------- A page that gets stuck on its way (v64) ----------
   Runs in the page's head. When the connection goes silent in the middle of the page, what is here looks finished, with its grey boxes
   and "Loading the pools…", but the app's own script, the last three quarters, is missing: nothing would react, for good. So the page
   notices, asks for itself once more on a connection of its own, and puts in what is missing. If the first one goes on after all, that
   counts. Loading the page again wouldn't do: the browser often waits on the same dead connection, without an end (measured on 26 Dec
   2026). Only when nothing comes at all does a line say so.
   runs: the app's script is here (008-state). #whole, the last thing in shell.html, says that nothing is missing, also in a browser
   that is too old for that script. */
const PAGE = {runs:false};
(function(){
  const ASK = 4, SAY = 10, PATIENCE = 15;   // seconds without anything new: to ask for the page, to say so, to give up on an answer
  let seen = 0, quiet = 0, longest = 0, next = ASK, other = null, note = null, newer = false;
  const whole = () => PAGE.runs || !!document.getElementById("whole");
  const size = () => document.documentElement.textContent.length - (note ? note.textContent.length : 0);
  const watch = setInterval(() => {
    if (whole()) return done();
    const now = size();
    if (now !== seen){   // it goes on by itself. On a slow line it comes in steps: then only a pause that is clearly longer than those before counts
      longest = Math.max(longest, quiet); next = Math.min(SAY, Math.max(ASK, 2*longest)); seen = now; quiet = 0; giveUp();
    } else if (++quiet >= next && !newer) askAgain();
    say(quiet >= SAY);
  }, 1000);
  function giveUp(){ if (other) other.abort(); other = null; }
  function done(){ clearInterval(watch); giveUp(); unsay(); }
  /* Without the sign-in's cookies (the site has none), because browsers keep a separate connection for that. */
  async function askAgain(){
    giveUp();
    const mine = other = new AbortController(), read = new TextDecoder(); let text = "";
    next = quiet + PATIENCE;
    try {
      const from = (await fetch(location.href, {credentials:"omit", cache:"reload", signal:mine.signal})).body.getReader();
      for (let part; !(part = await from.read()).done; quiet = 0, next = PATIENCE) text += read.decode(part.value, {stream:true});
      if (!whole()) putIn(text);
    } catch(e){ if (mine === other) next = quiet + ASK; }   // failed at once: the next try comes sooner than when nothing answers
  }
  function putIn(text){
    const page = new DOMParser().parseFromString(text, "text/html"), theirs = page.getElementById("app"), end = page.getElementById("whole");
    if (!theirs || !end) return;   // cut off as well, or not our page
    const app = Object.assign(document.createElement("script"), {id:"app", textContent:theirs.textContent}), half = document.getElementById("app");
    theirs.remove(); end.remove();
    // If the old connection wakes up later, the browser goes on in what is taken out here, and nobody sees that
    if (half) half.remove();   // only the script is missing: the page stays as it is
    else {
      const style = document.querySelector("style"), full = page.querySelector("style"), old = document.documentElement, root = old.cloneNode(false);
      if (!style || style.textContent !== full.textContent){ if (style) style.remove(); document.head.append(full); }   // cut off, too
      if (document.body) document.body.replaceWith(page.body); else { draw(); root.append(document.head, page.body); old.replaceWith(root); }
    }
    document.body.append(app);   // runs right here, because vercel.json allows exactly this script
    document.dispatchEvent(new Event("DOMContentLoaded"));   // for what waits until the page is there (005)
    if (PAGE.runs) done(); else { newer = true; unsay(); reload(); }   // a newer version than the half page: vercel.json lets it run only in a page of its own
  }
  /* Chrome draws nothing before it has read as far as the page itself, behind the styles. It begins when a link that told it to wait is
     gone again and there is a page; an empty one, for just this moment, will do. */
  function draw(){
    const link = Object.assign(document.createElement("link"), {rel:"expect", href:"#whole"}), empty = document.createElement("body");
    link.setAttribute("blocking", "render"); document.head.append(link); document.documentElement.append(empty); link.remove(); empty.remove();
  }
  /* Without stop() the new page can wait on the old request, too: the browser shares what one address brings. */
  function reload(){ window.stop(); location.reload(); }
  function say(on){
    if (note || !on){ if (note) note.hidden = !on; return; }
    const plain = !document.body, at = document.getElementById("notes") || document.documentElement;
    if (plain) draw();
    note = Object.assign(document.createElement("div"), {id:"stuck", className:"demo-note net-note", innerHTML:'<div class="wrap"><p>This page got stuck while loading. We’ll keep trying.</p>'+
      '<button class="btn btn-primary btn-sm" type="button">Load it again</button></div>'});
    note.setAttribute("role", "alert"); at.prepend(note);
    const b = note.querySelector("button"); b.addEventListener("click", () => loadAgain(b));
    if (plain){ note.style.cssText = "padding:16px;font:16px/1.5 system-ui,sans-serif"; b.style.cssText = "padding:12px 16px;font:inherit"; }
  }
  function unsay(){ if (note) note.remove(); note = null; }
  /* The tap. A phone that was here before gets an answer within four seconds in any case, if need be the page it keeps (site/sw.js). */
  async function loadAgain(b){
    b.disabled = true; b.style.minWidth = b.offsetWidth+"px"; b.textContent = "Loading…";   // as wide as before: the words beside it stay where they are
    const wait = ms => new Promise(go => setTimeout(go, ms));
    if (newer || (navigator.serviceWorker || {}).controller){ reload(); await wait(9000); } else await Promise.race([askAgain().then(() => wait(1000)), wait(9000)]);
    b.disabled = false; b.textContent = "Load it again";
  }
})();
