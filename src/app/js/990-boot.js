/* ---------- Boot ---------- */
hydrateIcons(document);
$("#fSwap").innerHTML = ic("swap",18); $("#sSwap").innerHTML = ic("swap",18);
route();
let lastOpen = openPools().length;
setInterval(() => {
  const n = openPools().length;
  if (n !== lastOpen){ lastOpen = n; if (state.view!=="board" && state.view!=="start") renderView(); }
  scheduleDeparture();
}, 60000);
scheduleDeparture();
initLive();
