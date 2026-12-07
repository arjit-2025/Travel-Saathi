/* phone numbers */
async function liveContacts(p){
  if (!featureOn("contacts")){
    openDialog(ic("phone",22)+" Contacts for this ride", '<p style="margin:0 0 12px">Phone sharing isn’t switched on yet. Use the pool chat to plan the ride.</p><div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>Got it</button></div>');
    return;
  }
  const before = dlgTicket, wasOpen = $("#dlg").open;
  const both = await Promise.all([
    LIVE.sb.from("pool_members").select("share_phone").eq("pool_id", p.id).eq("user_id", LIVE.uid).maybeSingle(),
    LIVE.sb.rpc("pool_contacts", {p_pool:p.id})
  ]);
  if (!dialogStillMine(before, wasOpen)) return;  // the student opened or closed something meanwhile
  const mine = both[0], res = both[1];
  if (res.error){
    openDialog(ic("phone",22)+" Contacts for this ride", '<p style="margin:0 0 12px">'+esc(liveErr(res.error))+'</p><div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>Got it</button></div>');
    return;
  }
  const sharing = !!(mine.data && mine.data.share_phone);
  const rows = (res.data || []).map(r => '<div class="contact-row"><div class="who">'+avatar(r.user_id,"sm")+'<div><b>'+esc(r.name)+'</b><small>'+(r.user_id === p.host ? "Host" : "Co-rider")+'</small></div></div>'+
    (r.phone ? '<span style="display:flex;gap:8px;align-items:center"><small style="font-weight:650;user-select:all">'+esc(r.phone)+'</small><a class="btn btn-ghost btn-sm" href="tel:'+esc(r.phone.replace(/[^+\d]/g, ""))+'" aria-label="Call '+esc(r.name)+'">'+ic("phone",14)+'</a></span>'
             : '<span class="lock">'+ic("lock",14)+(sharing ? (r.shares ? "No number added" : "Waiting for them") : "Share yours to see theirs")+'</span>')+'</div>').join("")
    || '<p class="hint">No co-riders yet. Contacts appear here once people join.</p>';
  const body = '<p class="hint" style="margin:0 0 14px">Numbers are shared only between people on this ride, and only when both of you opt in.</p>'+
    '<div class="toggle-card"><div><b>Share my number with co-riders</b><small>'+(me.phone ? esc(me.phone) : "Add your number in Profile first")+'. You can turn this off at any time.</small></div><label class="switch"><span class="sr">Share my number</span><input type="checkbox" class="ok" id="shareToggle"'+(sharing ? " checked" : "")+(me.phone ? "" : " disabled")+'></label></div>'+rows;
  openDialog(ic("phone",22)+" Contacts for this ride", body, b => {
    const mine = dlgTicket;
    const t = $("#shareToggle", b); if (!t) return;
    t.addEventListener("change", async () => {
      t.disabled = true;
      const up = await LIVE.sb.from("pool_members").update({share_phone:t.checked}).eq("pool_id", p.id).eq("user_id", LIVE.uid);
      if (up.error){ toast(liveErr(up.error)); t.checked = !t.checked; t.disabled = false; return; }
      toast(t.checked ? "Your number is shared with co-riders who also opt in." : "Your number is hidden again.");
      if (dialogIs(mine)) liveContacts(p);
    });
  });
}

