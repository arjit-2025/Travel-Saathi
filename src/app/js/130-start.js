/* ---------- Start ---------- */
/* The day and time stand at two hours from now until the student picks others, and move on when the page was left open (v57). For a
   return trip or another day nothing is filled in (startForm.ask): a time nobody chose would be posted by mistake. */
function startTime(){
  const d = $("#sDate"), t = $("#sTime"), stale = d.value+" "+t.value === startForm.auto && readStart().time - Date.now() < 30*MIN;
  if (startForm.ask || d.value && !stale) return;
  const at = new Date(Date.now()+2*3600000); at.setMinutes(Math.ceil(at.getMinutes()/10)*10,0,0);
  d.value = isoDate(at); t.value = fmt24(at); startForm.auto = d.value+" "+t.value;
}
/* Opens the form with a trip filled in: the one just searched for, a full pool's, or the way back (v57). */
function startFrom(t){
  ["from", "to"].forEach(k => { if (t[k]) startForm[k] = Object.assign({}, t[k]); });
  if (CABS[t.cab]) startForm.cab = t.cab;
  if (t.date && t.date !== dayIso(0) || t.ask){ startForm.ask = true; $("#sDate").value = t.date || ""; $("#sTime").value = t.time || ""; }
  if (t.stops) startForm.stops = t.stops.slice(0, 3);
  if (t.women && canWomen()) $("#sWomen").checked = true;
  if (t.code) $("#sTrip").value = String(t.code).trim().toUpperCase().slice(0, 20);
  formOk($("#startForm")); syncPickers(); go("start"); setTimeout(() => startMap(true), 80);
}
/* What's in the form, for a page that the phone closes meanwhile. */
const START_FIELDS = ["#sDate","#sTime","#sFare","#sBags","#sNote","#sTrip"];
function keepStart(){
  const f = startForm, words = START_FIELDS.map(s => $(s).value);
  tabKeep("ts-start", f.from || f.to || f.stops.length || words[2] || words[4] || words[5] ? {from:f.from, to:f.to, cab:f.cab, stops:f.stops, ask:!!f.ask, auto:f.auto || "", words:words, women:$("#sWomen").checked} : null);
}
function startKept(){
  const k = tabKept("ts-start"); if (!k || !Array.isArray(k.words)) return;
  Object.assign(startForm, {from:k.from, to:k.to, cab:CABS[k.cab] ? k.cab : "sedan", stops:k.stops || [], ask:k.ask, auto:k.auto});
  ["from", "to"].forEach(e => { if (startForm[e]) startForm[e].locating = false; });
  START_FIELDS.forEach((s, i) => { $(s).value = k.words[i] || $(s).value; }); $("#sWomen").checked = !!k.women;
}
function renderStart(){
  if (PICK.sFrom){ PICK.sFrom.sync(); PICK.sTo.sync(); }
  [["from","#sFromAddr","sFrom"],["to","#sToAddr","sTo"]].forEach(x => {
    const pl = startForm[x[0]], el = $(x[1]), typing = !pl && !!PICK[x[2]] && PICK[x[2]].mode() === "typing";
    el.classList.toggle("pp-warn", typing);
    el.textContent = pl ? (pl.locating ? "Finding the address of the new spot…" : (pl.moved ? "Pin moved on the map. " : "") + (pl.addr || "")) : typing ? "Pick a place from the list to use it." : "";
  });
  startTime(); $("#sDate").min = dayIso(0);
  paint($("#sCab"), Object.keys(CABS).map(k => '<button type="button" class="cab-opt" role="radio" data-cabopt="'+k+'">'+ic("car",20)+'<b>'+CABS[k].name+'</b><small>'+CABS[k].seats+' seats<span>, '+CABS[k].eg+'</span></small></button>').join(""));
  $$("#sCab [data-cabopt]").forEach(b => { const on = startForm.cab === b.dataset.cabopt; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
  paint($("#sStops"), startForm.stops.map((s,i) => '<span class="stop-chip">'+esc(s)+'<button type="button" data-stop="'+i+'" aria-label="Remove stop '+esc(s)+'">'+ic("x",13)+'</button></span>').join(""));
  renderStartHint();
  paint($("#sShareBox"), shareSwitch("sShare"));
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
    women:$("#sWomen").checked, share:shareChosen("sShare"), stops:startForm.stops.slice(), arrival: trip ? "Travelling on "+trip.toUpperCase() : "", code: trip ? normCode(trip) : ""};
}
function renderPreview(){
  const d = readStart();
  const tm = $("#sTripMatch"), hits = (d.code && d.code.length>=3) ? openPools().filter(x => x.code===d.code) : [];
  if (hits.length){ tm.hidden = false; paint(tm, "<b>"+hits.length+(hits.length===1?" pool is":" pools are")+" already on "+esc($("#sTrip").value.trim().toUpperCase())+".</b> Join instead of starting a new one? <button class=\"link-btn\" type=\"button\" data-act=\"seeCode\">See "+(hits.length===1?"it":"them")+"</button>"); } else tm.hidden = true;
  ["#sDate", "#sTime"].forEach(s => { $(s).closest(".field").classList.toggle("ask", !$(s).value); });   // phones leave an empty date or time box blank
  // the button says which day, so that nobody posts tomorrow's ride for today (v57)
  paint($('#startForm button[type="submit"]'), ic("spark",16)+(d.time && d.time > Date.now() ? "Publish for "+dayWords(d.time)+", "+fmt12(d.time) : "Publish pool"));
  keepStart(); checkWaiting(d);
  const both = d.from && d.to, seen = both && d.time;
  $(".preview").classList.toggle("none", !seen);   // on phones it shows once there is something to see
  if (!seen){ paint($("#startPreview"), both ? emptyState("Pick a day and time","Then you see here how your pool looks to others.","") : emptyState("Pick a pickup and drop-off","Search an address, or pick a common place from the list.","")); return; }
  const p = {id:"preview", host: me?"me":"u0", members:[me?"me":"u0"], from:d.from, to:d.to, time:d.time, cab:d.cab, fare:d.fare, bags:d.bags, note:d.note, women:d.women, stops:d.stops, arrival:d.arrival};
  if (!me) users.u0 = users.u0 || {name:"You", gender:"other", hosted:0};
  paintList($("#startPreview"), [{key:"preview", html:poolCard(p, {preview:true})}]);
}
const placesOk = () => { fieldOk($("#sFrom")); fieldOk($("#sTo")); };
$("#sSwap").addEventListener("click", () => { const t = startForm.from; startForm.from = startForm.to; startForm.to = t; placesOk(); syncPickers(); renderStart(); });
PICK.sFrom = picker($("#sFrom"), {get:() => startForm.from, set:pl => { startForm.from = pl; placesOk(); renderStart(); if (pl) startMap(true); }});
PICK.sTo = picker($("#sTo"), {get:() => startForm.to, set:pl => { startForm.to = pl; placesOk(); renderStart(); if (pl) startMap(true); }});
PICK.fFrom = picker($("#fFrom"), {get:() => state.find.from, set:pl => { state.find.from = pl; renderFind(); }});
PICK.fTo = picker($("#fTo"), {get:() => state.find.to, set:pl => { state.find.to = pl; renderFind(); }});
$("#sCab").addEventListener("click", e => { const b = e.target.closest("[data-cabopt]"); if (b){ startForm.cab = b.dataset.cabopt; renderStart(); } });
$("#sStopAdd").addEventListener("click", addStop);
$("#sStop").addEventListener("keydown", e => { if (e.key==="Enter"){ e.preventDefault(); addStop(); } });
function addStop(){ const v = $("#sStop").value.trim(); if (!v) return; if (startForm.stops.length>=3){ toast("You can add up to 3 stops."); return; } startForm.stops.push(v); $("#sStop").value=""; renderStart(); }
$("#sStops").addEventListener("click", e => { const b = e.target.closest("[data-stop]"); if (b){ startForm.stops.splice(+b.dataset.stop,1); renderStart(); } });
["#sDate","#sTime","#sFare","#sBags","#sNote","#sWomen","#sTrip"].forEach(s => { $(s).addEventListener("input", renderPreview); $(s).addEventListener("change", renderPreview); });
$("#startForm").addEventListener("submit", function(e){
  e.preventDefault();
  if ($("#sStop").value.trim() && startForm.stops.length < 3) addStop();   // typed, but "Add" wasn't tapped
  if (startReady()) requireSignIn(publishPool, {say:"Sign in with your UPES email, and your pool goes on the board.", then:"publish"});
});
function clearStartForm(){
  $("#startForm").reset(); $("#sDate").value = ""; Object.assign(startForm, {from:null, to:null, stops:[], ask:false, auto:""});
  $("#startErr").hidden = true; formOk($("#startForm")); syncPickers(); tabKeep("ts-start", null);
}
/* Something the server or the whole form is about stands by the button. */
function startFail(text){ const er = $("#startErr"); er.textContent = text; er.hidden = false; er.scrollIntoView({behavior:reduce?"auto":"smooth", block:"center"}); }
/* Is the form complete? Checked before a visitor is asked to sign in, too: nobody should sign in only to read that the time is missing. */
function startReady(){
  const d = readStart(), bad = (text, at) => { fieldError($(at), text); return false; };
  $("#startErr").hidden = true; formOk($("#startForm"));
  if (!d.from) return bad("Pick where you start from the list.", "#sFrom");
  if (!d.to) return bad("Pick where you’re going from the list.", "#sTo");
  if (d.from.locating || d.to.locating){ startFail("One moment: still finding the address of the spot you moved the pin to."); return false; }
  if (kmBetween(d.from, d.to) < 0.3) return bad("That’s the same place as the pickup. Pick another one.", "#sTo");
  if (!$("#sDate").value) return bad("Pick the day.", "#sDate");
  if (!d.time || isNaN(d.time.getTime())) return bad("Pick the time you leave.", "#sTime");
  if (d.time.getTime() <= Date.now()) return bad("That time has passed. Pick a later one.", $("#sDate").value < dayIso(0) ? "#sDate" : "#sTime");
  if (d.fare > 100000) return bad("That’s more than a cab costs. Enter the fare for the whole cab.", "#sFare");
  if (me && d.women && !canWomen()) return bad("Set your gender to Woman in Profile to host a women-only pool.", "#sWomen");
  return true;
}
function publishPool(){
  if (!startReady()) return;
  const d = readStart(), fail = startFail;
  if (LIVE.on){ livePublish(d, fail); return; }
  const p = mk(Object.assign(d, {host:"me", members:["me"], shareMe:d.share, messages:[{type:"sys", text:"You started this pool. Share it to fill seats faster.", at:new Date()}]}));
  pools.push(p);
  clearStartForm();
  state.boardPool = p.id; offerReturn(p);
  go("board");
  setTimeout(() => sharePool(p, {fresh:true}), 450);
  simulateJoin(p);
}

