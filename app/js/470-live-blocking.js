/* blocking */
async function liveBlock(id){
  if (!featureOn("blocks")){ toast("Blocking isn’t switched on yet."); return; }
  const name = nm(id);
  const hosted = myPools().filter(p => p.host === "me" && !isDeparted(p) && p.members.indexOf(id) >= 0);
  const shared = myPools().filter(p => p.host !== "me" && !isDeparted(p) && p.members.indexOf(id) >= 0);
  const res = await LIVE.sb.from("blocks").insert({blocked_id:id});
  if (res.error && res.error.code !== "23505"){ toast(liveErr(res.error)); return; }
  if (state.blocked.indexOf(id) < 0) state.blocked.push(id);
  await liveRefresh();
  let msg = name + " is blocked.";
  if (hosted.length && featureKnown("blockRemoves")) msg += hosted.length === 1 ? " They were removed from your pool." : " They were removed from your " + hosted.length + " pools.";
  toast(msg + " You can undo this in Profile.", {label:"Undo", fn:() => liveUnblock(id)});
  if (shared.length){ const sp = findPool(shared[0].id); if (sp) setTimeout(() => toast("You’re both still in " + routeText(sp) + ". You can leave it.", {label:"Leave pool", fn:() => leavePool(sp)}), 1600); }
}
async function liveUnblock(id){
  const res = await LIVE.sb.from("blocks").delete().eq("blocked_id", id).eq("blocker_id", LIVE.uid);
  if (res.error){ toast(liveErr(res.error)); return; }
  state.blocked = state.blocked.filter(x => x !== id);
  toast("Unblocked.");
  await liveRefresh();
  if (state.view === "profile") renderProfile();
}

