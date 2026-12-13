/* ---------- Find ---------- */
/* A compact Search page (v40): From and To in one box, the day as two chips, filters in slim rows,
   and the results straight below. Results update as you type, so there is no Search button. */
function chipRow(id, opts, cur, key){
  $(id).innerHTML = opts.map(o => '<button class="chip" type="button" data-'+key+'="'+o[0]+'" aria-pressed="'+(cur===o[0])+'">'+o[1]+'</button>').join("");
}
function dayIso(n){ return isoDate(new Date(Date.now() + n*86400000)); }
function renderFind(){
  const F = state.find;
  if (PICK.fFrom){ PICK.fFrom.sync(); PICK.fTo.sync(); }
  $("#fDate").value = F.date;
  $$(".date-chips button").forEach(b => b.setAttribute("aria-pressed", String(F.date === dayIso(+b.dataset.d))));
  chipRow("#fCab", [["any","All cabs"],["auto","Auto, 3 seats"],["sedan","Sedan, 4 seats"],["suv","SUV, 6 seats"]], F.cab, "cab");
  chipRow("#fSlot", [["any","Any time"],["morning","Morning"],["afternoon","Afternoon"],["evening","Evening"],["night","Night, 12–6 am"]], F.slot, "slot");
  $("#fWomen").setAttribute("aria-pressed", String(F.women));
  const fc = $("#fCode"); if (document.activeElement!==fc) fc.value = F.code; $("#fCodeClear").hidden = !F.code;
  const samePlace = !!F.from && !!F.to && kmBetween(F.from, F.to) < 0.3;
  // train and flight numbers are for signed-in students only (v44, update 14)
  const needSignIn = !!F.code && !me;
  let list = (samePlace || needSignIn) ? [] : openPools().filter(p => {
    if (!routeMatches(p, F.from, F.to)) return false;
    if (F.date && isoDate(p.time)!==F.date) return false;
    if (F.cab!=="any" && p.cab!==F.cab) return false;
    if (F.slot!=="any" && slotOf(p.time)!==F.slot) return false;
    if (F.women && !p.women) return false;
    if (F.code && (!p.code || p.code.indexOf(normCode(F.code))<0)) return false;
    return true;
  });
  $("#findCount").textContent = "Available pools ("+list.length+")";
  $("#findSub").textContent = samePlace ? "Pick two different places for From and To." : needSignIn ? "Train and flight numbers show after you sign in." : (!F.from&&!F.to&&!F.date) ? "Showing all open pools." : "Matching your places and date.";
  $("#findGrid").innerHTML = list.length ? list.map((p,i)=>poolCard(p,{i:i})).join("") :
    needSignIn ? '<div style="grid-column:1/-1">'+emptyState("lock","Sign in to search by train or flight","Only signed-in UPES students can see which train or flight a pool is taking.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin">Sign in</button>')+'</div>' :
    '<div style="grid-column:1/-1">'+emptyState("alert","No matching pools for this route yet","Be the student who starts this pool, and others heading the same way will join you. Or get an alert when one is posted.",'<button class="btn btn-primary btn-sm" type="button" data-act="startFromFind">Start this pool now</button><button class="btn btn-ghost btn-sm" type="button" data-act="notify">Get notified</button>')+'</div>';
}
$("#fDate").addEventListener("change", e => { state.find.date = e.target.value; renderFind(); });
$("#fSwap").addEventListener("click", () => { const F = state.find; const t = F.from; F.from = F.to; F.to = t; syncPickers(); renderFind(); });
// Today and Tomorrow: tap again to go back to any day
$$(".date-chips button").forEach(b => b.addEventListener("click", () => { const d = dayIso(+b.dataset.d); state.find.date = state.find.date === d ? "" : d; renderFind(); }));
$("#fCab").addEventListener("click", e => { const b = e.target.closest("[data-cab]"); if (b){ state.find.cab = b.dataset.cab; renderFind(); } });
$("#fSlot").addEventListener("click", e => { const b = e.target.closest("[data-slot]"); if (b){ state.find.slot = b.dataset.slot; renderFind(); } });
$("#fWomen").addEventListener("click", () => { state.find.women = !state.find.women; renderFind(); });
$("#fCode").addEventListener("input", e => { state.find.code = e.target.value; renderFind(); });
$("#fCodeClear").addEventListener("click", () => { state.find.code = ""; renderFind(); });
