/* ---------- Return trip ---------- */
/* Offer a return trip for pools that leave from near a campus. */
function leavesCampus(p){ return !!p.from && (near(p.from, placeFromKey("bidholi")) || near(p.from, placeFromKey("kandholi"))); }
function hasReturn(p){ return myPools().some(x => x!==p && routeMatches(x, p.to, p.from) && x.time > p.time && !isDeparted(x)); }
function startReturn(p){ startForm.stops = []; startFrom({from:p.to, to:p.from, ask:true}); toast("Return trip filled in. Pick when you’re coming back."); }
/* Right after joining or posting, the way back is one line among the messages of that chat (chatItems, 240), and it covers nothing
   (v57). My rides has the same line for as long as the ride is ahead. */
function offerReturn(p){ if (leavesCampus(p) && !hasReturn(p)) CHAT.offer = {pool:p.id, at:new Date()}; }
function returnLine(p){ return !leavesCampus(p) || isDeparted(p) || hasReturn(p) ? "" : '<p class="return-line">'+ic("swap",18)+'<span>Coming back too?</span><button class="link-btn" type="button" data-act="return" data-id="'+p.id+'">Post your return trip</button></p>'; }

