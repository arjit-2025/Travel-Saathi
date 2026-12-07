/* ---------- Going-home rush board (v33) ---------- */
/* Built only from real upcoming pools: the busiest days in the next 3 weeks and where students are heading.
   rushDir: "out" (leaving campus) or "back" (coming to campus). */
let rushDir = "out", rushShown = [];
function nearCampus(pl){ return !!pl && pl.lat != null && (near(pl, placeFromKey("bidholi")) || near(pl, placeFromKey("kandholi"))); }
function rushDays(dir){
  const now = Date.now(), until = now + 21 * 86400000, days = {};
  openPools().forEach(p => {
    const t = p.time.getTime(); if (t <= now || t > until || !p.from || !p.to) return;
    const out = nearCampus(p.from) && !nearCampus(p.to), back = nearCampus(p.to) && !nearCampus(p.from);
    if (dir === "out" ? !out : !back) return;
    const k = dayKey(p.time), place = dir === "out" ? p.to : p.from;
    const d = days[k] || (days[k] = {date:new Date(p.time.getFullYear(), p.time.getMonth(), p.time.getDate()), going:0, open:0, places:[]});
    let g = d.places.find(x => near(x.place, place));
    if (!g){ g = {place:Object.assign({}, place), going:0, open:0}; d.places.push(g); }
    const n = p.members.length, f = Math.max(0, free(p));
    g.going += n; g.open += f; d.going += n; d.open += f;
  });
  const list = Object.values(days);
  list.forEach(d => d.places.sort((a, b) => b.going - a.going || b.open - a.open));
  return list;
}
function daysUntil(d){ const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 86400000); }
function renderRush(){
  const box = $("#rush"); if (!box) return;
  const all = rushDays(rushDir), other = rushDays(rushDir === "out" ? "back" : "out");
  if (!all.length && !other.length){ box.hidden = true; box.innerHTML = ""; rushShown = []; return; }
  box.hidden = false;
  const winter = [11, 0].indexOf(new Date().getMonth()) >= 0, out = rushDir === "out";
  const ranked = all.slice().sort((a, b) => b.going - a.going || a.date - b.date);
  const busiest = ranked[0], shown = ranked.slice(0, 3).sort((a, b) => a.date - b.date);
  rushShown = shown;
  const dayName = d => d.toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"});
  const n = busiest ? daysUntil(busiest.date) : 0;
  const title = out ? (winter ? "Going home for winter break?" : "Busiest days ahead") : (winter ? "Coming back after the break?" : "Coming back to campus");
  const kick = out ? (winter ? "GOING HOME RUSH" : "BUSIEST DAYS") : "BACK TO CAMPUS";
  const verb = out ? "going" : "arriving", dots = ["#F4B13B", "#FF4FA3", "#D4FF2A"];
  const seats = k => k === 0 ? "full" : k + (k === 1 ? " seat" : " seats") + " open";
  box.innerHTML =
    '<div class="rush-card'+(out ? "" : " back")+'"><span class="rush-kick">'+kick+'</span><h2 class="rush-title">'+title+'</h2>'+
      (busiest
        ? '<div class="rush-top"><div><div class="rush-small">Busiest day</div><div class="rush-day">'+esc(dayName(busiest.date))+'</div></div>'+
          '<div><div class="rush-count">'+(n <= 0 ? "Today" : n === 1 ? "Tomorrow" : n+" days")+'</div><div class="rush-small" style="text-align:right">'+busiest.going+(busiest.going === 1 ? " student " : " students ")+(out ? "leaving" : "arriving")+'</div></div></div>'
        : '<p class="rush-small" style="margin:0">No pools '+(out ? "leaving campus" : "coming back")+' in the next 3 weeks yet. Be the first to post one.</p>')+'</div>'+
    '<div class="rush-tabs" role="group" aria-label="Direction"><button type="button" data-rush-dir="out" aria-pressed="'+out+'">Going home</button><button type="button" data-rush-dir="back" aria-pressed="'+(!out)+'">Coming back</button></div>'+
    (shown.length ? '<div class="rush-days">'+shown.map((d, di) =>
      '<div><div class="rush-dayhead"><b>'+esc(dayName(d.date).toUpperCase())+'</b><small>'+d.going+' '+verb+' · '+seats(d.open)+'</small></div>'+
      d.places.slice(0, 3).map((g, gi) => '<button class="rush-row" type="button" data-rush="'+di+':'+gi+'"><span class="rush-dot" style="background:'+dots[gi % dots.length]+'"></span><span class="t"><b>'+esc(out ? g.place.name : g.place.name+" → campus")+'</b><small>'+g.going+' '+verb+' · '+seats(g.open)+'</small></span>'+ic("arrow",18)+'</button>').join("")+'</div>').join("")+'</div>' : '')+
    '<div class="rush-foot"><button class="btn btn-primary" type="button" data-rush-start>'+(out ? "Start a pool for your date" : "Post your return trip")+'</button></div>';
}
document.addEventListener("click", e => {
  const dir = e.target.closest("[data-rush-dir]"); if (dir){ rushDir = dir.dataset.rushDir; renderRush(); return; }
  const row = e.target.closest("[data-rush]");
  if (row){
    const ij = row.dataset.rush.split(":").map(Number), d = rushShown[ij[0]], g = d && d.places[ij[1]]; if (!g) return;
    const F = state.find;
    F.from = rushDir === "out" ? null : Object.assign({}, g.place);
    F.to = rushDir === "out" ? Object.assign({}, g.place) : null;
    F.date = isoDate(d.date); F.code = "";
    syncPickers(); go("find"); return;
  }
  if (e.target.closest("[data-rush-start]")){
    const d = rushShown.slice().sort((a, b) => b.going - a.going)[0], g = d && d.places[0];
    const campus = placeFromKey(me && me.campus ? me.campus : "bidholi");
    if (rushDir === "out"){ startForm.from = campus; startForm.to = g ? Object.assign({}, g.place) : null; }
    else { startForm.from = g ? Object.assign({}, g.place) : null; startForm.to = campus; }
    startForm.stops = []; syncPickers(); go("start"); setTimeout(() => startMap(true), 80);
    toast("Places filled in. Pick your date and time.");
  }
});

