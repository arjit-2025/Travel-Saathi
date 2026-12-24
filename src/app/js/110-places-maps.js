/* ---------- Places: free OpenStreetMap search (Photon) and map (Leaflet), with common places as a fallback ---------- */
const MAPS = {status: MAP_MODE === "osm" ? "on" : "off", search:"ok", downAt:0, cache:new Map(), wait:null, mapFailAt:0};
const PICK = {};
const PHOTON = "https://photon.komoot.io/";
/* After code changes places directly (swap, return trip, a route tap), every box shows its place again. */
function syncPickers(){ Object.keys(PICK).forEach(k => PICK[k].sync(true)); }
/* Loads the map library once. After a failure it waits a minute before trying again. */
function leafletReady(){
  if (MAPS.status === "off") return Promise.resolve(false);
  if (window.L && L.map) return Promise.resolve(true);
  if (MAPS.wait) return MAPS.wait;
  if (MAPS.mapFailAt && Date.now() - MAPS.mapFailAt < 60000) return Promise.resolve(false);
  MAPS.wait = new Promise(res => {
    if (!document.getElementById("leafletCss")){
      const css = document.createElement("link"); css.id = "leafletCss"; css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; css.integrity = "sha384-c6Rcwz4e4CITMbu/NBmnNS8yN2sC3cUElMEMfP3vqqKFp7GOYaaBBCqmaWBjmkjb"; css.crossOrigin = "anonymous"; document.head.appendChild(css);
    }
    const old = document.getElementById("leafletJs"); if (old) old.remove();
    const s = document.createElement("script"); s.id = "leafletJs"; s.async = true; s.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; s.integrity = "sha384-NElt3Op+9NBMCYaef5HxeJmU4Xeard/Lku8ek6hoPTvYkQPh3zLIrJP7KiRocsxO"; s.crossOrigin = "anonymous";
    const done = ok => { MAPS.wait = null; if (!ok) MAPS.mapFailAt = Date.now(); res(ok); };
    s.onload = () => done(!!(window.L && L.map)); s.onerror = () => done(false);
    document.head.appendChild(s);
  });
  return MAPS.wait;
}
/* Address search is "ok", or "down" for a minute after a failure; then it tries again. */
function searchDown(){ return MAPS.search === "down" && Date.now() - MAPS.downAt < 60000; }
function setSearch(s){ if (s === "down") MAPS.downAt = Date.now(); if (MAPS.search !== s){ MAPS.search = s; renderStartHint(); } }
const SEARCH_DOWN = "Address search isn’t answering right now. Pick a common place, or try again in a minute.";
function renderStartHint(){
  const h = $("#sRouteHint"); if (!h) return;
  h.textContent = MAPS.status === "off" ? "Pick from common places."
    : searchDown() ? SEARCH_DOWN
    : "Search any address, like a hostel gate, a PG or a station entrance, and set the exact spot on the map. Pools are public, so pick a meeting point, not your room.";
}
/* Where a word starts with what was typed comes before where it's only somewhere inside. */
function spotMatches(q){
  q = q.trim().toLowerCase().replace(/\s+/g, " "); if (!q) return SPOTS.slice(0, SPOTS_SHOWN);
  const words = s => " " + (s.name + " " + (SPOT_ALIAS[s.key || s.name] || "") + " " + s.addr).toLowerCase(), at = s => words(s).indexOf(" " + q);
  return SPOTS.filter(s => words(s).indexOf(q) >= 0).sort((a, b) => (at(a) < 0) - (at(b) < 0));
}
/* One OpenStreetMap search result as a place. */
function photonPlace(f){
  const p = f.properties || {}, c = f.geometry && f.geometry.coordinates;
  if (!c || c.length < 2) return null;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ");
  const name = p.name || street || p.locality || p.district || p.city || p.county || "";
  if (!name) return null;
  const parts = [];
  [street, p.locality, p.district, p.city || p.county, p.state, p.postcode].forEach(x => { if (x && x !== name && parts.indexOf(x) < 0) parts.push(x); });
  return mkPlace(String(name).trim().slice(0, 120), parts.join(", ").slice(0, 300), +(+c[1]).toFixed(6), +(+c[0]).toFixed(6));
}
async function photonGet(path){
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const tm = setTimeout(() => { if (ctl) ctl.abort(); }, 6000);
  try { const r = await fetch(PHOTON + path, ctl ? {signal:ctl.signal} : {}); if (!r.ok) throw new Error("search " + r.status); return await r.json(); }
  finally { clearTimeout(tm); }
}
const ownPlaces = q => spotMatches(q).map(s => ({name:s.name, addr:s.addr, place:s}));
/* Around Dehradun (Vikasnagar to Haridwar, Roorkee to Mussoorie) before anywhere else (v57): "Pondha" brought up a village in
   Maharashtra, 1,357 km away. far: all of India, asked for with the last row of the list, or when there's nothing near. */
