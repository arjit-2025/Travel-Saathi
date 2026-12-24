/* phone numbers: the box opens at once, the numbers follow */
async function liveContacts(p){
  const title = ic("phone",22)+" Contacts for this ride";
  // after its own switch was tapped, the box stays as it is until the new numbers are here
  const box = $("#dlg").open && $("#shareToggle") ? dlgTicket : openDialog(title, ghostRows(Math.max(1, p.members.length - 1)));
  const both = await Promise.all([
    LIVE.sb.from("pool_members").select("share_phone").eq("pool_id", p.id).eq("user_id", LIVE.uid).maybeSingle(),
    LIVE.sb.rpc("pool_contacts", {p_pool:p.id})
  ]);
  if (!dialogIs(box)) return;   // the student closed it, or opened something else meanwhile
  const mine = both[0], res = both[1], err = mine.error || res.error;
  if (err){
    openDialog(title, '<p style="margin:0">'+esc(liveErr(err))+'</p><div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Close</button><button class="btn btn-primary" type="button" id="ctAgain">Try again</button></div>',
      b => $("#ctAgain", b).addEventListener("click", () => liveContacts(p)));
    return;
  }
  const sharing = !!(mine.data && mine.data.share_phone), open = chatOpen(p);
  const why = r => !open ? "Hidden" : !me.phone ? "Add yours to see theirs" : !sharing ? "Share yours to see theirs" : r.shares ? "No number added" : "Waiting for them";
  const rows = (res.data || []).map(r => '<div class="contact-row"><div class="who">'+avatar(r.user_id,"sm")+'<div><b>'+esc(r.name)+'</b><small>'+(r.user_id === p.host ? "Host" : "Co-rider")+'</small></div></div>'+
    (r.phone && open ? '<span style="display:flex;gap:8px;align-items:center"><small style="font-weight:650;user-select:all">'+esc(r.phone)+'</small><a class="btn btn-ghost btn-sm" href="tel:'+esc(r.phone.replace(/[^+\d]/g, ""))+'" aria-label="Call '+esc(r.name)+'">'+ic("phone",14)+'</a></span>'
             : '<span class="lock">'+ic("lock",14)+why(r)+'</span>')+'</div>').join("")
    || '<p class="hint">No co-riders yet. Contacts appear here once people join.</p>';
  const body = !open ? contactsOver()+rows : '<p class="hint" style="margin:0 0 14px">Numbers are shared only between people on this ride, and only when both of you opt in.</p>'+
    '<label class="toggle-card"><span><b>Share my number with co-riders</b><small>'+(me.phone ? esc(me.phone) : "Add your number in Profile first")+'. You can turn this off at any time.</small></span><span class="switch"><input type="checkbox" role="switch" class="ok" id="shareToggle"'+(sharing ? " checked" : "")+(me.phone ? "" : " disabled")+'></span></label>'+rows+
    (sharing && (res.data || []).some(r => !r.phone && !r.shares) ? askNumber : "");
  openDialog(title, body, b => {
    const mine = dlgTicket; wireAsk(b, p);
    const t = $("#shareToggle", b); if (!t) return;
    t.addEventListener("change", async () => {
      t.disabled = true;
      const up = await LIVE.sb.from("pool_members").update({share_phone:t.checked}).eq("pool_id", p.id).eq("user_id", LIVE.uid);
      if (up.error){ toast(liveErr(up.error)); t.checked = !t.checked; t.disabled = false; return; }
      toast(t.checked ? "Your number is shared with co-riders who also opt in." : "Your number is hidden again.");
      if (dialogIs(mine)){ await liveContacts(p); const again = $("#shareToggle"); if (again) again.focus(); }
    });
  });
}

