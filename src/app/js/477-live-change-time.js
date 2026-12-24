/* Another time for a pool: what the server is asked (237-change-time). Both questions may be asked twice: the same time again changes
   nothing and tells nobody, so after a try without an answer the next tap simply asks once more. */
async function liveMove(p, to, ticket, btn){
  const done = working(btn, "Moving…"), res = await LIVE.sb.rpc("change_pool_time", {p_pool:p.id, p_was:p.time.toISOString(), p_to:to.toISOString()});
  if (res.error){ done(); boxError(ticket, liveErr(res.error)); liveRefresh(); return; }
  if (dialogIs(ticket)) closeDialog();
  const q = findPool(p.id); if (q){ if (!sameTime(q.time, to)) moveHere(q, to); redraw(); movedToast(q); }
  liveRefresh();
}
async function liveTimeWorks(p, btn){
  const done = working(btn, "Saving…"), time = p.time, res = await LIVE.sb.rpc("agree_to_time", {p_pool:p.id, p_time:time.toISOString()});
  done();
  if (res.error) toast(liveErr(res.error));
  else { const q = findPool(p.id); if (q && isMember(q) && sameTime(q.time, time)){ q.okAt.me = time; noticesOver(q, "moved"); } redraw(); yesToast(p); }
  liveRefresh();
}
