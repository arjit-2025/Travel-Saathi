/* The live connection, for students who are signed in (v56). Visitors get their pools only through visitor_pools(), so nothing
   would reach them here, and every open page would take one of the connections that Supabase allows at the same time (200 on
   the free plan). Their board is asked for again every 45 seconds instead.
   It's "ok" only while every channel is SUBSCRIBED; otherwise check for changes more often.
   Pool members aren't watched (v44, update 14): Supabase sends every deleted row's key to everyone listening, which
   told every student who left which pool. A pool's member count changes on every join and leave, so watching pools
   is enough. */
function rtOk(){ const v = Object.values(LIVE.rt); return v.length > 0 && v.every(s => s === "SUBSCRIBED"); }
/* Listens as the student who is signed in now, or stops listening. Called at every sign-in and sign-out: the connection keeps
   an old sign-in for up to an hour, so that student's new messages would go on arriving in this page (v55). */
function liveListen(){
  const ping = () => { if (!LIVE.timer) LIVE.timer = setTimeout(() => { LIVE.timer = null; liveRefresh(); }, 600); };   // what comes within 0.6 s is one refresh; it never waits longer
  LIVE.channels.forEach(c => { try { LIVE.sb.removeChannel(c); } catch(e){} }); LIVE.channels = []; LIVE.rt = {};   // the last one closes the connection
  if (LIVE.sb.realtime) LIVE.sb.realtime.accessTokenValue = null;   // the library sets it again for a student who is signed in
  if (!me) return;
  const rt = LIVE.rt = {board:"CONNECTING", plans:"CONNECTING"}, no = ++LIVE.listens;
  const watch = name => status => { if (LIVE.rt !== rt) return; const was = rtOk(); rt[name] = status; if (!was && rtOk()) liveRefresh(); };
  const listen = (name, tables, told) => {
    let c = LIVE.sb.channel("ts-" + name + "-" + no);
    tables.forEach(t => { c = c.on("postgres_changes", {event:t[1], schema:"public", table:t[0]}, ping); });
    c.subscribe(told); LIVE.channels.push(c);
  };
  try { listen("board", [["pools", "*"], ["messages", "INSERT"]], watch("board")); } catch(e){ rt.board = "CHANNEL_ERROR"; }
  try { listen("plans", [["fare_plans", "*"]], watch("plans")); } catch(e){ rt.plans = "CHANNEL_ERROR"; }
  try { listen("notifs", [["notifications", "INSERT"]]); } catch(e){}
}
function liveWatch(){
  liveListen();
  const loop = () => setTimeout(() => { if (!document.hidden) liveRefresh(); loop(); }, me && !rtOk() ? 15000 : 45000);
  loop();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) liveRefresh(); });
  window.addEventListener("online", () => liveRefresh());
}

