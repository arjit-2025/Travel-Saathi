/* The live connection is "ok" only while every channel is SUBSCRIBED; otherwise check for changes more often.
   Pool members aren't watched (v44, update 14): Supabase sends every deleted row's key to everyone listening, which
   told every student who left which pool. A pool's member count changes on every join and leave, so watching pools
   is enough. */
function rtOk(){ const v = Object.values(LIVE.rt); return v.length > 0 && v.every(s => s === "SUBSCRIBED"); }
function liveWatch(){
  const ping = () => { clearTimeout(LIVE.timer); LIVE.timer = setTimeout(liveRefresh, 600); };
  const watch = name => status => { const was = rtOk(); LIVE.rt[name] = status; if (!was && rtOk()) liveRefresh(); };
  LIVE.rt = {board:"CONNECTING", plans:"CONNECTING"};
  try {
    LIVE.sb.channel("ts-board")
      .on("postgres_changes", {event:"*", schema:"public", table:"pools"}, ping)
      .on("postgres_changes", {event:"INSERT", schema:"public", table:"messages"}, ping)
      .subscribe(watch("board"));
  } catch(e){ LIVE.rt.board = "CHANNEL_ERROR"; }
  try { LIVE.sb.channel("ts-plans").on("postgres_changes", {event:"*", schema:"public", table:"fare_plans"}, ping).subscribe(watch("plans")); }
  catch(e){ LIVE.rt.plans = "CHANNEL_ERROR"; }
  if (featureKnown("notifications")){ try { LIVE.sb.channel("ts-notifs").on("postgres_changes", {event:"INSERT", schema:"public", table:"notifications"}, ping).subscribe(); } catch(e){} }
  const loop = () => setTimeout(() => { if (!document.hidden) liveRefresh(); loop(); }, rtOk() ? 45000 : 15000);
  loop();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) liveRefresh(); });
}

