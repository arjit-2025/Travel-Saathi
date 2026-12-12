/* ---------- Data ---------- */
const PLACES = {
  bidholi:{en:"Bidholi campus", short:"BIDHOLI", kind:"campus", maps:"UPES Bidholi Campus, Dehradun", lat:30.4160, lng:77.9680},
  kandholi:{en:"Kandoli campus", short:"KANDOLI", kind:"campus", maps:"UPES Kandoli Campus, Dehradun", lat:30.3940, lng:77.9700},
  isbt:{en:"ISBT Dehradun", short:"ISBT", kind:"hub", maps:"ISBT Dehradun", lat:30.2880, lng:77.9990},
  rail:{en:"Dehradun railway station", short:"STATION", kind:"hub", maps:"Dehradun Railway Station", lat:30.3157, lng:78.0322},
  airport:{en:"Jolly Grant Airport", short:"AIRPORT", kind:"hub", maps:"Dehradun Airport, Jolly Grant", lat:30.1897, lng:78.1806}
};
const PLACE_KEYS = ["bidholi","kandholi","isbt","rail","airport"];
/* A place on the map: {name, addr, lat, lng, key}. key is set only for the five places above. */
function mkPlace(name, addr, lat, lng){ const n = String(name || "Place"); return {name:n, addr:String(addr || ""), lat:+lat, lng:+lng, key:PLACE_KEYS.find(k => PLACES[k].en === n) || null}; }
function placeFromKey(k){ const P = PLACES[k]; return P ? {name:P.en, addr:P.maps, lat:P.lat, lng:P.lng, key:k} : null; }
function legacyEnds(dir, campus, hub){ return dir === "out" ? [placeFromKey(campus), placeFromKey(hub)] : [placeFromKey(hub), placeFromKey(campus)]; }
/* A pool row from the database: map fields first, old campus/hub fields as a fallback. */
function rowEnd(r, which){
  const lat = r[which + "_lat"], lng = r[which + "_lng"];
  if (lat != null && lng != null) return mkPlace(r[which + "_name"], r[which + "_address"], lat, lng);
  const e = legacyEnds(r.direction, r.campus, r.hub)[which === "from" ? 0 : 1];
  return e || {name:"Unknown place", addr:"", lat:0, lng:0, key:null};
}
/* Common places: suggested when the box is empty, and the only choices when Google Maps is off. Map points are approximate. */
const SPOTS = PLACE_KEYS.map(placeFromKey).concat([
  {name:"Clock Tower (Ghanta Ghar)", addr:"Rajpur Road, Dehradun", lat:30.3245, lng:78.0416, key:null},
  {name:"Prem Nagar", addr:"Prem Nagar, Dehradun", lat:30.3360, lng:77.9590, key:null},
  {name:"Mussoorie", addr:"Mussoorie, Uttarakhand", lat:30.4598, lng:78.0644, key:null},
  {name:"Rishikesh", addr:"Rishikesh, Uttarakhand", lat:30.0869, lng:78.2676, key:null},
  {name:"Haridwar railway station", addr:"Haridwar, Uttarakhand", lat:29.9473, lng:78.1600, key:null}
]);
const SPOT_ALIAS = {bidholi:"upes energy acres", kandholi:"upes kandholi knowledge acres", isbt:"bus stand", rail:"train", airport:"dehradun flight ded"};
function spot(prefix){ return Object.assign({}, SPOTS.find(s => s.name.indexOf(prefix) === 0)); }
function kmBetween(a, b){
  const r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.pow(Math.sin(dLng / 2), 2);
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/* "Near" = within matchKm (3 km unless the database says otherwise). */
function near(a, b, km){ return !!a && !!b && kmBetween(a, b) <= (km || timing("matchKm")); }
/* One meaning of "same route" everywhere (search, popular routes, return trips, and the database's alerts): both ends near. */
function routeMatches(p, from, to){ return (!from || near(p.from, from)) && (!to || near(p.to, to)); }
function sameRoute(a, b){ return routeMatches(a, b.from, b.to); }
function shortName(pl){ return pl.key ? PLACES[pl.key].short : pl.name.toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 12).trim(); }
function clip(s, n){ s = String(s); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
const CABS = {auto:{name:"Auto", seats:3, eg:"Shared auto-rickshaw"}, sedan:{name:"Sedan", seats:4, eg:"Dzire, Etios or similar"}, suv:{name:"SUV", seats:6, eg:"Innova, Ertiga or similar"}};
const BAGS = {light:"Backpacks only", one:"1 bag each", two:"2+ bags each"};
/* CO2 estimate: UPES's published approximate road distances (km) and per-vehicle-km factors (kg CO2/km) */
const DIST = {bidholi:{isbt:23, rail:18, airport:48}, kandholi:{isbt:20, rail:17, airport:45}};
const EF = {auto:0.11, sedan:0.13, suv:0.18};
/* Road distance: UPES's published figures for campus to ISBT/station/airport, otherwise 1.3 × the straight line. */
function roadKm(x, y){
  const a = x.key, b = y.key, c = DIST[a] ? a : DIST[b] ? b : null, h = c === a ? b : a;
  if (c && h && DIST[c][h]) return DIST[c][h];
  return Math.max(1, Math.round(kmBetween(x, y) * 1.3));
}
function distOf(p){ return (p.from && p.to) ? roadKm(p.from, p.to) : 0; }
function co2For(p, n){ return Math.max(0, n-1) * distOf(p) * EF[p.cab]; }
function co2Full(p){ return co2For(p, CABS[p.cab].seats); }
function co2Now(p){ return co2For(p, p.members.length); }
function myCo2(p){ const n = p.members.length; return n>1 ? distOf(p)*EF[p.cab]*(1-1/n) : 0; }
function kg(x){ return (x<10 ? x.toFixed(1) : Math.round(x).toLocaleString("en-IN"))+" kg"; }
const COLORS = ["#E0E7FF","#FCE7F3","#DCFCE7","#FEF3C7","#E0F2FE","#EDE9FE"];  /* soft tints, dark initials (v35) */

const users = {
  u1:{name:"Aman K.", gender:"man", phone:"+91 98xxx x4521", share:true, hosted:3},
  u2:{name:"Riya S.", gender:"woman", phone:"+91 97xxx x1180", share:true, hosted:5},
  u3:{name:"Dev P.", gender:"man", phone:"+91 99xxx x3307", share:false, hosted:0},
  u4:{name:"Ishaan T.", gender:"man", phone:"+91 88xxx x9012", share:true, hosted:1},
  u5:{name:"Meher J.", gender:"woman", phone:"+91 70xxx x6645", share:true, hosted:2},
  u6:{name:"Kabir N.", gender:"man", phone:"+91 91xxx x2290", share:false, hosted:0},
  u7:{name:"Tanvi R.", gender:"woman", phone:"+91 96xxx x7731", share:true, hosted:4},
  u8:{name:"Nikhil A.", gender:"man", phone:"+91 93xxx x5502", share:true, hosted:2},
  u9:{name:"Sana V.", gender:"woman", phone:"+91 81xxx x4419", share:true, hosted:1},
  u10:{name:"Arjun B.", gender:"man", phone:"+91 95xxx x8863", share:false, hosted:0},
  u11:{name:"Pooja D.", gender:"woman", phone:"+91 79xxx x3346", share:true, hosted:3},
  u12:{name:"Zoya M.", gender:"woman", phone:"+91 90xxx x1209", share:true, hosted:0},
  u13:{name:"Rohan G.", gender:"man", phone:"+91 84xxx x6670", share:true, hosted:1},
  u14:{name:"Aditi P.", gender:"woman", phone:"+91 89xxx x0954", share:true, hosted:0}
};
let me = null;
function U(id){ return id==="me" ? me : users[id]; }
function nm(id){ if (id==="me") return "You"; const u = users[id]; return u ? u.name : "Someone"; }
function firstName(id){ return id==="me" ? (me ? me.name.split(" ")[0] : "You") : nm(id).split(" ")[0]; }
function initials(name){ const p = String(name).trim().split(/\s+/); return ((p[0]||"")[0]||"").toUpperCase() + ((p[1]||"")[0]||"").toUpperCase(); }
function colorFor(id){ let h=0; for (let i=0;i<id.length;i++) h=(h*31+id.charCodeAt(i))>>>0; return COLORS[h%COLORS.length]; }
function avatar(id, cls){ const u = U(id); const n = u ? u.name : "?"; return '<span class="avatar '+(cls||"")+'" style="background:'+colorFor(id==="me"?"me-x":id)+'" aria-hidden="true">'+esc(initials(n))+'</span>'; }

function roundUp10(ms){ const d = new Date(ms); d.setSeconds(0,0); d.setMinutes(Math.ceil(d.getMinutes()/10)*10); return d; }
const now0 = Date.now();
function inMin(m){ return roundUp10(now0 + m*MIN); }
let seq = 0;
function mk(p){
  const base = {id:"p"+(++seq), members:[p.host], bags:"one", fare:null, note:"", women:false, arrival:"", code:"", stops:[], messages:[], unread:0, shareMe:false, split:null, cancelled:false};
  Object.keys(p).forEach(function(k){ base[k] = p[k]; });
  if (!base.from){ const e = legacyEnds(base.dir, base.campus, base.hub); base.from = e[0]; base.to = e[1]; }
  if (!base.messages.length) base.messages.push({type:"sys", text:nm(base.host)+" started the pool.", at:new Date(base.time.getTime() - 26*3600000 > Date.now() ? Date.now()-3600000 : Math.min(Date.now()-3600000, base.time.getTime()-3600000))});
  return base;
}
function M(from, text, minsAgo){ return {type:"msg", from:from, text:text, at:new Date(now0 - minsAgo*MIN)}; }
function S(text, minsAgo, big){ return {type:"sys", text:text, at:new Date(now0 - minsAgo*MIN), big:!!big}; }

const pools = [
  mk({dir:"out", campus:"bidholi", hub:"isbt", time:inMin(95), cab:"auto", host:"u1", members:["u1"], fare:450, bags:"one", note:"Waiting near the main gate, will leave on time."}),
  mk({dir:"in", campus:"bidholi", hub:"airport", time:inMin(260), cab:"suv", host:"u2", members:["u2","u12","u14"], fare:1600, bags:"two", women:true, arrival:"Lands on flight 6E 2134", code:"6E2134",
      messages:[S("Riya S. started the pool.",300), S("Zoya M. joined the pool.",240), M("u12","Landing around the same time. Meet at the arrivals exit?",230), S("Aditi P. joined the pool.",120), M("u2","Yes, arrivals exit. I’ll book an Innova once we’re out.",110)]}),
  mk({dir:"out", campus:"kandholi", hub:"rail", time:inMin(410), cab:"sedan", host:"u3", members:["u3","u13"], fare:550, stops:["Prem Nagar"],
      messages:[S("Dev P. started the pool.",200), S("Rohan G. joined the pool.",90), M("u13","I’ll be at the Kandoli gate 10 minutes early.",85)]}),
  mk({dir:"in", campus:"kandholi", hub:"rail", time:inMin(620), cab:"sedan", host:"u4", members:["u4"], fare:550, bags:"two", arrival:"Arrives on train 12017", code:"12017"}),
  mk({dir:"in", campus:"kandholi", hub:"airport", time:inMin(250), cab:"sedan", host:"u13", members:["u13"], fare:1400, bags:"two", arrival:"Lands on flight 6E 2134", code:"6E2134"}),
  mk({dir:"out", campus:"bidholi", hub:"airport", time:inMin(900), cab:"sedan", host:"u5", members:["u5","u9","u11","u7"], fare:1500, bags:"two",
      messages:[S("Meher J. started the pool.",400), S("Sana V. joined the pool.",380), S("Pooja D. joined the pool.",300), S("Tanvi R. joined the pool.",200), S("Pool is full. Time to book the cab together!",200,true), M("u5","Booking a Dzire for all four of us now.",190)]}),
  mk({dir:"out", campus:"bidholi", hub:"rail", time:inMin(1300), cab:"auto", host:"u6", members:["u6"], fare:400, bags:"light"}),
  mk({dir:"in", campus:"bidholi", hub:"isbt", time:inMin(1700), cab:"sedan", host:"u7", members:["u7","u12"], fare:500, arrival:"Arrives on a Delhi bus"}),
  mk({dir:"out", campus:"bidholi", hub:"isbt", time:inMin(-130), cab:"sedan", host:"u8", members:["u8","u10","u13","u1"], fare:600}),
  mk({dir:"in", campus:"kandholi", hub:"airport", time:inMin(-320), cab:"sedan", host:"u9", members:["u9","u11","u14","u2"], fare:1500, women:true}),
  mk({dir:"out", campus:"bidholi", hub:"rail", time:inMin(-1500), cab:"auto", host:"u10", members:["u10","u3","u6"], fare:400}),
  mk({dir:"out", campus:"kandholi", hub:"isbt", time:inMin(-2900), cab:"suv", host:"u11", members:["u11","u2","u5","u7","u12","u14"], fare:900}),
  mk({from:spot("Prem Nagar"), to:spot("Clock Tower"), time:inMin(330), cab:"auto", host:"u14", members:["u14"], fare:180, bags:"light", note:"Shopping run to Paltan Bazaar, back by evening."}),
  mk({from:spot("Bidholi"), to:spot("Rishikesh"), time:inMin(1500), cab:"suv", host:"u8", members:["u8","u4","u6"], fare:2200, bags:"light", note:"Weekend trip. Leaving from the main gate."})
];

const activity = [
  {who:"u2", text:"started a pool from Jolly Grant Airport", at:new Date(now0-300*MIN)},
  {who:"u13", text:"joined a pool to the railway station", at:new Date(now0-90*MIN)},
  {who:"u7", text:"filled a pool to Jolly Grant Airport", at:new Date(now0-200*MIN)},
  {who:"u14", text:"joined a women-only pool", at:new Date(now0-120*MIN)},
  {who:"u1", text:"started a pool to ISBT Dehradun", at:new Date(now0-40*MIN)},
  {who:"u4", text:"is arriving on an overnight train", at:new Date(now0-25*MIN)}
];

const state = {
  womenMode:false, exploreChip:"all",
  find:{from:null, to:null, date:"", cab:"any", slot:"any", women:false, hidden:false, code:""},
  ridesTab:"active", boardPool:null, boardTab:"chat", profileTab:"prefs",
  notifs:[], blocked:[], typing:null, view:"explore", editingProfile:false
};
let startForm = {from:null, to:null, cab:"sedan", stops:[]};