const AROUND_HERE = "&bbox=77.5,29.7,78.7,30.8";
async function placeSuggest(q, far){
  q = q.trim();
  const own = ownPlaces(q), first = own.slice(0, 3), key = q + (far ? " (far)" : "");
  const common = {items:own, source:"common", down:false};
  if (MAPS.status === "off" || q.length < 3) return common;
  if (MAPS.cache.has(key)) return MAPS.cache.get(key);
  if (searchDown()){ common.down = true; return common; }
  const search = async area => ((await photonGet("api/?q=" + encodeURIComponent(q) + "&lat=30.3165&lon=78.0322&limit=10&lang=en" + area)).features || [])
    .filter(f => !f.properties || !f.properties.countrycode || f.properties.countrycode === "IN")
    .map(f => ({village:(f.properties || {}).osm_key === "place", place:photonPlace(f)})).filter(x => x.place)
    .filter(x => !(x.village && first.some(s => near(s.place, x.place, 1))))   // the same village, from our own list
    .map(x => ({name:x.place.name, addr:x.place.addr, place:x.place}));
  try {
    let found = far ? [] : await search(AROUND_HERE);
    if (!found.length && !own.length) far = true;
    if (far) found = await search("");
    setSearch("ok");
    const seen = {};
    const items = first.concat(found).filter(it => { const k = it.name.toLowerCase() + "|" + it.addr.toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, 7);
    if (!far) items.push({name:"Search all of India", far:true});
    const res = {items:items, source:"osm", down:false};
    MAPS.cache.set(key, res);
    if (MAPS.cache.size > 50) MAPS.cache.delete(MAPS.cache.keys().next().value);  // keep the 50 newest searches
    return res;
  } catch(e){ setSearch("down"); common.down = true; return common; }
}
/* The place at a map point, or null if the search can't say. */
async function placeAt(lat, lng){
  if (MAPS.status === "off" || searchDown()) return null;
  try { const data = await photonGet("reverse?lat=" + lat + "&lon=" + lng + "&lang=en"); setSearch("ok"); const f = (data.features || [])[0]; return f ? photonPlace(f) : null; }
  catch(e){ setSearch("down"); return null; }
}
/* One address box. Its state is "empty", "chosen" (the text is the chosen place) or "typing" (text that isn't a chosen place yet).
   Only a chosen place counts: while typing, opts.get() is null, so the preview, the map and search ignore the box.
   Tapping a box with a chosen place offers the common ones again and selects its words, so another place is one tap away or simply
   typed over the old one (v57).
   Escape while typing puts back the last chosen place. */
function picker(input, opts){
  const box = input.parentNode, list = document.createElement("ul");
  list.className = "pp-list"; list.id = input.id + "-list"; list.setAttribute("role", "listbox"); list.hidden = true; box.appendChild(list);
  input.setAttribute("role", "combobox"); input.setAttribute("aria-autocomplete", "list"); input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", list.id); input.setAttribute("autocomplete", "off");
  let items = [], active = -1, ask = 0, timer = null, last = null, mode = "empty", fresh = false;
  const paint = () => { const bad = mode === "typing" && document.activeElement !== input; input.classList.toggle("pp-bad", bad); input.setAttribute("aria-invalid", String(bad)); };
  const to = (m, place) => { const changed = m !== mode; mode = m; paint(); if (changed) opts.set(place); };
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); active = -1; };
  const mark = () => {
    $$('[role="option"]', list).forEach((li, i) => li.setAttribute("aria-selected", String(i === active)));
    const cur = document.getElementById(list.id + "-" + active);
    if (cur){ input.setAttribute("aria-activedescendant", cur.id); cur.scrollIntoView({block:"nearest"}); }
  };
  const draw = res => {
    const was = items[active], q = input.value.trim();
    items = res.items; active = was ? items.findIndex(x => x.name === was.name && x.addr === was.addr) : -1;   // the keyboard keeps its place
    list.innerHTML = (res.source === "common" && items.length ? '<li class="pp-head" role="presentation">Common places</li>' : "") +
      items.map((it, i) => '<li role="option" id="' + list.id + '-' + i + '" data-i="' + i + '" aria-selected="false">' + ic(it.far ? "search" : "pin", 16) + '<span><b>' + esc(it.name) + '</b>' + (it.addr ? '<small>' + esc(it.addr) + '</small>' : '') + '</span></li>').join("") +
      (res.source === "loading" ? '<li class="pp-empty" role="presentation">' + (items.length ? "Searching more places…" : "Searching…") + '</li>' : res.down ? '<li class="pp-empty" role="presentation">' + SEARCH_DOWN + '</li>' : "") +
      (items.length || res.source === "loading" || res.down ? "" : '<li class="pp-empty" role="presentation">' + (MAPS.status === "off" ? "No common place matches." : q.length < 3 ? "Type at least 3 letters to search." : "No matches. Try a landmark or area name.") + '</li>') +
      (res.source === "osm" ? '<li class="pp-foot" role="presentation">Search by Photon · © OpenStreetMap contributors</li>' : "");
    list.hidden = false; input.setAttribute("aria-expanded", "true"); if (active >= 0) mark();
  };
  const query = () => {
    const my = ++ask, q = mode === "chosen" ? "" : input.value.trim();
    if (MAPS.status !== "off" && q.length >= 3 && !MAPS.cache.has(q) && !searchDown()) draw({items:ownPlaces(q), source:"loading"});
    placeSuggest(q).then(res => { if (my === ask && document.activeElement === input) draw(res); });
  };
  const choose = i => {
    const it = items[i]; if (!it) return;
    if (it.far){
      const my = ++ask; draw({items:[], source:"loading"});
      placeSuggest(input.value, true).then(res => { if (my === ask && document.activeElement === input) draw(res); }); return;
    }
    close(); ask++; last = Object.assign({}, it.place); input.value = last.name;
    mode = "chosen"; paint(); opts.set(Object.assign({}, last));
  };
  input.addEventListener("focus", () => { fresh = true; paint(); query(); });
  input.addEventListener("click", () => { if (fresh && mode === "chosen") input.select(); fresh = false; });
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const cur = opts.get(); if (cur) last = cur;
    const v = input.value.trim();
    if (!v){ to("empty", null); query(); return; }
    if (last && v === last.name.trim()) to("chosen", Object.assign({}, last)); else to("typing", null);
    timer = setTimeout(query, 350);
  });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter"){ e.preventDefault(); if (!list.hidden && items.length) choose(active >= 0 ? active : 0); return; }
    if (e.key === "Escape"){
      if (!list.hidden){ e.preventDefault(); e.stopPropagation(); close(); return; }
      if (mode === "typing" && last){ e.preventDefault(); e.stopPropagation(); input.value = last.name; to("chosen", Object.assign({}, last)); }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp"){
      e.preventDefault();
      if (list.hidden){ query(); return; }
      if (!items.length) return;
      active = e.key === "ArrowDown" ? (active + 1) % items.length : (active <= 0 ? items.length - 1 : active - 1);
      mark();
    }
  });
  list.addEventListener("mousedown", e => e.preventDefault());
  list.addEventListener("click", e => { const li = e.target.closest("[data-i]"); if (li) choose(+li.dataset.i); });
  input.addEventListener("blur", () => { clearTimeout(timer); ask++; close(); paint(); });
  return {
    /* Show the stored place. Without force, text you're typing is kept. */
    sync: force => {
      if (document.activeElement === input && !force) return;
      const pl = opts.get();
      if (pl){ last = pl; input.value = pl.name; mode = "chosen"; }
      else if (force || mode !== "typing"){ input.value = ""; mode = "empty"; }
      paint();
    },
    mode: () => mode
  };
}
/* The map on Start a pool: one pin for each end, drag to adjust. On touch screens it's a still picture until "Move the pin" is tapped
   (v57): a finger that only wanted to scroll on moved the map, or the pickup itself. */
