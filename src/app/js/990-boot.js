/* ---------- Boot ---------- */
hydrateIcons(document);
$("#fSwap").innerHTML = ic("swap",18); $("#sSwap").innerHTML = ic("swap",18);
paintScene();
if (reduce){ const s = $("#sceneSvg"); if (s && s.pauseAnimations) s.pauseAnimations(); }
route();
const tick = () => { $("#clock").textContent = fmt24(new Date()); };
tick(); setInterval(tick, 10000);
renderDeparture(true).then(() => { boardReady = true; renderDeparture(false); if (!reduce) setInterval(alternateBoard, 9000); });
let lastOpen = openPools().length;
setInterval(() => {
  const n = openPools().length;
  if (n !== lastOpen){ lastOpen = n; if (state.view!=="board" && state.view!=="start") renderView(); }
  renderDeparture(false); paintScene(); scheduleDeparture();
}, 60000);
scheduleDeparture();
initLive();
