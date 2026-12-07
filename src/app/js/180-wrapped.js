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
  if (!LIVE.uid || !featureKnown("rides")) return null;
  const uid = LIVE.uid, mine = ridesCache.uid === uid;
  if (mine && ridesCache.list && Date.now() - ridesCache.at < 300000) return ridesCache.list;
  if (mine && ridesCache.busy) return ridesCache.busy;
  const had = mine ? ridesCache.list : null, at = mine ? ridesCache.at : 0;
  const busy = (async () => {
    let r;
    try { r = await LIVE.sb.rpc("my_rides"); } catch(e){ r = {error:e}; }
    if (!r || r.error || !Array.isArray(r.data)) return had;
    const pl = (name, lat, lng) => ({name:name || "?", lat:lat, lng:lng});
    const list = r.data.map(x => ({time:new Date(x.departs), from:pl(x.from_name, x.from_lat, x.from_lng), to:pl(x.to_name, x.to_lat, x.to_lng), cab:x.cab, riders:x.riders || 1, fare:x.fare, host:!!x.host}));
    if (LIVE.uid === uid) ridesCache = {uid:uid, at:Date.now(), list:list, busy:null};
    return list;
  })();
  ridesCache = {uid:uid, at:at, list:had, busy:busy};
  const out = await busy;
  if (ridesCache.busy === busy) ridesCache.busy = null;
  return out;
}
function wrapStats(rides){
  const y = wrapYear(), list = (rides || []).filter(r => r.time.getFullYear() === y && r.riders >= 2);
  if (!list.length) return null;
  const airportPl = placeFromKey("airport"), routes = {};
  let km = 0, co2 = 0, money = 0, fares = 0, coriders = 0, night = 0, airport = 0, hosted = 0;
  list.forEach(r => {
    const k = (r.from && r.to && r.from.lat != null && r.to.lat != null) ? roadKm(r.from, r.to) : 0, share = 1 - 1 / r.riders;
    km += k; co2 += k * (EF[r.cab] || EF.sedan) * share;
    if (r.fare){ money += r.fare * share; fares++; }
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
async function renderWrapEntry(){
  const box = $("#wrapEntry"); if (!box) return;
  const s = wrapStats(await loadMyRides());
  if (!document.body.contains(box)) return;
  if (!s){ box.innerHTML = ""; return; }
  const winter = [11, 0].indexOf(new Date().getMonth()) >= 0;
  box.innerHTML = '<button class="wrap-entry" type="button" data-wrap-open><img src="aris-peace.webp" alt="" width="54" height="114"><span class="t"><small>'+(winter ? "SAATHI WRAPPED " + s.year : "YOUR " + s.year + " SO FAR")+'</small><b>Your year in shared rides</b><em>'+s.rides+(s.rides === 1 ? " ride" : " rides")+' · '+kg(s.co2)+' CO₂ saved</em></span>'+ic("arrow",20)+'</button>';
  $("[data-wrap-open]", box).addEventListener("click", () => openWrap(s));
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
  renderWrap(); el.focus();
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
  if (el) el.remove();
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
  if (i === 0) card = '<div class="wrap-card w0">'+bars+x+'<span class="wrap-kick">SAATHI WRAPPED '+s.year+'</span><h2 class="wrap-big">'+first+', your year on the road.</h2><p class="wrap-p">Every shared cab, every co-rider, every rupee you didn’t spend alone.</p><img class="wrap-aris" src="aris-peace.webp" alt="ARIS showing a peace sign"><span class="wrap-hint">TAP TO START →</span></div>';
  else if (i === 1) card = '<div class="wrap-card w1">'+bars+x+'<p class="wrap-lead">This year you rode</p><h2 class="wrap-num">'+s.rides+(s.rides === 1 ? " time" : " times")+'</h2><div class="wrap-grid">'+
      '<div><b>'+s.km.toLocaleString("en-IN")+' km</b><small>shared with others</small></div>'+
      '<div><b class="lime">'+kg(s.co2)+'</b><small>CO₂ saved</small></div>'+
      (s.fares ? '<div><b class="gold">≈ '+rupees(s.money)+'</b><small>saved on fares</small></div>' : '')+
      '<div><b class="pink">'+s.coriders+'</b><small>co-riders shared with</small></div></div><img class="wrap-aris2" src="aris-pointing.webp" alt=""><span class="wrap-hint">TAP FOR MORE →</span></div>';
  else if (i === 2) card = '<div class="wrap-card w2">'+bars+x+(s.top ? '<div class="wrap-route"><small>YOUR TOP ROUTE</small><b>'+esc(s.top.route)+'</b><span>'+s.top.times+(s.top.times === 1 ? " time" : " times")+'</span></div>' : '')+
      (s.badges.length ? '<p class="wrap-lead">Badges you earned</p><div class="wrap-badges">'+s.badges.map(b => '<div>'+ic(b.icon,24)+'<span><b>'+esc(b.name)+'</b><small>'+esc(b.sub)+'</small></span></div>').join("")+'</div>'
                       : '<p class="wrap-lead">Ride more to earn badges like Night owl and Airport regular.</p>')+
      '<img class="wrap-aris3" src="aris-laptop.webp" alt=""><span class="wrap-hint">TAP TO SHARE →</span></div>';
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
  const SANS = '"Bricolage Grotesque",system-ui,sans-serif', MONO = '"B612 Mono",ui-monospace,monospace';
  try { await Promise.all([document.fonts.load('800 100px "Bricolage Grotesque"'), document.fonts.load('700 30px "B612 Mono"'), document.fonts.load('400 30px "B612 Mono"')]); } catch(e){}
  const [qr, aris] = await Promise.all([loadQr().catch(() => null), loadImg("aris-peace.webp")]);
  const W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), C = {cobalt:"#1F4BFF", deep:"#1238E0", ink:"#0A1033", sand:"#F2E6D6", gold:"#F4B13B", lime:"#D4FF2A"};
  x.fillStyle = C.cobalt; x.fillRect(0, 0, W, H);
  x.fillStyle = C.deep; x.beginPath(); x.arc(W + 40, 300, 430, 0, 7); x.fill(); x.beginPath(); x.arc(-140, 1560, 420, 0, 7); x.fill();
  x.fillStyle = "rgba(242,230,214,.12)";
  for (let yy = 24; yy < H; yy += 48) for (let xx = 24; xx < W; xx += 48){ x.beginPath(); x.arc(xx, yy, 3.5, 0, 7); x.fill(); }
  const pillT = "TRAVEL SAATHI · WRAPPED " + s.year;
  x.font = "700 30px " + MONO; const pw = x.measureText(pillT).width + 64;
  x.fillStyle = C.ink; rrect(x, 78, 188, pw, 70, 35); x.fill();
  x.fillStyle = C.lime; rrect(x, 70, 180, pw, 70, 35); x.fill(); x.lineWidth = 5; x.strokeStyle = C.ink; x.stroke();
  x.fillStyle = C.ink; x.fillText(pillT, 102, 226);
  x.font = "800 118px " + SANS; x.fillStyle = C.sand; x.fillText("my year of", 66, 400);
  x.fillStyle = C.lime; x.fillText("shared rides", 66, 520);
  const rows = [[String(s.rides), s.rides === 1 ? "shared ride" : "shared rides"], [s.km.toLocaleString("en-IN") + " km", "together"], [kg(s.co2), "CO₂ saved"]];
  if (s.fares) rows.push(["≈ " + rupees(s.money), "saved"]);
  rows.push([String(s.coriders), "co-riders"]);
  const bx = 70, by = 590, bw = 700, rowH = 92, bh = 44 + rows.length * rowH;
  x.fillStyle = C.gold; rrect(x, bx + 14, by + 14, bw, bh, 36); x.fill();
  x.fillStyle = C.ink; rrect(x, bx, by, bw, bh, 36); x.fill();
  rows.forEach((r, i) => {
    const yy = by + 86 + i * rowH;
    x.font = "800 64px " + SANS; x.fillStyle = C.lime; x.fillText(r[0], bx + 40, yy);
    const w = x.measureText(r[0]).width; x.font = "400 32px " + MONO; x.fillStyle = C.sand; x.fillText(r[1], bx + 40 + w + 22, yy);
  });
  let ty = by + bh + 92;
  if (s.top){
    x.font = "700 28px " + MONO; x.fillStyle = C.lime; x.fillText("TOP ROUTE · " + s.top.times + (s.top.times === 1 ? " TIME" : " TIMES"), 70, ty);
    x.fillStyle = C.sand; x.fillText(fitText(x, s.top.route, 900, 56, 34, "800 #px " + SANS), 70, ty + 66);
    ty += 110;
  }
  const qs = 400, qx = 70, qy = Math.max(ty + 90, 1390);
  x.fillStyle = C.ink; rrect(x, qx + 14, qy + 14, qs, qs, 40); x.fill();
  x.fillStyle = "#FFFFFF"; rrect(x, qx, qy, qs, qs, 40); x.fill(); x.lineWidth = 6; x.strokeStyle = C.ink; x.stroke();
  let qrOk = false;
  if (qr){
    try {
      const q = qr(0, "M"); q.addData("https://travelsaathi.site"); q.make();
      const n = q.getModuleCount(), cell = Math.floor((qs - 90) / n), size = cell * n, ox = qx + (qs - size) / 2, oy = qy + (qs - size) / 2;
      x.fillStyle = C.ink;
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(ox + k * cell, oy + r * cell, cell, cell);
      qrOk = true;
    } catch(err){}
  }
  if (!qrOk){ x.fillStyle = C.ink; x.font = "800 40px " + SANS; x.fillText("travelsaathi.site", qx + 30, qy + qs / 2); }
  x.save(); x.translate(qx + 30, qy - 58); x.rotate(-0.05);
  x.font = "800 38px " + SANS; const st = "ride with me ↓", stw = x.measureText(st).width + 52;
  x.fillStyle = C.ink; rrect(x, 6, 6, stw, 64, 32); x.fill();
  x.fillStyle = C.gold; rrect(x, 0, 0, stw, 64, 32); x.fill(); x.lineWidth = 4; x.strokeStyle = C.ink; x.stroke();
  x.fillStyle = C.ink; x.fillText(st, 26, 45); x.restore();
  if (aris){ const ah = 600, aw = aris.width * ah / aris.height; x.drawImage(aris, W - 40 - aw, 1880 - ah, aw, ah); }
  x.font = "700 34px " + MONO; x.fillStyle = C.sand; x.fillText("travelsaathi.site", 70, 1858);
  return new Promise(r => c.toBlob(r, "image/png"));
}

