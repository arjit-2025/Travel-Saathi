/* ---------- Find ---------- */
/* A compact Search page (v40): From and To in one box, the day as two chips, filters in slim rows,
   and the results straight below. Results update as you type, so there is no Search button.
   v46: no time-of-day filter (Get notified still asks for a time), and the line under "Available pools" only shows
   a warning, never a routine "Showing all open pools".
   v48: the date box shows "Pick a date" or the chosen day in our own words (phones show an empty date box as blank),
   with a small × to go back to any day. */
const CAB_CHIPS = [["any","All cabs"],["auto","Auto, 3 seats"],["sedan","Sedan, 4 seats"],["suv","SUV, 6 seats"]];
function dayIso(n){ return isoDate(new Date(Date.now() + n*86400000)); }
function renderFind(){
  const F = state.find;
  if (PICK.fFrom){ PICK.fFrom.sync(); PICK.fTo.sync(); }
  // the date box shows our own words, because phones leave an empty date box blank (v48)
  const fd = $("#fDate"); if (fd.value !== F.date) fd.value = F.date; fd.min = dayIso(0);
  $$(".date-chips button").forEach(b => b.setAttribute("aria-pressed", String(F.date === dayIso(+b.dataset.d))));
  const other = !!F.date && F.date !== dayIso(0) && F.date !== dayIso(1), ymd = F.date.split("-");
  $("#fDateTxt").textContent = other ? fullDay(new Date(+ymd[0], +ymd[1]-1, +ymd[2])) : "Pick a date";
  $("#fDatePick").classList.toggle("on", other); $("#fDateClear").hidden = !other;
  paint($("#fCab"), CAB_CHIPS.map(o => '<button class="chip" type="button" data-cab="'+o[0]+'">'+o[1]+'</button>').join(""));
  $$("#fCab [data-cab]").forEach(b => b.setAttribute("aria-pressed", String(F.cab === b.dataset.cab)));
  $("#fWomen").setAttribute("aria-pressed", String(F.women));
  const fc = $("#fCode"); if (document.activeElement!==fc) fc.value = F.code; $("#fCodeClear").hidden = !F.code;
  const samePlace = !!F.from && !!F.to && kmBetween(F.from, F.to) < 0.3;
  // train and flight numbers are for signed-in students only (v44, update 14)
  const needSignIn = !!F.code && !me, womenSignIn = F.women && !me;   // women-only pools too (v55, update 18)
  let list = (samePlace || needSignIn || womenSignIn) ? [] : openPools().filter(p => {
    if (!routeMatches(p, F.from, F.to)) return false;
    if (F.date && isoDate(p.time)!==F.date) return false;
    if (F.cab!=="any" && p.cab!==F.cab) return false;
    if (F.women && !p.women) return false;
    if (F.code && (!p.code || p.code.indexOf(normCode(F.code))<0)) return false;
    return true;
  });
  const waiting = !!notYet(), bare = !waiting && !openPools(true).length && !F.code && F.cab === "any" && !F.women;
  womenNote($("#findMode")); $(".filter-bar").hidden = bare;   // an empty board needs no filters
  $("#findCount").textContent = "Available pools" + (waiting ? "" : " ("+list.length+")");
  const sub = samePlace ? "Pick two different places for From and To." : needSignIn ? "Train and flight numbers show after you sign in." : womenSignIn ? "Women-only pools show after you sign in." : boardAsOf();
  $("#findSub").textContent = sub; $("#findSub").hidden = waiting || !sub;
  const signInBtn = '<button class="btn btn-primary btn-sm" type="button" data-act="signin" data-say="'+(womenSignIn ? SAY_WOMEN.say : "Sign in with your UPES email to search by train or flight number.")+'">Sign in</button>';
  paintPools($("#findGrid"), list,
    needSignIn ? emptyState("Sign in to search by train or flight","Only signed-in UPES students can see which train or flight a pool is taking.",signInBtn) :
    womenSignIn ? emptyState("Sign in to see women-only pools","Only signed-in women students can see them.",signInBtn) :
    state.womenMode && !F.from && !F.to && !F.date ? noWomenPools() :
    bare && !F.from && !F.to && !F.date ? emptyState("No pools right now","Nobody has posted a trip yet. Start one in under a minute, or get told when someone does.",'<a class="btn btn-primary btn-sm" href="#start">Start a pool</a><button class="btn btn-ghost btn-sm" type="button" data-act="notify">Get notified</button>') :
    emptyState("No matching pools for this route yet","Be the student who starts this pool, and others heading the same way will join you. Or get an alert when one is posted.",'<button class="btn btn-primary btn-sm" type="button" data-act="startFromFind">Start this pool now</button><button class="btn btn-ghost btn-sm" type="button" data-act="notify">Get notified</button>'));
}
["input","change"].forEach(ev => $("#fDate").addEventListener(ev, e => { if (state.find.date !== e.target.value){ state.find.date = e.target.value; renderFind(); } }));
// laptops: a click anywhere on the date box opens the calendar (phones open it on their own; a preview frame may refuse)
$("#fDate").addEventListener("click", e => { if (e.target.showPicker && matchMedia("(hover:hover) and (pointer:fine)").matches) try { e.target.showPicker(); } catch(err){} });
$("#fDateClear").addEventListener("click", () => { state.find.date = ""; renderFind(); });
$("#fSwap").addEventListener("click", () => { const F = state.find; const t = F.from; F.from = F.to; F.to = t; syncPickers(); renderFind(); });
// Today and Tomorrow: tap again to go back to any day
$$(".date-chips button").forEach(b => b.addEventListener("click", () => { const d = dayIso(+b.dataset.d); state.find.date = state.find.date === d ? "" : d; renderFind(); }));
$("#fCab").addEventListener("click", e => { const b = e.target.closest("[data-cab]"); if (b){ state.find.cab = b.dataset.cab; renderFind(); } });
$("#fWomen").addEventListener("click", () => { if (me && !canWomen()){ openWomenCheck(); return; } state.find.women = !state.find.women; renderFind(); });
$("#fCode").addEventListener("input", e => { state.find.code = e.target.value; renderFind(); });
$("#fCodeClear").addEventListener("click", () => { state.find.code = ""; renderFind(); });
