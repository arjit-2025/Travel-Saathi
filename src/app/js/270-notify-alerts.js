/* ---------- Notify ---------- */
function openNotify(){
  if (LIVE.on){ hasFeature("alerts").then(h => { if (h === "no") toast("Alerts aren’t switched on yet. For now, start the pool yourself and share it."); else requireSignIn(liveAlerts); }); return; }
  const F = state.find, al = {from:F.from ? Object.assign({}, F.from) : null, to:F.to ? Object.assign({}, F.to) : null};
  openDialog(ic("bell",22)+" Get notified",
    '<p class="hint" style="margin:0 0 14px">We’ll let you know as soon as someone posts a pool that starts and ends near these places.</p>'+placeFields()+
    '<div class="row2"><div class="field"><label class="flabel" for="nDate">Date</label><input class="inp" type="date" id="nDate" value="'+(F.date||isoDate(new Date()))+'"></div><div class="field"><label class="flabel" for="nSlot">Time of day</label><select class="inp" id="nSlot"><option value="any">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="night">Night, 12–6 am</option></select></div></div>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" id="nSet">'+ic("bell",16)+'Set alert</button></div>',
    b => { $("#nSlot", b).value = F.slot;
      picker($("#nFrom", b), {get:() => al.from, set:pl => { al.from = pl; }}).sync();
      picker($("#nTo", b), {get:() => al.to, set:pl => { al.to = pl; }}).sync();
      $("#nSet", b).addEventListener("click", () => {
        const bad = alertPlacesError(al); if (bad){ toast(bad); return; }
        closeDialog();
        requireSignIn(() => { toast("Alert set. We’ll let you know when a pool from "+al.from.name+" to "+al.to.name+" is posted."); notify("Alert set for "+al.from.name+" → "+al.to.name+".", "find"); });
      }); });
}

