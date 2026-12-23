/* The live connection is "ok" only while every channel is SUBSCRIBED; otherwise check for changes more often.
   Pool members aren't watched (v44, update 14): Supabase sends every deleted row's key to everyone listening, which
   told every student who left which pool. A pool's member count changes on every join and leave, so watching pools
   is enough. */
function rtOk(){ const v = Object.values(LIVE.rt); return v.length > 0 && v.every(s => s === "SUBSCRIBED"); }
/* Listens as whoever is using the page. Signing out starts it afresh (v55): the connection keeps the old sign-in for up to
   an hour, so the student's new messages would go on arriving in this page. */
function liveListen(){
  const ping = () => { clearTimeout(LIVE.timer); LIVE.timer = setTimeout(liveRefresh, 600); };
  const rt = LIVE.rt = {board:"CONNECTING", plans:"CONNECTING"}, no = ++LIVE.listens;
  const watch = name => status => { if (LIVE.rt !== rt) return; const was = rtOk(); rt[name] = status; if (!was && rtOk()) liveRefresh(); };
  LIVE.channels.forEach(c => { try { c.unsubscribe(); } catch(e){} }); LIVE.channels = [];
  if (LIVE.sb.realtime) LIVE.sb.realtime.accessTokenValue = null;   // the library sets it again for a student who is signed in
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
  const loop = () => setTimeout(() => { if (!document.hidden) liveRefresh(); loop(); }, rtOk() ? 45000 : 15000);
  loop();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) liveRefresh(); });
}

