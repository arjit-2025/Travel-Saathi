/* ---------- Boot ---------- */
if (LIVE_FALLBACK === "error"){ pools.length = 0; LIVE.blank = true; setMode("starting"); }   // the real site: placeholders, not the sample pools
else setMode("demo");
hydrateIcons(document);
$("#fSwap").innerHTML = ic("swap",18); $("#sSwap").innerHTML = ic("swap",18);
startKept(); route();
/* Every minute the words about time move on: "Left 5 min ago", and "Tomorrow" becomes "Today". */
setInterval(() => { redraw(); scheduleDeparture(); }, 60000);
scheduleDeparture();
initLive();
