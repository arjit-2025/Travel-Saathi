/* ---------- Opening the page (v56) ----------
   Runs in the page's head, before anything is drawn. The page opens in the colours this device had last time, and knows at
   once whether a sign-in is saved here. Everything slow is asked for right away, while the rest of the page is still
   downloading: the font, the Supabase library and the first answers from the database. Only on a 2G or 3G line do the font and
   the library wait for a visitor's page. Nothing here holds the page back; 490-live-startup picks the answers up. */

/* supabase-js from jsDelivr; from unpkg when jsDelivr fails or takes longer than 4 seconds, or 12 on a 2G or 3G line, where it may
   simply still be on its way and a second copy would only slow it down. It's the same file: the browser checks its fingerprint. Both addresses must be in site/vercel.json too. With a sign-in saved here the student's own ride waits
   for the library, so the browser is told that it matters: a script added by a script otherwise comes last. */
const LIBRARY = ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js",
                 "https://unpkg.com/@supabase/supabase-js@2.49.4/dist/umd/supabase.js"];
const LIBRARY_MARK = "sha384-rwykjmWNwVxboyFmvK9OXN0wj9hnMHA2aAHtits54DuACyCq0M2PrSNxhRb+hvXT";
function slowLine(){ return /2g|3g/.test((navigator.connection || {}).effectiveType); }
function libraryHere(){ return !!(window.supabase && window.supabase.createClient); }
function loadLibrary(){
  return new Promise((yes, no) => {
    let other = false, failed = 0;
    const from = src => {
      const s = Object.assign(document.createElement("script"), {src:src, integrity:LIBRARY_MARK, crossOrigin:"anonymous", fetchPriority:savedSignIn() ? "high" : "auto"});
      s.onload = () => { if (libraryHere()) yes(); };
      s.onerror = () => { if (++failed === LIBRARY.length) no(new Error("library missing")); else useOther(); };
      document.head.appendChild(s);
    };
    const useOther = () => { if (!other && !libraryHere()){ other = true; from(LIBRARY[1]); } };
    from(LIBRARY[0]); setTimeout(useOther, slowLine() ? 12000 : 4000);
  });
}
/* A question that anyone may ask, signed in or not. With the public key in the address and nothing else, the browser doesn't
   have to ask for permission first, which saves a trip to the server. */
function askOpen(name){
  return fetch(SUPABASE_URL + "/rest/v1/rpc/" + name + "?apikey=" + SUPABASE_KEY, {cache:"no-store"})
    .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
}
/* Is a sign-in saved in this browser? (supabase-js keeps it under a name like this; SESSION in 400-live-state) */
function savedSignIn(){ try { return Object.keys(localStorage).some(k => /^sb-.+-auth-token$/.test(k)); } catch(e){ return false; } }
/* From an hour before a ride until it's over its ticket is what Home is for: on phones it comes first then, so that "I'm here" is in
   sight on the smallest one (v59). A matter of the time only, so that nothing moves when the ride itself arrives. */
function ticketFirst(leaves){ return Date.now() >= leaves - 3600000; }
/* Is this the installed app, opened with its own icon? */
function isStandalone(){ return !!(window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
/* Installing the app (327-install-page). The browser says once when it can ask the student, often before the rest of the page is here: ask keeps
   that. Its own hint stays as it is, but not on the page that has a button for it. done: the app is on this device. tell: whoever wants to know. */
const INSTALL = {ask:null, done:false, tell:() => {}};
window.addEventListener("beforeinstallprompt", e => { if (location.hash === "#install") e.preventDefault(); INSTALL.ask = e; INSTALL.done = false; INSTALL.tell(); });
window.addEventListener("appinstalled", () => { INSTALL.ask = null; INSTALL.done = true; INSTALL.tell(); });
/* saved: a sign-in is there, but the app hasn't looked yet whose it is. The rest are promises, or null in the demo. */
const OPENING = (function(){
  const root = document.documentElement, kept = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
  // travelsaathi.site/install hands on what stood behind it, such as the ?fbclid=… that Instagram adds, and that can end up behind the page's name
  if (/^#install[?&]/.test(location.hash)) try { history.replaceState(null, "", "#install"); } catch(e){}
  // www.travelsaathi.site shows the same site, but a sign-in there doesn't count at the main address. Whoever isn't signed in moves on
  if (/^www\./.test(location.hostname) && !savedSignIn()) location.replace(location.href.replace("//www.", "//"));
  root.classList.add("booting");   // until the start-up is over (490-live-startup); the checks wait for it to go
  if (kept("ts-look") === "blush") root.setAttribute("data-look", "blush");                               // 345-look
  if (/^(light|dark)$/.test(kept("ts-theme") || "")) root.setAttribute("data-theme", kept("ts-theme"));   // 340-theme
  if (!/^(#explore|#(pool|chat)=.*)?$/.test(location.hash)) root.classList.add("elsewhere");   // a link to another page: don't flash Home first
  if (location.hash === "#install" && !isStandalone()) root.classList.add("bare");   // 327-install-page: only the logo above, no menu
  const live = LIVE_FALLBACK === "error", saved = live && !kept("ts-leaving") && savedSignIn();
  // on a slow line a visitor's page goes first: the pools need neither the font nor the library, which would take half of the line
  const pageFirst = !saved && slowLine();
  const inTurn = ask => pageFirst ? new Promise(go => document.addEventListener("DOMContentLoaded", go)).then(ask) : ask();
  // a stylesheet added by a script doesn't hold up the page: with a <link>, a stuck font server kept it blank for 20 seconds
  inTurn(() => { document.head.appendChild(Object.assign(document.createElement("link"), {rel:"stylesheet", href:"https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,300..800&display=swap"})); });
  if (!saved) root.classList.add("visitor");   // no bell for them (010-topbar); renderTop keeps it right from then on
  // your next ride (090-explore): when it's over, and when it leaves
  const ride = String(kept("ts-ride") || "").split(" "); if (!(saved && +ride[0] > Date.now())) root.classList.add("no-ride"); else if (ticketFirst(+ride[1])) root.classList.add("ride-day");
  const out = {saved:saved, library:live ? inTurn(loadLibrary) : null, features:live ? askOpen("db_features") : null, board:live && !saved ? askOpen("visitor_pools") : null};
  [out.library, out.features, out.board].forEach(p => { if (p) p.catch(() => {}); });   // looked at later, where it matters
  return out;
})();
