/* alerts */
const SLOT_NAMES = {any:"any time", morning:"morning", afternoon:"afternoon", evening:"evening", night:"night (12–6 am)"};
function alertText(al){
  let route;
  if (al.from_name) route = al.from_name + " → " + al.to_name;
  else { const camp = al.campus ? PLACES[al.campus].en : "either campus", hub = PLACES[al.hub] ? PLACES[al.hub].en : "a hub"; route = al.direction === "out" ? camp + " → " + hub : hub + " → " + camp; }
  return route + ", " + (al.on_date ? fmtDay(new Date(al.on_date + "T12:00:00")) : "any date") + ", " + SLOT_NAMES[al.slot];
}
/* How many students are waiting for this trip (135); null without an answer. */
async function liveWaiting(d){
  try {
    const r = await LIVE.sb.rpc("students_waiting", {p_from_lat:d.from.lat, p_from_lng:d.from.lng, p_to_lat:d.to.lat, p_to_lng:d.to.lng, p_at:d.time.toISOString(), p_women:d.women});
    return r.error ? null : +r.data || 0;
  } catch(e){ return null; }
}
/* The box opens at once; the alerts you have already follow below the form, and only that part is written again. */
function liveAlerts(){
  const mine = alertBox({intro:"When someone posts a pool that starts and ends within "+timing("matchKm")+" km of these places, you’ll get a notification in the app.",
    dayLabel:"Date (leave empty for any date)", day:state.find.date, after:'<div id="nList"></div>', async send(al, btn){
      const row = {from_name:al.from.name, from_lat:al.from.lat, from_lng:al.from.lng, to_name:al.to.name, to_lat:al.to.lat, to_lng:al.to.lng, on_date:al.day, slot:al.slot};
      const done = working(btn, "Saving…"), res = await LIVE.sb.from("pool_alerts").insert(row);
      done();
      if (res.error){ toast(liveErr(res.error)); if (dialogIs(mine)) list(); return; }   // it may be there all the same: the list shows it
      toast("Alert set for " + alertText(row) + "."); if (dialogIs(mine)) list();
    }}), box = $("#nList");
  const load = () => { paint(box, '<h3 class="box-h">Your alerts</h3>'+ghostRows(1)); list(); };
  async function list(){
    const res = await LIVE.sb.from("pool_alerts").select("*").order("created_at");
    if (!dialogIs(mine)) return;   // closed meanwhile
    const now = new Date(), all = (res.data || []).filter(al => new Date(al.expires_at) > now);
    paint(box, res.error ? '<h3 class="box-h">Your alerts</h3><p class="hint" style="margin:0">They didn’t load. <button class="link-btn" type="button" id="nAgain">Try again</button></p>'
      : '<h3 class="box-h">Your alerts ('+all.length+' of '+timing("maxAlerts")+')</h3>'+(all.length ? all.map(al => '<div class="contact-row"><span style="min-width:0">'+esc(alertText(al))+'</span><button class="btn btn-ghost btn-sm" type="button" data-alert-del="'+al.id+'">Remove</button></div>').join("")
        : '<p class="hint" style="margin:0">You have no alerts yet.</p>'));
  }
  box.addEventListener("click", async e => {
    if (e.target.closest("#nAgain")){ load(); return; }
    const x = e.target.closest("[data-alert-del]"); if (!x) return;
    const done = working(x, "Removing…"), res = await LIVE.sb.from("pool_alerts").delete().eq("id", x.dataset.alertDel);
    if (res.error){ done(); toast(liveErr(res.error)); return; }
    toast("Alert removed."); if (dialogIs(mine)) list();
  });
  load();
}
