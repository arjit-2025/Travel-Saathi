/* One line for each co-rider: the number, or why there's none. list: [{user_id, name, phone, shares}] */
function contactRows(p, list, sharing, open){
  const why = r => !open ? "Hidden" : !me.phone ? "Add yours to see theirs" : !sharing ? "Share yours to see theirs" : r.shares ? "No number added" : "Waiting for them";
  return list.map(r => '<div class="contact-row"><div class="who">'+avatar(r.user_id,"sm")+'<div><b>'+esc(r.name)+'</b><small>'+(r.user_id === p.host ? "Host" : "Co-rider")+'</small></div></div>'+
    (r.phone && open ? '<span style="display:flex;gap:8px;align-items:center"><small style="font-weight:650;user-select:all">'+esc(r.phone)+'</small><a class="btn btn-ghost btn-sm" href="tel:'+esc(r.phone.replace(/[^+\d]/g, ""))+'" aria-label="Call '+esc(r.name)+'">'+ic("phone",14)+'</a></span>'
             : '<span class="lock">'+ic("lock",14)+why(r)+'</span>')+'</div>').join("")
    || '<p class="hint">'+(p.members.some(isGone) ? "Everyone else on this ride has deleted their account." : "No co-riders yet. Contacts appear here once people join.")+'</p>';
}
/* Without a connection: the numbers this phone has. */
function savedContacts(p){
  const n = NUMBERS[p.id], at = new Date(n.at);
  return '<p class="hint" style="margin:0 0 14px">No connection. These are the numbers your '+device()+' saved at '+fmt12(at)+(fmtDay(at) === "Today" ? "" : ", "+dayWords(at))+'. Calls work without internet.</p>'+
    contactRows(p, n.rows.map(r => ({user_id:r.id, name:nm(r.id), phone:r.phone, shares:r.shares})), n.sharing, true);
}
/* phone numbers: the box opens at once, the numbers follow */
async function liveContacts(p){
  const title = ic("phone",22)+" Contacts for this ride";
  if (offline() && NUMBERS[p.id] && chatOpen(p)){ openDialog(title, savedContacts(p)); return; }
  // after its own switch was tapped, the box stays as it is until the new numbers are here
  const box = $("#dlg").open && $("#shareToggle") ? dlgTicket : openDialog(title, ghostRows(Math.max(1, p.members.length - 1)));
  const both = await contactsOf(p); takeNumbers(p, both);   // this phone keeps them for when there's no signal (425)
  if (!dialogIs(box)) return;   // the student closed it, or opened something else meanwhile
  const mine = both[0], res = both[1], err = mine.error || res.error;
  if (err){
    const kept = noAnswer(err) && NUMBERS[p.id] && chatOpen(p);
    openDialog(title, (kept ? savedContacts(p) : '<p style="margin:0">'+esc(liveErr(err))+'</p>')+'<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Close</button><button class="btn btn-primary" type="button" id="ctAgain">Try again</button></div>',
      b => $("#ctAgain", b).addEventListener("click", () => liveContacts(p)));
    return;
  }
  const sharing = !!(mine.data && mine.data.share_phone), open = chatOpen(p);
  const rows = contactRows(p, res.data || [], sharing, open);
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

