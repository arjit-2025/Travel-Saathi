/* ---------- Saathi Wrapped (v33) ---------- */
/* Each student's year in shared rides: from my_rides (database update 12) on the live site, sample rides in the demo. */
let wrapState = null, ridesCache = {uid:null, at:0, list:null, busy:null};
function wrapYear(){ const d = new Date(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); }
function demoRides(){
  const y = wrapYear(), mk = (m, d, h, f, t, cab, n, fare, host) => ({time:new Date(y, m, d, h, 30), from:placeFromKey(f), to:placeFromKey(t), cab:cab, riders:n, fare:fare, host:host});
  return [mk(8, 19, 17, "bidholi", "isbt", "sedan", 4, 600, true), mk(9, 4, 18, "bidholi", "isbt", "sedan", 3, null, false), mk(9, 24, 1, "bidholi", "airport", "suv", 5, 1500, false),
          mk(10, 7, 17, "bidholi", "isbt", "sedan", 4, 600, false), mk(10, 14, 6, "kandholi", "rail", "auto", 3, null, true), mk(10, 21, 2, "airport", "bidholi", "sedan", 4, 1200, false)];
}
/* One request at a time; if it fails, keep showing the last list we had instead of hiding Wrapped (v34). */
async function loadMyRides(){
  if (!LIVE.on) return demoRides();
  if (!LIVE.uid) return null;
  const uid = LIVE.uid, mine = ridesCache.uid === uid;
  if (mine && ridesCache.list && Date.now() - ridesCache.at < 300000) return ridesCache.list;
  if (mine && ridesCache.busy) return ridesCache.busy;
  const had = mine ? ridesCache.list : null, at = mine ? ridesCache.at : 0;
  const busy = (async () => {
    let r;
    try { r = await LIVE.sb.rpc("my_rides"); } catch(e){ r = {error:e}; }
    if (!r || r.error || !Array.isArray(r.data)) return had;
    // mkPlace knows the campuses and hubs, so an older ride counts the same kilometres as one still on the board
    const pl = (name, lat, lng) => lat == null || lng == null ? {name:name || "Unknown place", lat:null, lng:null} : mkPlace(name, "", lat, lng);
    const list = r.data.map(x => ({id:x.pool, time:new Date(x.departs), from:pl(x.from_name, x.from_lat, x.from_lng), to:pl(x.to_name, x.to_lat, x.to_lng), cab:x.cab, riders:x.riders || 1, fare:x.fare, host:!!x.host}));
    if (LIVE.uid === uid) ridesCache = {uid:uid, at:Date.now(), list:list, busy:null};
    return list;
  })();
  ridesCache = {uid:uid, at:at, list:had, busy:busy};
  const out = await busy;
  if (ridesCache.busy === busy) ridesCache.busy = null;
  return out;
}
/* What loadMyRides has ready for this student, without asking the server; undefined when that's nothing. */
function ridesNow(){ return !LIVE.on ? demoRides() : ridesCache.uid === LIVE.uid && ridesCache.list || undefined; }
/* One finished ride: the road's length, and your share of the CO2 avoided. */
function rideKm(r){ return r.from && r.to && r.from.lat != null && r.to.lat != null ? roadKm(r.from, r.to) : 0; }
function rideCo2(r){ return r.riders > 1 ? rideKm(r) * (EF[r.cab] || EF.sedan) * (1 - 1 / r.riders) : 0; }
/* The same rides as on Profile and My rides, those that aren't in the history yet too. Null until the history is here: a number that's
   too small would be wrong. */
