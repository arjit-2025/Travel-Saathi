/* ---------- Get notified ---------- */
/* The box for a new alert: two places, starting with the ones searched for, a day and a time. send() gets what was chosen and
   the button. On the live site your alerts stand below it (after; liveAlerts, 450). */
const ALERT_SLOTS = [["any","Any time"], ["morning","Morning"], ["afternoon","Afternoon"], ["evening","Evening"], ["night","Night, 12–6 am"]];
function alertBox(o){
  const F = state.find, al = {from:F.from ? Object.assign({}, F.from) : null, to:F.to ? Object.assign({}, F.to) : null};
  return openDialog(ic("bell",22)+" Get notified", '<p class="hint" style="margin:0 0 14px">'+o.intro+(hasFeature("waiting") ? " Whoever starts one sees how many students are waiting, never who." : "")+'</p>'+placeFields()+
    '<div class="row2"><div class="field"><label class="flabel" for="nDate">'+o.dayLabel+'</label><input class="inp" type="date" id="nDate" min="'+dayIso(0)+'" value="'+o.day+'"></div>'+
      '<div class="field"><label class="flabel" for="nSlot">Time of day</label><select class="inp" id="nSlot">'+ALERT_SLOTS.map(s => '<option value="'+s[0]+'">'+s[1]+'</option>').join("")+'</select></div></div>'+
    '<div class="dlg-foot"'+(o.after ? ' style="margin-top:0">' : '><button class="btn btn-ghost" type="button" data-close>Cancel</button>')+'<button class="btn btn-primary" type="button" id="nSet">'+ic("bell",16)+'Set alert</button></div>'+(o.after || ""),
    b => {
      picker($("#nFrom", b), {get:() => al.from, set:pl => { al.from = pl; }}).sync();
      picker($("#nTo", b), {get:() => al.to, set:pl => { al.to = pl; }}).sync();
      $("#nSet", b).addEventListener("click", e => {
        const day = $("#nDate", b).value, bad = alertPlacesError(al) || (day && day < dayIso(0) ? "Pick today or a later day." : "");
        if (bad){ toast(bad); return; }
        o.send({from:al.from, to:al.to, day:day || null, slot:$("#nSlot", b).value}, e.currentTarget);
      });
    });
}
function openNotify(){
  if (LIVE.on){ requireSignIn(liveAlerts, {say:"Sign in with your UPES email, and I’ll tell you when a pool goes your way."}); return; }
  alertBox({intro:"We’ll let you know as soon as someone posts a pool that starts and ends near these places.", dayLabel:"Date", day:state.find.date || dayIso(0), send(al){
    closeDialog();
    requireSignIn(() => { toast("Alert set. We’ll let you know when a pool from "+al.from.name+" to "+al.to.name+" is posted."); notify("Alert set for "+al.from.name+" → "+al.to.name+".", "find"); }, {say:"Sign in with your UPES email, and I’ll tell you when a pool goes your way."});
  }});
}
