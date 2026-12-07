/* ---------- Start ---------- */
function renderStart(){
  if (PICK.sFrom){ PICK.sFrom.sync(); PICK.sTo.sync(); }
  [["from","#sFromAddr","sFrom"],["to","#sToAddr","sTo"]].forEach(x => {
    const pl = startForm[x[0]], el = $(x[1]), typing = !pl && !!PICK[x[2]] && PICK[x[2]].mode() === "typing";
    el.classList.toggle("pp-warn", typing);
    el.textContent = pl ? (pl.locating ? "Finding the address of the new spot…" : (pl.moved ? "Pin moved on the map. " : "") + (pl.addr || "")) : typing ? "Pick a place from the list to use it." : "";
  });
  if (!$("#sDate").value){ const t = new Date(Date.now()+2*3600000); t.setMinutes(Math.ceil(t.getMinutes()/10)*10,0,0); $("#sDate").value = isoDate(t); $("#sTime").value = fmt24(t); }
  $("#sCab").innerHTML = Object.keys(CABS).map(k => '<button type="button" class="cab-opt" role="radio" aria-checked="'+(startForm.cab===k)+'" data-cabopt="'+k+'">'+ic("car",20)+'<b>'+CABS[k].name+'</b><small>'+CABS[k].seats+' seats, '+CABS[k].eg+'</small></button>').join("");
  $("#sStops").innerHTML = startForm.stops.map((s,i) => '<span class="stop-chip">'+esc(s)+'<button type="button" data-stop="'+i+'" aria-label="Remove stop '+esc(s)+'">'+ic("x",13)+'</button></span>').join("");
  renderStartHint();
  const w = $("#sWomen"); w.disabled = !!me && !canWomen(); if (w.disabled) w.checked = false;
  renderPreview();
  startMap(false);
}
function readStart(){
  const dv = $("#sDate").value, tv = $("#sTime").value;
  let when = null;
  if (dv && tv){ const d = dv.split("-"), t = tv.split(":"); when = new Date(+d[0], +d[1]-1, +d[2], +t[0], +t[1]); }
  const trip = $("#sTrip").value.trim();
  return {from:startForm.from, to:startForm.to, time:when, cab:startForm.cab,
    fare: +$("#sFare").value>0 ? +$("#sFare").value : null, bags:$("#sBags").value, note:$("#sNote").value.trim(),
    women:$("#sWomen").checked, stops:startForm.stops.slice(), arrival: trip ? "Travelling on "+trip.toUpperCase() : "", code: trip ? normCode(trip) : ""};
}
function renderPreview(){
  const d = readStart();
  const tm = $("#sTripMatch"), hits = (d.code && d.code.length>=3) ? openPools().filter(x => x.code===d.code) : [];
  if (hits.length){ tm.hidden = false; tm.innerHTML = "<b>"+hits.length+(hits.length===1?" pool is":" pools are")+" already on "+esc($("#sTrip").value.trim().toUpperCase())+".</b> Join instead of starting a new one? <button class=\"link-btn\" type=\"button\" data-act=\"seeCode\">See "+(hits.length===1?"it":"them")+"</button>"; } else tm.hidden = true;
  if (!d.from || !d.to){ $("#startPreview").innerHTML = emptyState("pin","Pick a pickup and drop-off","Search an address, or pick a common place from the list.",""); return; }
  const p = {id:"preview", host: me?"me":"u0", members:[me?"me":"u0"], from:d.from, to:d.to, time:d.time||new Date(Date.now()+7200000), cab:d.cab, fare:d.fare, bags:d.bags, note:d.note, women:d.women, stops:d.stops, arrival:d.arrival};
  if (!me) users.u0 = users.u0 || {name:"You", gender:"other", hosted:0};
  $("#startPreview").innerHTML = poolCard(p, {preview:true});
}
$("#sSwap").addEventListener("click", () => { const t = startForm.from; startForm.from = startForm.to; startForm.to = t; syncPickers(); renderStart(); });
PICK.sFrom = picker($("#sFrom"), {get:() => startForm.from, set:pl => { startForm.from = pl; renderStart(); if (pl) startMap(true); }});
PICK.sTo = picker($("#sTo"), {get:() => startForm.to, set:pl => { startForm.to = pl; renderStart(); if (pl) startMap(true); }});
PICK.fFrom = picker($("#fFrom"), {get:() => state.find.from, set:pl => { state.find.from = pl; renderFind(); if (pl && state.find.to) animateRoute(); }});
PICK.fTo = picker($("#fTo"), {get:() => state.find.to, set:pl => { state.find.to = pl; renderFind(); if (pl && state.find.from) animateRoute(); }});
$("#sCab").addEventListener("click", e => { const b = e.target.closest("[data-cabopt]"); if (b){ startForm.cab = b.dataset.cabopt; renderStart(); } });
$("#sStopAdd").addEventListener("click", addStop);
$("#sStop").addEventListener("keydown", e => { if (e.key==="Enter"){ e.preventDefault(); addStop(); } });
function addStop(){ const v = $("#sStop").value.trim(); if (!v) return; if (startForm.stops.length>=3){ toast("You can add up to 3 stops."); return; } startForm.stops.push(v); $("#sStop").value=""; renderStart(); }
$("#sStops").addEventListener("click", e => { const b = e.target.closest("[data-stop]"); if (b){ startForm.stops.splice(+b.dataset.stop,1); renderStart(); } });
["#sDate","#sTime","#sFare","#sBags","#sNote","#sWomen","#sTrip"].forEach(s => { $(s).addEventListener("input", renderPreview); $(s).addEventListener("change", renderPreview); });
$("#startForm").addEventListener("submit", function(e){
  e.preventDefault();
  requireSignIn(publishPool);
});
function publishPool(){
  const err = $("#startErr"); const d = readStart();
  const fail = m => { err.textContent = m; err.hidden = false; err.scrollIntoView({behavior:reduce?"auto":"smooth", block:"center"}); };
  if (!d.from) return fail("Pick the pickup from the address list.");
  if (!d.to) return fail("Pick the drop-off from the address list.");
  if (d.from.locating || d.to.locating) return fail("One moment: still finding the address of the spot you moved the pin to.");
  if (kmBetween(d.from, d.to) < 0.3) return fail("The pickup and drop-off are the same place. Pick two different spots.");
  if (!d.time || isNaN(d.time.getTime())) return fail("Pick a date and time for the trip.");
  if (d.time.getTime() <= Date.now()) return fail("Pick a time later than now.");
  if (d.women && !canWomen()) return fail("Set your gender to Woman in Profile to host a women-only pool.");
  err.hidden = true;
  if (LIVE.on){ livePublish(d, fail); return; }
  const p = mk(Object.assign(d, {host:"me", members:["me"], shareMe:!!me.shareDefault, messages:[{type:"sys", text:"You started this pool. Share it to fill seats faster.", at:new Date()}]}));
  pools.push(p);
  activity.push({who:"me", text:"started a pool to "+ends(p)[1].name, at:new Date()});
  $("#startForm").reset(); $("#sDate").value = ""; startForm.stops = []; startForm.from = null; startForm.to = null; syncPickers();
  state.boardPool = p.id;
  go("board");
  setTimeout(() => sharePool(p, {fresh:true}), 450);
  offerReturn(p);
  simulateJoin(p);
}

