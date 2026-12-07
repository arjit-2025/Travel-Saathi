/* ---------- Return trip ---------- */
/* Offer a return trip for pools that leave from near a campus. */
function leavesCampus(p){ return !!p.from && (near(p.from, placeFromKey("bidholi")) || near(p.from, placeFromKey("kandholi"))); }
function hasReturn(p){ return myPools().some(x => x!==p && routeMatches(x, p.to, p.from) && x.time > p.time && !isDeparted(x)); }
function startReturn(p){ startForm.from = Object.assign({}, p.to); startForm.to = Object.assign({}, p.from); startForm.stops = []; $("#sDate").value = ""; syncPickers(); go("start"); setTimeout(() => startMap(true), 80); toast("Return trip filled in. Pick when you’re coming back."); }
function offerReturn(p){ if (!leavesCampus(p) || hasReturn(p)) return; setTimeout(() => toast("Coming back too? Post your return trip now.", {label:"Add return", fn:()=>startReturn(p)}), 2600); }
function returnBanner(p){ if (!leavesCampus(p) || isDeparted(p) || hasReturn(p)) return ""; return '<div class="return-banner">'+ic("swap",20)+'<div><b>Coming back?</b><p>Post your return from '+esc(p.to.name)+' now, so students on the same train, bus or flight can join you.</p></div><button class="btn btn-soft btn-sm" type="button" data-act="return" data-id="'+p.id+'">Post return trip</button></div>'; }

