/* ---------- Router ---------- */
const VIEWS = ["explore","find","start","rides","board","profile","privacy","terms","contact","admin"];
function go(v){ if (location.hash === "#"+v) show(v); else location.hash = v; }
function route(){
  /* Pop-ups belong to the page they opened on (v34). "Pool full!" stays when the app itself opens that pool's chat. */
  if (arisPopPool && !(location.hash === "#board" && state.boardPool === arisPopPool)) closeArisPop();
  if (wrapState) closeWrap(true);
  const v = location.hash.slice(1), m = /^pool=([A-Za-z0-9_-]{1,64})$/.exec(v);
  if (m){ sharedPool = m[1]; show("explore"); openSharedPool(); return; }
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
  const changed = state.view !== v;
  state.view = v;
  if (changed && v === "admin") adminEnter();
  $$(".view").forEach(s => { const on = s.dataset.view===v; s.hidden = !on; if (on && changed){ s.classList.remove("enter"); void s.offsetWidth; s.classList.add("enter"); } });
  renderTop(); renderView();
  if (changed){ window.scrollTo({top:0, behavior:"auto"}); const h = $('[data-view="'+v+'"] .page-title, [data-view="'+v+'"] h1'); if (h) h.focus({preventScroll:true}); }
}
function renderView(){
  ({explore:renderExplore, find:renderFind, start:renderStart, rides:renderRides, board:renderBoardView, profile:renderProfile, privacy:()=>renderDoc("privacy"), terms:()=>renderDoc("terms"), contact:()=>{}, admin:renderAdmin})[state.view]();
}
window.addEventListener("hashchange", route);