function myWrap(older){ return older ? wrapStats(finishedRides(older)) : null; }
function wrapStats(rides){
  const y = wrapYear(), list = (rides || []).filter(r => r.time.getFullYear() === y && r.riders >= 2);
  if (!list.length) return null;
  const airportPl = placeFromKey("airport"), routes = {};
  let km = 0, co2 = 0, money = 0, fares = 0, coriders = 0, night = 0, airport = 0, hosted = 0;
  list.forEach(r => {
    km += rideKm(r); co2 += rideCo2(r);
    if (r.fare){ money += r.fare * (1 - 1 / r.riders); fares++; }
    coriders += r.riders - 1;
    if (r.time.getHours() < 5) night++;
    if ((r.to && r.to.lat != null && near(r.to, airportPl)) || (r.from && r.from.lat != null && near(r.from, airportPl))) airport++;
    if (r.host) hosted++;
    const key = (r.from && r.from.name || "?") + " → " + (r.to && r.to.name || "?");
    routes[key] = (routes[key] || 0) + 1;
  });
  const top = Object.entries(routes).sort((a, b) => b[1] - a[1])[0], badges = [];
  if (night) badges.push({icon:"moon", name:"Night owl", sub:night + (night === 1 ? " ride" : " rides") + " after midnight"});
  if (airport >= 2) badges.push({icon:"plane", name:"Airport regular", sub:airport + " airport rides"});
  if (hosted >= 2) badges.push({icon:"users", name:"Host with the most", sub:"hosted " + hosted + " pools"});
  if (list.length >= 5) badges.push({icon:"leaf", name:"Road Saathi", sub:list.length + " shared rides"});
  return {year:y, rides:list.length, km:Math.round(km), co2:co2, money:Math.round(money), fares:fares, coriders:coriders,
          top:top ? {route:top[0], times:top[1]} : null, badges:badges.slice(0, 3)};
}
/* Profile's way into it (drawMyHistory, 260). */
function wrapEntryHTML(s){
  const winter = [11, 0].indexOf(new Date().getMonth()) >= 0;
  return '<button class="wrap-entry" type="button" data-wrap-open><img src="aris-peace.webp" alt="" width="54" height="114"><span class="t"><small>'+(winter ? "Saathi Wrapped " + s.year : "Your " + s.year + " so far")+'</small><b>Your year in shared rides</b><em>'+s.rides+(s.rides === 1 ? " ride" : " rides")+' · '+kg(s.co2)+' CO₂ saved</em></span>'+ic("arrow",20)+'</button>';
}
function openWrap(s){
  const hist = !!(wrapState && wrapState.hist);
  closeWrap(true);
  wrapState = {s:s, i:0, blob:null, url:null, hist:hist};
  const el = document.createElement("div");
  el.id = "wrapView"; el.className = "wrap-view"; el.tabIndex = -1;
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Saathi Wrapped " + s.year);
  document.body.appendChild(el); document.body.style.overflow = "hidden";
  el.addEventListener("click", e => {
    if (e.target.closest("[data-wrap-close]")){ closeWrap(); return; }
    if (e.target.closest("[data-wrap-story]")){ wrapShare(true); return; }
    if (e.target.closest("[data-wrap-save]")){ wrapShare(false); return; }
    if (e.target === el || e.target.closest("button, a")) return;
    const card = e.target.closest(".wrap-card"); if (!card) return;
    const r = card.getBoundingClientRect(); wrapGo(e.clientX < r.left + r.width / 3 ? -1 : 1);
  });
  el.addEventListener("keydown", e => { if (e.key === "Escape") closeWrap(); else if (e.key === "ArrowRight") wrapGo(1); else if (e.key === "ArrowLeft") wrapGo(-1); });
  renderWrap(); cover(el, true); el.focus();
  /* The phone's back button closes Wrapped instead of leaving the page (v34). */
  if (!hist){ try { history.pushState({tsWrap:true}, ""); wrapState.hist = true; } catch(e){} }
  makeWrapImage(s).then(b => {
    if (!wrapState || wrapState.s !== s) return;
    if (!b){ wrapState.failed = true; if (wrapState.i === 3) renderWrap(); return; }
    wrapState.blob = b; wrapState.url = URL.createObjectURL(b); if (wrapState.i === 3) renderWrap();
  }, () => { if (wrapState && wrapState.s === s){ wrapState.failed = true; if (wrapState.i === 3) renderWrap(); } });
}
function closeWrap(fromHistory){
  const el = $("#wrapView"), was = wrapState;
  if (el){ el.remove(); cover(null, false); }
  if (was && was.url) URL.revokeObjectURL(was.url);
  wrapState = null; document.body.style.overflow = "";
  if (was && was.hist && !fromHistory && history.state && history.state.tsWrap) history.back();  // take back the step Wrapped added
  if (was) flushAris();
}
window.addEventListener("popstate", () => { if (wrapState && !(history.state && history.state.tsWrap)) closeWrap(true); });
function wrapGo(d){ if (!wrapState) return; const n = Math.max(0, Math.min(3, wrapState.i + d)); if (n !== wrapState.i){ wrapState.i = n; renderWrap(); } }
function renderWrap(){
  const el = $("#wrapView"); if (!el || !wrapState) return;
  const s = wrapState.s, i = wrapState.i, first = me && me.name ? esc(me.name.split(" ")[0]) : "You";
  const bars = '<div class="wrap-bars">'+[0, 1, 2, 3].map(k => '<span class="'+(k <= i ? "on" : "")+'"></span>').join("")+'</div>';
  const x = '<button class="wrap-x" type="button" data-wrap-close aria-label="Close">'+ic("x",22)+'</button>';
  let card;
  if (i === 0) card = '<div class="wrap-card w0">'+bars+x+'<span class="wrap-kick">Saathi Wrapped '+s.year+'</span><h2 class="wrap-big">'+first+', your year on the road.</h2><p class="wrap-p">Every shared cab, every co-rider, every rupee you didn’t spend alone.</p><img class="wrap-aris" src="aris-peace.webp" alt="ARIS showing a peace sign"><span class="wrap-hint">Tap to start →</span></div>';
  else if (i === 1) card = '<div class="wrap-card w1">'+bars+x+'<p class="wrap-lead">This year you rode</p><h2 class="wrap-num">'+s.rides+(s.rides === 1 ? " time" : " times")+'</h2><div class="wrap-grid">'+
      '<div><b>'+commas(s.km)+' km</b><small>shared with others</small></div>'+
      '<div><b class="lime">'+kg(s.co2)+'</b><small>CO₂ saved</small></div>'+
      (s.fares ? '<div><b class="gold">≈ '+rupees(s.money)+'</b><small>saved on fares</small></div>' : '')+
      '<div><b class="pink">'+s.coriders+'</b><small>co-riders shared with</small></div></div><img class="wrap-aris2" src="aris-pointing.webp" alt=""><span class="wrap-hint">Tap for more →</span></div>';
  else if (i === 2) card = '<div class="wrap-card w2">'+bars+x+(s.top ? '<div class="wrap-route"><small>Your top route</small><b>'+esc(s.top.route)+'</b><span>'+s.top.times+(s.top.times === 1 ? " time" : " times")+'</span></div>' : '')+
      (s.badges.length ? '<p class="wrap-lead">Badges you earned</p><div class="wrap-badges">'+s.badges.map(b => '<div>'+ic(b.icon,24)+'<span><b>'+esc(b.name)+'</b><small>'+esc(b.sub)+'</small></span></div>').join("")+'</div>'
                       : '<p class="wrap-lead">Ride more to earn badges like Night owl and Airport regular.</p>')+
      '<img class="wrap-aris3" src="aris-laptop.webp" alt=""><span class="wrap-hint">Tap to share →</span></div>';
  else card = '<div class="wrap-card w3">'+bars+x+'<p class="wrap-lead">Share your year</p><div class="wrap-shot">'+
      (wrapState.url ? '<img src="'+wrapState.url+'" alt="Your Saathi Wrapped story image">' : '<span>'+(wrapState.failed ? "Couldn’t make the image on this phone." : "Making your story…")+'</span>')+'</div>'+
      '<div class="wrap-btns"><button class="btn btn-ig" type="button" data-wrap-story'+(wrapState.blob ? "" : " disabled")+'>'+IG_ICON+'Share to story</button><button class="btn btn-ghost" type="button" data-wrap-save'+(wrapState.blob ? "" : " disabled")+'>Save image</button></div></div>';
  el.innerHTML = card;
}
function wrapShare(toStory){
  if (!wrapState || !wrapState.blob) return;
  const blob = wrapState.blob, name = "saathi-wrapped-" + wrapState.s.year + ".png";
  const saved = () => toast(isPhone() ? "Saved. Open Instagram, add to your story and pick it from your gallery." : "Saved. Send it to your phone and post it as your story.");
  if (toStory && isPhone()){
    const file = new File([blob], name, {type:"image/png"}); let ok = false;
    try { ok = !!(navigator.canShare && navigator.canShare({files:[file]})); } catch(e){}
    if (ok){ navigator.share({files:[file], title:"My Saathi Wrapped"}).catch(err => { if (!err || err.name !== "AbortError"){ saveBlob(blob, name); saved(); } }); return; }
  }
  saveBlob(blob, name); saved();
}
async function makeWrapImage(s){
  const [qr, aris] = await Promise.all([soon(loadQr()), loadImg("aris-peace.webp"), soon(storyFonts())]);
  const W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), F = STORY_FONT;
  x.textBaseline = "alphabetic";
  storyBackdrop(x, W, H);
  storyBrand(x, W, {text:"Wrapped " + s.year, bg:"#FFFFFF", fg:"#1A3BD6"});
  storyHeadline(x, "My year of", "shared rides");

  // the numbers, one per row on a white card; CO₂ in green
  const rows = [[String(s.rides), s.rides === 1 ? "shared ride" : "shared rides"], [commas(s.km) + " km", "travelled together"], [kg(s.co2), "of CO₂ saved", true]];
  if (s.fares) rows.push(["≈ " + rupees(s.money), "saved on fares"]);
  rows.push([String(s.coriders), s.coriders === 1 ? "co-rider" : "co-riders"]);
  const cx = 70, cy = 590, cw = 940, L = cx + 60, R = cx + cw - 60, rowH = 100, topH = s.top ? 158 : 0;
  const ch = 36 + rows.length * rowH + topH + 36;
  storyCard(x, cx, cy, cw, ch, 48);
  rows.forEach((r, i) => {
    const top = cy + 36 + i * rowH;
    if (i){ x.fillStyle = STORY.line; x.fillRect(L, top, R - L, 2); }
    x.font = "600 64px " + F; tracking(x, -2); x.fillStyle = r[2] ? STORY.green : STORY.ink; x.fillText(r[0], L, top + 72);
    const w = x.measureText(r[0]).width; tracking(x, 0);
    x.font = "500 32px " + F; x.fillStyle = STORY.ink3; x.fillText(r[1], L + w + 20, top + 72);
  });
  if (s.top){
    const by = cy + 36 + rows.length * rowH + 8;
    x.fillStyle = "#F4EBDD"; rrect(x, L - 20, by, R - L + 40, 150, 28); x.fill();
    x.fillStyle = STORY.ink3; x.font = "500 30px " + F;
    x.fillText("Your top route · " + s.top.times + (s.top.times === 1 ? " time" : " times"), L + 10, by + 56);
    x.fillStyle = STORY.ink; x.fillText(fitText(x, s.top.route, R - L - 20, 48, 30, "600 #px " + F), L + 10, by + 116);
  }

  storyQr(x, qr, "https://travelsaathi.site", 70, Math.max(cy + ch + 130, 1420), 320, "Ride with me");
  storyAris(x, aris, W, H, 600, null);
  storyFooter(x);
  return new Promise(r => c.toBlob(r, "image/png"));
}