const SMAP = {map:null, pins:{}, moves:{}, open:false}, TOUCH = window.matchMedia("(pointer:coarse)");
function mapTools(){
  const ends = ["from", "to"].filter(k => startForm[k]), how = SMAP.open || !TOUCH.matches ? "enable" : "disable", pin = ends.length > 1 ? "pins" : "pin";
  ["dragging", "touchZoom", "doubleClickZoom"].forEach(x => { if (SMAP.map && SMAP.map[x]) SMAP.map[x][how](); });
  ends.forEach(k => { const m = SMAP.pins[k]; if (m && m.dragging) m.dragging[how](); });
  paint($("#sMapTools"), (!TOUCH.matches ? "" : '<button class="btn btn-sm '+(SMAP.open ? "btn-primary" : "btn-ghost")+'" type="button" data-map="open">'+(SMAP.open ? "Done" : "Move the "+pin)+'</button>'+
      (SMAP.open ? '<p>Drag '+(ends.length > 1 ? "a pin" : "the pin")+' to the exact spot. The map moves and zooms, too.</p>' : ""))+
    ends.filter(k => startForm[k].moved && startForm[k].first).map(k => {
      const p = startForm[k], m = kmBetween(p.first, p);
      return '<p>'+(k === "from" ? "Pickup" : "Drop-off")+' moved '+(m < 1 ? Math.max(1, Math.round(m*100))*10+" m" : m.toFixed(1)+" km")+(p.locating ? "…" : p.name !== p.first.name ? ', and is now called “'+esc(p.name)+'”.' : '.')+' <button class="link-btn" type="button" data-map="'+k+'">Put it back</button></p>';
    }).join(""));
}
$("#sMapTools").addEventListener("click", e => {
  const b = e.target.closest("[data-map]"); if (!b) return;
  const k = b.dataset.map;
  if (k === "open"){ SMAP.open = !SMAP.open; mapTools(); return; }
  SMAP.moves[k] = null; startForm[k] = startForm[k].first; syncPickers(); renderStart(); startMap(true);
});
if (window.IntersectionObserver) new IntersectionObserver(x => { if (SMAP.open && !x[0].isIntersecting){ SMAP.open = false; mapTools(); } }).observe($("#sMapBox"));   // scrolled on without "Done"
async function startMap(fit){
  const boxEl = $("#sMapBox"), keys = ["from", "to"].filter(k => startForm[k]);
  if (!keys.length || !(await leafletReady())){ boxEl.hidden = true; return; }
  const wasHidden = boxEl.hidden; boxEl.hidden = false;
  if (!$("#sMap").offsetWidth) return;  // Start a pool isn't on screen; draw when it is
  if (!SMAP.map){
    SMAP.map = L.map($("#sMap"), {scrollWheelZoom:false}).setView([30.3165, 78.0322], 12);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom:19,
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(SMAP.map);
    fit = true;
  }
  SMAP.map.invalidateSize();
  if (wasHidden) fit = true;
  ["from", "to"].forEach(k => {
    const pl = startForm[k]; let mkr = SMAP.pins[k];
    if (!pl){ if (mkr){ mkr.remove(); delete SMAP.pins[k]; } return; }
    if (!mkr){
      const icon = L.divIcon({className:"map-pin-wrap", iconSize:[0, 0], iconAnchor:[0, 0], html:'<div class="map-pin' + (k === "to" ? " to" : "") + '">' + (k === "from" ? "Pickup" : "Drop-off") + '</div>'});
      mkr = L.marker([pl.lat, pl.lng], {icon:icon, draggable:true, autoPan:true, title:"Drag to the exact " + (k === "from" ? "pickup" : "drop-off") + " spot"}).addTo(SMAP.map);
      mkr.on("dragend", () => pinDropped(k, mkr));
      SMAP.pins[k] = mkr;
    } else mkr.setLatLng([pl.lat, pl.lng]);
  });
  if (fit){
    const pts = keys.map(k => [startForm[k].lat, startForm[k].lng]);
    if (pts.length === 1) SMAP.map.setView(pts[0], 15); else SMAP.map.fitBounds(pts, {padding:[48, 48]});
  }
  mapTools();
}
/* A pin was dropped. A move of more than 1 km asks first; closing that question puts the pin back. */
function pinDropped(k, mkr){
  const cur = startForm[k]; if (!cur) return;
  const ll = mkr.getLatLng(), spot = {lat:+ll.lat.toFixed(6), lng:+ll.lng.toFixed(6)}, km = kmBetween(cur, spot);
  if (km <= 1){ movePin(k, spot); return; }
  let kept = false;
  const dlg = $("#dlg"), back = () => { dlg.removeEventListener("close", back); if (!kept && startForm[k]) mkr.setLatLng([startForm[k].lat, startForm[k].lng]); };
  openDialog("Move the " + (k === "from" ? "pickup" : "drop-off") + " " + km.toFixed(1) + " km?",
    '<p style="margin:0 0 12px">That’s a long way from “' + esc(cur.name) + '”. Is the new spot right?</p><div class="dlg-foot"><button class="btn btn-ghost" type="button" id="pinBack">Put it back</button><button class="btn btn-primary" type="button" id="pinKeep">Keep the new spot</button></div>',
    b => {
      $("#pinBack", b).addEventListener("click", closeDialog);
      $("#pinKeep", b).addEventListener("click", () => { kept = true; closeDialog(); movePin(k, spot); });
    });
  dlg.addEventListener("close", back);
}
/* Save the new point, then look up its address. Once the pin is 300 m or more from the place first chosen, it takes the new place's name too.
   While the lookup runs the place is "locating"; the newest drag wins. */
