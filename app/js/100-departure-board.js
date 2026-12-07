/* ---------- Departure board ---------- */
let boardMode = "route", boardReady = false;
const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function boardData(){
  return openPools().slice(0,5).map(p => {
    const e = ends(p), f = free(p), mins = (p.time.getTime()-Date.now())/MIN;
    let status, cls = "";
    if (poolStatus(p)==="full"){ status = "FULL"; cls = "dim"; } else if (mins <= timing("boardingMinutes")){ status = "BOARDING"; cls = "hot"; } else status = f+(f===1?" SEAT":" SEATS");
    return {time:fmt24(p.time), en:shortName(e[0])+" → "+shortName(e[1]), co2:"SAVES "+(co2Full(p)<10?co2Full(p).toFixed(1):Math.round(co2Full(p)))+"KG CO2", status:status, cls:cls};
  });
}
function scramble(el, text, dur){
  return new Promise(res => {
    if (reduce){ el.textContent = text; return res(); }
    const start = performance.now(); let last = 0;
    function frame(t){
      const prog = Math.min(1,(t-start)/dur);
      if (t-last > 45 || prog===1){
        last = t; const settled = Math.floor(prog*text.length); let s = "";
        for (let i=0;i<text.length;i++){ const ch = text.charAt(i); s += (i<settled || ch===" " || ch===":" || ch==="→") ? ch : CHARS.charAt(Math.floor(Math.random()*CHARS.length)); }
        el.textContent = s;
      }
      if (prog<1) requestAnimationFrame(frame); else { el.textContent = text; res(); }
    }
    requestAnimationFrame(frame);
  });
}
function flip(el, text, lang){
  if (el.textContent===text && (el.getAttribute("lang")||"en")===(lang||"en")) return Promise.resolve();
  if (reduce || !el.animate){ el.textContent = text; if (lang) el.setAttribute("lang", lang); return Promise.resolve(); }
  const a = el.animate([{transform:"perspective(400px) rotateX(0deg)"},{transform:"perspective(400px) rotateX(-90deg)"}],{duration:140, easing:"ease-in", fill:"forwards"});
  return a.finished.then(() => { el.textContent = text; if (lang) el.setAttribute("lang", lang);
    const b = el.animate([{transform:"perspective(400px) rotateX(90deg)"},{transform:"perspective(400px) rotateX(0deg)"}],{duration:170, easing:"ease-out"}); a.cancel(); return b.finished; });
}
function ensureRows(n){
  const box = $("#boardRows");
  while (box.children.length < n){ const row = document.createElement("div"); row.className = "board-grid"; row.style.marginBottom = "6px"; row.innerHTML = '<span class="flap"></span><span class="flap"></span><span class="flap"></span>'; box.appendChild(row); }
  while (box.children.length > n) box.removeChild(box.lastChild);
  return Array.from(box.children);
}
function renderDeparture(intro){
  const data = boardData(); const rows = ensureRows(Math.max(data.length,1));
  const n = openPools().length; $("#boardCount").textContent = n+" open "+(n===1?"pool":"pools");
  if (!data.length){ const c = rows[0].children; c[0].textContent="--:--"; c[1].textContent="NO POOLS YET"; c[2].textContent=""; return Promise.resolve(); }
  return Promise.all(data.map((d,i) => new Promise(res => {
    const c = rows[i].children;
    setTimeout(() => {
      c[2].classList.remove("dim","hot"); if (d.cls) c[2].classList.add(d.cls);
      if (intro){ Promise.all([scramble(c[0],d.time,420), scramble(c[1],d.en,640), scramble(c[2],d.status,520)]).then(res); }
      else Promise.all([flip(c[0],d.time), flip(c[1], boardMode==="co2"?d.co2:d.en), flip(c[2],d.status)]).then(res);
    }, (intro?160:70)*i);
  })));
}
function alternateBoard(){
  if (state.view !== "explore" || document.hidden) return;
  const data = boardData(); boardMode = boardMode==="route" ? "co2" : "route";
  const rows = Array.from($("#boardRows").children);
  data.forEach((d,i) => { if (rows[i]) setTimeout(() => flip(rows[i].children[1], boardMode==="co2"?d.co2:d.en), 80*i); });
}

/* ---------- Scene (time of day) ---------- */
function paintScene(){
  const h = new Date().getHours();
  let top, bot, orb, stars;
  if (h>=6 && h<10){ top="#E0745E"; bot="#F4C989"; orb="#FFF1D6"; stars=0; }
  else if (h>=10 && h<16){ top="#8FB0FF"; bot="#F2E6D6"; orb="#FFF6E2"; stars=0; }
  else if (h>=16 && h<19){ top="#B9503B"; bot="#F4B13B"; orb="#FBE3B0"; stars=.35; }
  else { top="#050C33"; bot="#2A49E0"; orb="#F2E6D6"; stars=1; }
  $("#skyTop").setAttribute("stop-color", top); $("#skyBot").setAttribute("stop-color", bot);
  $("#orb").setAttribute("fill", orb); $("#stars").setAttribute("opacity", stars);
}

