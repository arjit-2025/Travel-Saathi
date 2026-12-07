/* ---------- Find ---------- */
function chipRow(id, opts, cur, key){
  $(id).innerHTML = opts.map(o => '<button class="chip" type="button" data-'+key+'="'+o[0]+'" aria-pressed="'+(cur===o[0])+'">'+o[1]+'</button>').join("");
}
function mapsUrl(a, b){ const pt = x => encodeURIComponent((+x.lat).toFixed(6)+","+(+x.lng).toFixed(6)); return "https://www.google.com/maps/dir/?api=1&origin="+pt(a)+"&destination="+pt(b)+"&travelmode=driving"; }
function renderFind(){
  const F = state.find;
  if (PICK.fFrom){ PICK.fFrom.sync(); PICK.fTo.sync(); }
  $("#fDate").value = F.date;
  chipRow("#fCab", [["any","All cabs"],["auto","Auto, 3 seats"],["sedan","Sedan, 4 seats"],["suv","SUV, 6 seats"]], F.cab, "cab");
  chipRow("#fSlot", [["any","Any time"],["morning","Morning"],["afternoon","Afternoon"],["evening","Evening"],["night","Night, 12–6 am"]], F.slot, "slot");
  $("#fWomen").setAttribute("aria-pressed", String(F.women));
  const fc = $("#fCode"); if (document.activeElement!==fc) fc.value = F.code; $("#fCodeClear").hidden = !F.code;
  // route viz
  const hasRoute = !!F.from && !!F.to && kmBetween(F.from, F.to) >= 0.3;
  $("#rvTitle").textContent = hasRoute ? F.from.name+" → "+F.to.name : "Choose a route";
  $("#rvSub").textContent = hasRoute ? "Roughly "+roadKm(F.from, F.to)+" km by road. Showing pools that start and end within "+timing("matchKm")+" km of these places." : "Pick a From and To to preview the trip.";
  $("#rvFromT").textContent = F.from ? clip(F.from.name, 24) : "From";
  $("#rvToT").textContent = F.to ? clip(F.to.name, 24) : "To";
  const maps = $("#rvMaps");
  if (hasRoute){ maps.href = mapsUrl(F.from, F.to); maps.classList.remove("is-disabled"); maps.removeAttribute("aria-disabled"); }
  else { maps.removeAttribute("href"); maps.classList.add("is-disabled"); maps.setAttribute("aria-disabled","true"); }
  $("#rvSvg").style.display = F.hidden ? "none" : "";
  $("#rvToggle").textContent = F.hidden ? "Show preview" : "Hide preview";
  // results
  let list = openPools().filter(p => {
    const e = ends(p);
    if (!routeMatches(p, F.from, F.to)) return false;
    if (F.date && isoDate(p.time)!==F.date) return false;
    if (F.cab!=="any" && p.cab!==F.cab) return false;
    if (F.slot!=="any" && slotOf(p.time)!==F.slot) return false;
    if (F.women && !p.women) return false;
    if (F.code && (!p.code || p.code.indexOf(normCode(F.code))<0)) return false;
    return true;
  });
  $("#findCount").textContent = "Available pools ("+list.length+")";
  $("#findSub").textContent = (!F.from&&!F.to&&!F.date) ? "Showing all open pools." : "Matching your places and date.";
  $("#findGrid").innerHTML = list.length ? list.map((p,i)=>poolCard(p,{i:i})).join("") :
    '<div style="grid-column:1/-1">'+emptyState("alert","No matching pools for this route yet","Be the student who starts this pool, and others heading the same way will join you. Or get an alert when one is posted.",'<button class="btn btn-primary btn-sm" type="button" data-act="startFromFind">Start this pool now</button><button class="btn btn-ghost btn-sm" type="button" data-act="notify">Get notified</button>')+'</div>';
}
function animateRoute(){
  if (state.view!=="find" || state.find.hidden) return;
  const line = $("#rvLine"); line.classList.remove("draw"); void line.getBoundingClientRect(); line.classList.add("draw");
  const anim = $("#rvAnim"); if (!reduce && anim && anim.beginElement){ $("#rvCab").setAttribute("opacity","1"); try { anim.beginElement(); } catch(err){} }
}
$("#fDate").addEventListener("change", e => { state.find.date = e.target.value; renderFind(); });
$("#fSwap").addEventListener("click", () => { const F = state.find; const t = F.from; F.from = F.to; F.to = t; syncPickers(); renderFind(); animateRoute(); });
$$(".date-chips button").forEach(b => b.addEventListener("click", () => { state.find.date = b.dataset.d==="" ? "" : isoDate(new Date(Date.now()+(+b.dataset.d)*86400000)); renderFind(); }));
$("#fSearch").addEventListener("click", () => {
  const F = state.find;
  if (F.from && F.to && kmBetween(F.from, F.to) < 0.3){ toast("Pick different places for From and To."); return; }
  renderFind(); animateRoute();
  $("#findCount").scrollIntoView({behavior: reduce?"auto":"smooth", block:"start"});
});
$("#fCab").addEventListener("click", e => { const b = e.target.closest("[data-cab]"); if (b){ state.find.cab = b.dataset.cab; renderFind(); } });
$("#fSlot").addEventListener("click", e => { const b = e.target.closest("[data-slot]"); if (b){ state.find.slot = b.dataset.slot; renderFind(); } });
$("#fWomen").addEventListener("click", () => { state.find.women = !state.find.women; renderFind(); });
$("#fCode").addEventListener("input", e => { state.find.code = e.target.value; renderFind(); });
$("#fCodeClear").addEventListener("click", () => { state.find.code = ""; renderFind(); });
$("#rvToggle").addEventListener("click", () => { state.find.hidden = !state.find.hidden; renderFind(); });
$("#rvMaps").addEventListener("click", e => { if (!$("#rvMaps").getAttribute("href")){ e.preventDefault(); toast("Pick a From and To first."); } });

