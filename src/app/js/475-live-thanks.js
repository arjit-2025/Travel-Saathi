/* thanks after a ride (update 17): your count, whom you've thanked on recent rides, and the hosts' counts for the join box */
async function liveThanksLoad(hostIds, force){
  if (!LIVE.on || !LIVE.uid) return;
  if (!force && Date.now() - (state.thanks.at || 0) < 60000) return;   // at most once a minute with the board's refreshes
  state.thanks.at = Date.now();
  try {
    const both = await Promise.all([LIVE.sb.rpc("my_thanks"), LIVE.sb.rpc("thanks_counts", {p_users:(hostIds || []).filter(Boolean)})]);
    const mine = both[0].data, counts = both[1].data;
    if (!both[0].error && mine){
      state.thanks.count = +mine.count || 0; state.thanks.kinds = mine.kinds || {};
      state.thanks.sent = {}; (mine.sent || []).forEach(s => { state.thanks.sent[s.pool + ":" + s.to] = true; });
    }
    if (!both[1].error && counts) state.thanks.counts = counts;
    state.thanks.lost = !!both[0].error;
  } catch(e){ state.thanks.lost = true; }
  if (state.thanks.lost) state.thanks.at = 0;   // the next refresh asks again
  if (state.view === "rides" || state.view === "board" || state.view === "profile") renderView();
}
async function liveThank(p, id, kinds){
  const r = await LIVE.sb.rpc("thank_rider", {p_pool:p.id, p_to:id, p_kinds:kinds});
  if (r.error) toast(liveErr(r.error));
  return !r.error;
}
