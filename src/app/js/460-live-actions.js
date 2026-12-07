/* actions */
async function livePublish(d, fail){
  if (await hasFeature("addresses") === "no") return fail("Saving pools with map addresses needs database update 7. Site owner: run supabase-update-7.sql in Supabase.");
  const trip = $("#sTrip").value.trim().toUpperCase().slice(0, 20);
  const btn = $('#startForm button[type="submit"]'); if (btn) btn.disabled = true;
  const res = await LIVE.sb.from("pools").insert({from_name:d.from.name, from_address:(d.from.addr || "").slice(0, 300), from_lat:d.from.lat, from_lng:d.from.lng, to_name:d.to.name, to_address:(d.to.addr || "").slice(0, 300), to_lat:d.to.lat, to_lng:d.to.lng, departs_at:d.time.toISOString(), cab:d.cab, seats:CABS[d.cab].seats,
    fare:d.fare == null ? null : Math.min(100000, Math.round(d.fare)), bags:d.bags, note:d.note, stops:d.stops, trip_code:trip, women_only:d.women}).select("id").single();
  if (btn) btn.disabled = false;
  if (res.error) return fail(liveErr(res.error));
  if (me.shareDefault) await LIVE.sb.from("pool_members").update({share_phone:true}).eq("pool_id", res.data.id).eq("user_id", LIVE.uid);
  $("#startForm").reset(); $("#sDate").value = ""; startForm.stops = []; startForm.from = null; startForm.to = null; syncPickers();
  await liveRefresh();
  const p = findPool(res.data.id);
  state.boardPool = res.data.id; state.boardTab = "chat";
  go("board");
  if (p) setTimeout(() => sharePool(p, {fresh:true}), 450); else toast("Pool published.");
  if (p) offerReturn(p);
}
async function liveJoin(p){
  const res = await LIVE.sb.from("pool_members").insert({pool_id:p.id});
  if (res.error && res.error.code !== "23505"){ toast(liveErr(res.error)); await liveRefresh(); return; }
  if (me.shareDefault && !res.error) await LIVE.sb.from("pool_members").update({share_phone:true}).eq("pool_id", p.id).eq("user_id", LIVE.uid);
  state.boardPool = p.id; state.boardTab = "chat";
  await liveRefresh();
  go("board");
  const q = findPool(p.id), full = !!q && free(q) === 0;
  if (full && arisPopPool !== q.id) setTimeout(() => celebrateFull(q), 250);
  toast(full ? "You’re in, and the pool is full!" : "You joined the pool. Say hi to your co-riders.");
  if (q) offerReturn(q);
}
async function liveLeave(p, hosting){
  const res = hosting ? await LIVE.sb.from("pools").update({cancelled:true}).eq("id", p.id)
                      : await LIVE.sb.from("pool_members").delete().eq("pool_id", p.id).eq("user_id", LIVE.uid);
  if (res.error){ toast(liveErr(res.error)); return; }
  if (state.boardPool === p.id) state.boardPool = null;
  toast(hosting ? "Pool cancelled." : "You left the pool.");
  await liveRefresh();
}
async function liveSend(p, text, fromBox){
  if (sendBusy) return;
  sendBusy = true; paintSending();
  let res;
  try { res = await LIVE.sb.from("messages").insert({pool_id:p.id, body:String(text).slice(0, 300)}); }
  catch(e){ res = {error:e}; }
  sendBusy = false; paintSending();
  if (res.error){ toast("Message not sent. " + liveErr(res.error) + (fromBox ? " Your text is still in the box." : "")); return; }
  if (fromBox){ const inp = $("#chatInput"); if (inp && inp.value.trim() === String(text)) inp.value = ""; }
  await liveRefresh();
}