async function movePin(k, spot){
  const cur = startForm[k]; if (!cur) return;
  const first = cur.first || cur, token = {};
  SMAP.moves[k] = token;
  startForm[k] = Object.assign({}, cur, spot, {first:first, moved:true, locating:true});
  renderStart();
  const found = await placeAt(spot.lat, spot.lng);
  if (SMAP.moves[k] !== token || !startForm[k]) return;
  const next = Object.assign({}, startForm[k], {locating:false});
  if (found){
    next.addr = ("Near " + [found.name, found.addr].filter(Boolean).join(", ")).slice(0, 300);
    if (kmBetween(first, spot) >= 0.3) next.name = found.name.slice(0, 120);
  } else next.addr = "Address of the new spot not found.";
  next.key = mkPlace(next.name, "", 0, 0).key;
  startForm[k] = next; PICK[k === "from" ? "sFrom" : "sTo"].sync(true);
  renderStart();
}
function placeFields(){
  return '<div class="row2"><div class="field"><label class="flabel" for="nFrom">From</label><div class="pp"><input class="inp" id="nFrom" placeholder="Search a place" maxlength="120"></div></div>'+
    '<div class="field"><label class="flabel" for="nTo">To</label><div class="pp"><input class="inp" id="nTo" placeholder="Search a place" maxlength="120"></div></div></div>';
}
/* Both alert places picked from the list, and not the same spot. Returns an error message or "". */
function alertPlacesError(al){
  if (!al.from || !al.to) return "Pick both places from the list.";
  if (kmBetween(al.from, al.to) < 0.3) return "Pick different places for From and To.";
  return "";
}

