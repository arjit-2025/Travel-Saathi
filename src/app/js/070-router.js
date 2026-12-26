/* ---------- Router ---------- */
const VIEWS = ["explore","find","start","rides","board","profile","privacy","terms","contact","delete","install","admin"];
/* The page's name in the browser's tab and history (v56), after the number of unread notices: on a laptop you then see a new
   message while another tab is open. */
const HOME_TITLE = document.title, TITLES = {find:"Find a pool", start:"Start a pool", rides:"My rides", board:"Pool chat", profile:"Profile", privacy:"Privacy policy", terms:"Terms of use", contact:"Contact", delete:"Delete your account", install:"Get the app", admin:"Admin"};
function paintTitle(unread){
  const t = (unread ? "(" + unread + ") " : "") + (TITLES[state.view] ? TITLES[state.view] + " | Travel Saathi" : HOME_TITLE);
  if (document.title !== t) document.title = t;
}
function go(v){ if (location.hash === "#"+v) show(v); else location.hash = v; }
function route(){
  document.documentElement.classList.remove("elsewhere");   // 005-opening: a link to another page than Home
  /* Pop-ups belong to the page they opened on (v34). "Pool full!" stays when the app itself opens that pool's chat. */
  if (arisPopPool && !(location.hash === "#board" && state.boardPool === arisPopPool)) closeArisPop();
  if (wrapState) closeWrap(true);
  const v = location.hash.slice(1), m = /^(pool|chat)=([A-Za-z0-9_-]{1,64})$/.exec(v);
  if (m){ closeDialog(); sharedPool = m[2]; Object.assign(LINK, {chat:m[1] === "chat", looked:false}); show("explore"); openSharedPool(); return; }   // a box in front would hide what was tapped on the phone
  sharedPool = null;
  /* Links from the home page's search (v35): #find-FROM-TO, plus -today or -tomorrow when a day was picked. */
  const f = /^find-(any|bidholi|kandholi|isbt|rail|airport)-(any|bidholi|kandholi|isbt|rail|airport)(?:-(today|tomorrow))?$/.exec(v);
  if (f){
    state.find.from = f[1] === "any" ? null : placeFromKey(f[1]);
    state.find.to = (f[2] === "any" || f[2] === f[1]) ? null : placeFromKey(f[2]);
    state.find.date = f[3] ? isoDate(new Date(Date.now() + (f[3] === "tomorrow" ? 86400000 : 0))) : "";
    syncPickers();
    try { history.replaceState(history.state, "", "#find"); } catch (e) { /* some previews don't allow it; the page still works */ }
    show("find"); return;
  }
  show(VIEWS.indexOf(v)>=0 ? v : "explore");
}
function show(v){
  const was = state.view, changed = was !== v;
  state.view = v;
  document.documentElement.classList.toggle("bare", v === "install" && !isStandalone());   // one job there: no menu that leads away (327)
  if (changed) state.since = Date.now();   // this page was opened just now
  if (changed && v === "admin") adminEnter();
  if (changed && v === "install") installEnter(was);
  if (changed && was === "install") installLeave();
  $$(".view").forEach(s => { const on = s.dataset.view===v; s.hidden = !on; if (on && changed){ s.classList.remove("enter"); void s.offsetWidth; s.classList.add("enter"); } });
  if (changed) $$("#toasts .here").forEach(t => t.remove());
  renderTop(); renderView(); placeToasts();
  if (changed){ window.scrollTo({top:0, behavior:"auto"}); const h = $('[data-view="'+v+'"] .page-title, [data-view="'+v+'"] h1'); if (h) h.focus({preventScroll:true}); }
}
function renderView(){
  ({explore:renderExplore, find:renderFind, start:renderStart, rides:renderRides, board:renderBoardView, profile:renderProfile, privacy:()=>renderDoc("privacy"), terms:()=>renderDoc("terms"), contact:()=>{}, delete:renderDeletePage, install:renderInstall, admin:renderAdmin})[state.view]();
}
/* New data, or time has moved on: every page writes only what changed (035-paint). The form to start a pool and the text pages
   show none of it, apart from how many students are waiting for that trip. */
function redraw(){ renderTop(); if (state.view === "start") checkWaiting(); else if (["privacy", "terms", "contact"].indexOf(state.view) < 0) renderView(); }
window.addEventListener("hashchange", route);

