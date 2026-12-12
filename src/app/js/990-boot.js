/* ---------- Boot ---------- */
hydrateIcons(document);
$("#fSwap").innerHTML = ic("swap",18); $("#sSwap").innerHTML = ic("swap",18);
route();
/* Every minute: redraw the page when the number of open pools changed or a new day began ("Tomorrow" becomes
   "Today"); otherwise just move the time words along: "Left 5 min ago" and the greeting (v39). */
let lastOpen = openPools().length, lastDay = dayKey(new Date());
setInterval(() => {
  const n = openPools().length, day = dayKey(new Date());
  if (n !== lastOpen || day !== lastDay){ lastOpen = n; lastDay = day; if (state.view!=="board" && state.view!=="start") renderView(); }
  else { tickLeftWords(); const g = $("#greet"); if (g) g.textContent = greeting(); }
  scheduleDeparture();
}, 60000);
scheduleDeparture();
initLive();
