/* alerts */
const SLOT_NAMES = {any:"any time", morning:"morning", afternoon:"afternoon", evening:"evening", night:"night (12–6 am)"};
function alertText(al){
  let route;
  if (al.from_name) route = al.from_name + " → " + al.to_name;
  else { const camp = al.campus ? PLACES[al.campus].en : "either campus", hub = PLACES[al.hub] ? PLACES[al.hub].en : "a hub"; route = al.direction === "out" ? camp + " → " + hub : hub + " → " + camp; }
  return route + ", " + (al.on_date ? fmtDay(new Date(al.on_date + "T12:00:00")) : "any date") + ", " + SLOT_NAMES[al.slot];
}
async function liveAlerts(keep){
  const F = state.find, before = dlgTicket, wasOpen = $("#dlg").open;
  const res = await LIVE.sb.from("pool_alerts").select("*").order("created_at");
  if (!dialogStillMine(before, wasOpen)) return;  // the student opened or closed something meanwhile
  const list = (res.data || []).filter(al => new Date(al.expires_at) > new Date());
  const rows = list.length ? list.map(al => '<div class="contact-row"><span style="min-width:0">'+esc(alertText(al))+'</span><button class="btn btn-ghost btn-sm" type="button" data-alert-del="'+al.id+'">Remove</button></div>').join("")
                           : '<p class="hint" style="margin:0">You have no alerts yet.</p>';
  openDialog(ic("bell",22)+" Get notified",
    '<p class="hint" style="margin:0 0 14px">When someone posts a pool that starts and ends within '+timing("matchKm")+' km of these places, you’ll get a notification in the app.</p>'+
    placeFields()+
    '<div class="row2"><div class="field"><label class="flabel" for="nDate">Date (leave empty for any date)</label><input class="inp" type="date" id="nDate" value="'+(F.date||"")+'"></div><div class="field"><label class="flabel" for="nSlot">Time of day</label><select class="inp" id="nSlot"><option value="any">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="night">Night, 12–6 am</option></select></div></div>'+
    '<div class="dlg-foot" style="margin-top:0"><button class="btn btn-primary" type="button" id="nSet">'+ic("bell",16)+'Set alert</button></div>'+
    '<h3 style="margin:18px 0 8px;font-size:1.05rem">Your alerts ('+list.length+' of '+timing("maxAlerts")+')</h3>'+rows,
    b => {
      const mine = dlgTicket;
      $("#nSlot", b).value = F.slot === "any" ? "any" : F.slot;
      const src = keep || F, al = {from:src.from ? Object.assign({}, src.from) : null, to:src.to ? Object.assign({}, src.to) : null};
      picker($("#nFrom", b), {get:() => al.from, set:pl => { al.from = pl; }}).sync();
      picker($("#nTo", b), {get:() => al.to, set:pl => { al.to = pl; }}).sync();
      $("#nSet", b).addEventListener("click", async () => {
        if (await hasFeature("addresses") === "no"){ toast("Alerts for map places need database update 7. Ask the site owner to run it."); return; }
        const bad = alertPlacesError(al); if (bad){ toast(bad); return; }
        const row = {from_name:al.from.name, from_lat:al.from.lat, from_lng:al.from.lng, to_name:al.to.name, to_lat:al.to.lat, to_lng:al.to.lng, on_date:$("#nDate", b).value || null, slot:$("#nSlot", b).value};
        const btn = $("#nSet", b); btn.disabled = true;
        const ins = await LIVE.sb.from("pool_alerts").insert(row);
        if (ins.error){ btn.disabled = false; toast(liveErr(ins.error)); return; }
        toast("Alert set for " + alertText(row) + ".");
        if (dialogIs(mine)) liveAlerts(al);
      });
      $$("[data-alert-del]", b).forEach(x => x.addEventListener("click", async () => {
        x.disabled = true;
        const del = await LIVE.sb.from("pool_alerts").delete().eq("id", x.dataset.alertDel);
        if (del.error){ x.disabled = false; toast(liveErr(del.error)); return; }
        toast("Alert removed."); if (dialogIs(mine)) liveAlerts(al);
      }));
    });
}

