/* thanks after a ride (update 17): your count, whom you've thanked on recent rides, and the hosts' counts for the join box. The
   reasons that came with a thank-you until v65 (on time, friendly, …) are still in the database; only Your data shows them (265). */
async function liveThanksLoad(hostIds, force){
  if (!LIVE.on || !LIVE.uid) return;
  const T = state.thanks;   // whoever signs out meanwhile has another one: a late answer isn't for the next student
  if (!force && Date.now() - (T.at || 0) < 60000) return;   // at most once a minute with the board's refreshes
  T.at = Date.now();
  try {
    const both = await Promise.all([LIVE.sb.rpc("my_thanks"), LIVE.sb.rpc("thanks_counts", {p_users:(hostIds || []).filter(Boolean)})]);
    const mine = both[0].data, counts = both[1].data;
    if (!both[0].error && mine){
      T.count = +mine.count || 0;
      T.sent = {}; (mine.sent || []).forEach(s => { T.sent[s.pool + ":" + s.to] = true; });
    }
    if (!both[1].error && counts) T.counts = counts;
    T.lost = !!both[0].error;
  } catch(e){ T.lost = true; }
  if (T.lost) T.at = 0;   // the next refresh asks again
  if (state.view === "rides" || state.view === "board" || state.view === "profile") renderView();
}
/* "" = it arrived (a second time changes nothing there), else why not. last: the page goes out of sight. A tab that's being closed is
   gone before the library has found the sign-in, so this heart also goes out by hand, at once and in a way that outlives the page. */
async function liveThank(p, id, last){
  const what = {p_pool:p.id, p_to:id, p_kinds:[]}, ask = () => LIVE.sb.rpc("thank_rider", what), token = last && savedSession().access_token;
  if (token) fetch(SUPABASE_URL+"/rest/v1/rpc/thank_rider", {method:"POST", keepalive:true, headers:{apikey:SUPABASE_KEY, Authorization:"Bearer "+token, "Content-Type":"application/json"}, body:JSON.stringify(what)}).catch(() => {});
  let r = await ask();
  if (r.error && noAnswer(r.error)) r = await ask();   // it went out as the phone was put away, and its answer never came
  return r.error ? liveErr(r.error) : "";
}
