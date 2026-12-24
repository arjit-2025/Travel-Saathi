/* blocking */
async function liveBlock(id, knownName, ticket, btn){
  const name = knownName || nm(id);   // someone who left the pool isn't in the lists the app keeps
  const hosted = myPools().filter(p => p.host === "me" && !isDeparted(p) && p.members.indexOf(id) >= 0);
  const shared = myPools().filter(p => p.host !== "me" && !isDeparted(p) && p.members.indexOf(id) >= 0);
  const done = working(btn, "Blocking…"), res = await LIVE.sb.from("blocks").insert({blocked_id:id});
  if (res.error && res.error.code !== "23505"){ done(); toast(liveErr(res.error)); return; }
  if (dialogIs(ticket)) closeDialog();
  if (state.blocked.indexOf(id) < 0) state.blocked.push(id);
  await liveRefresh();
  let msg = name + " is blocked.";
  if (hosted.length) msg += hosted.length === 1 ? " They were removed from your pool." : " They were removed from your " + hosted.length + " pools.";
  toast(msg + " You can undo this in Profile.", {label:"Undo", fn:() => liveUnblock(id)});
  if (shared.length){ const sp = findPool(shared[0].id); if (sp) setTimeout(() => toast("You’re both still in " + routeText(sp) + ". You can leave it.", {label:"Leave pool", fn:() => leavePool(sp)}), 1600); }
}
async function liveUnblock(id, btn){
  const done = btn ? working(btn, "Unblocking…") : () => {}, res = await LIVE.sb.from("blocks").delete().eq("blocked_id", id).eq("blocker_id", LIVE.uid);
  if (res.error){ done(); toast(liveErr(res.error)); return; }
  state.blocked = state.blocked.filter(x => x !== id);
  toast("Unblocked.");
  await liveRefresh();
  if (state.view === "profile") renderProfile();
}

