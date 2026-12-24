/* ---------- Contacts & safety ---------- */
/* Numbers show while the pool's chat is open, then they're hidden again (v55, update 18). */
function contactsOver(){ return '<p class="hint" style="margin:0 0 14px">Numbers show only until '+timing("chatGraceHours")+' hours after the ride, so they’re hidden again now.</p>'; }
/* The switch "Share my number", in the box to join and at the end of Start (v57): inside Contacts, everybody found it too late. It
   stands as in Profile, and nothing is asked of a student without a number. */
function shareSwitch(id){
  return !me || !me.phone ? "" : '<label class="toggle-card share-card"><span><b>Share my number</b><small>'+esc(me.phone)+'. Only co-riders who share theirs see it.</small></span><span class="switch"><input type="checkbox" role="switch" class="ok" id="'+id+'"'+(me.shareDefault ? " checked" : "")+'></span></label>';
}
const shareChosen = id => { const s = $("#"+id); return s ? s.checked : !!me && me.shareDefault; };
/* You share yours, and someone else doesn't: until v57 all you could do was wait, and nobody knew. */
const ASK_NUMBER = "Could you share your number for this ride? The switch is under Contacts, here at the top of the chat.";
const askNumber = '<div class="ask-number"><p class="hint">“'+ASK_NUMBER+'”</p><button class="btn btn-ghost btn-sm" type="button" id="askNumber">Ask that in the chat</button></div>';
function wireAsk(b, p){ const x = $("#askNumber", b); if (x) x.addEventListener("click", () => { closeDialog(); state.boardPool = p.id; state.boardTab = "chat"; go("board"); sendMsg(p, ASK_NUMBER); }); }
function openContacts(p){
  if (LIVE.on){ liveContacts(p); return; }
  function body(){
    const rows = p.members.filter(m=>m!=="me" && !isGone(m)).map(m => {
      const u = users[m]; const both = p.shareMe && u.share;
      return '<div class="contact-row"><div class="who">'+avatar(m,"sm")+'<div><b>'+esc(nm(m))+'</b><small>'+(m===p.host?"Host":"Co-rider")+'</small></div></div>'+
        (!chatOpen(p) ? '<span class="lock">'+ic("lock",14)+'Hidden</span>' : both ? '<span style="display:flex;gap:6px;align-items:center"><small style="font-weight:650">'+esc(u.phone)+'</small><button class="btn btn-ghost btn-sm" type="button" disabled aria-label="Call '+esc(nm(m))+', disabled in prototype">'+ic("phone",14)+'</button></span>' :
          '<span class="lock">'+ic("lock",14)+(p.shareMe ? (u.share?"":"Waiting for them") : "Not shared")+'</span>')+'</div>';
    }).join("") || '<p class="hint">No co-riders yet. Contacts appear here once people join.</p>';
    if (!chatOpen(p)) return contactsOver()+rows;
    const ask = p.shareMe && p.members.some(m => m !== "me" && !users[m].share) ? askNumber : "";
    return '<p class="hint" style="margin:0 0 14px">Numbers are shared only between people on this ride, and only when both of you opt in.</p>'+
      '<label class="toggle-card"><span><b>Share my number with co-riders</b><small>'+(me.phone?esc(me.phone):"Add your number in Profile first")+'. You can turn this off at any time.</small></span><span class="switch"><input type="checkbox" role="switch" class="ok" id="shareToggle"'+(p.shareMe?" checked":"")+(me.phone?"":" disabled")+'></span></label>'+rows+ask+
      '<p class="proto">Prototype: numbers are fake and calls are disabled.</p>';
  }
  openDialog(ic("phone",22)+" Contacts for this ride", body(), function wire(b){
    wireAsk(b, p);
    const t = $("#shareToggle", b); if (t) t.addEventListener("change", () => { p.shareMe = t.checked; $("#dlgBody").innerHTML = body(); wire($("#dlgBody")); $("#shareToggle").focus(); toast(p.shareMe?"Your number is shared with co-riders who also opt in.":"Your number is hidden again."); });
  });
}
/* People who left this pool before the ride (v55, update 18): someone who joins, reads the chat and leaves again can still
   be reported and blocked. [{user_id, name}], or null when the list didn't load. */
async function ridersWhoLeft(p){
  if (!LIVE.on) return (p.left || []).map(id => ({user_id:id, name:nm(id)}));
  const r = await LIVE.sb.rpc("riders_who_left", {p_pool:p.id}); return r.error ? null : r.data || [];
}
/* The numbers to call, and your own emergency contact from Profile as a third button (v56). */
function callsHTML(){
  const c = me && me.emergency && dialable(me.emergency.phone) ? me.emergency : null, call = (to, who, what) => '<a class="btn btn-danger" href="tel:'+dialable(to)+'">'+ic("phone",20)+'<span><strong>Call '+who+'</strong> <small>'+what+'</small></span></a>';
  return '<div class="sos-calls">'+call("112", "112", "National emergency")+call("181", "181", "Women’s helpline")+(c ? call(c.phone, esc(c.name), "Your emergency contact") : '')+'</div>'+
    (c ? '' : '<p>Someone you trust can have a call button here, too. <button class="link-btn" type="button" id="sosAdd">Add an emergency contact</button></p>');
}
function openSafety(p){
  const people = p.members.filter(m => m !== "me" && !isGone(m)), gone = p.members.some(isGone), names = {};
  const blockBtn = (id, name) => '<button class="btn btn-danger btn-sm" type="button" data-block="'+esc(id)+'">Block '+esc(name.split(" ")[0])+'</button>';
  const mine = openDialog(ic("shield",22)+" Safety centre",
    '<div class="sos-box"><b>'+ic("phone",16)+'In an emergency, call now</b><p>Travel Saathi doesn’t track rides live. Call these numbers directly.</p>'+callsHTML()+'</div>'+
    '<h3 class="box-h">'+ic("flag",17)+'Report a problem</h3>'+
    '<div class="field"><label class="flabel" for="rpReason">What happened</label><select class="inp" id="rpReason"><option>Harassment or unsafe behaviour</option><option>Unsafe driving</option><option>Didn’t show up</option><option>Overcharging</option><option>Fake or suspicious profile</option><option>Shouldn’t be in a women-only pool</option><option>Something else</option></select></div>'+
    '<div class="field"><label class="flabel" for="rpWho">Who it’s about</label><select class="inp" id="rpWho"><option value="">No specific person</option>'+people.map(m=>'<option value="'+m+'">'+esc(nm(m))+'</option>').join("")+(gone ? '<option value="gone">Someone who has deleted their account</option>' : '')+'</select></div>'+
    '<div class="field"><label class="flabel" for="rpText">Details (optional)</label><textarea class="inp" id="rpText" maxlength="500"></textarea></div>'+
    '<button class="btn btn-primary btn-block" type="button" id="rpSend">Send report</button>'+
    '<div id="sfBlock"'+(people.length ? '' : ' hidden')+'><h3 class="box-h">'+ic("ban",17)+'Block someone</h3><p class="hint">You won’t see each other’s pools any more, and neither of you can join a pool the other is in.</p><div class="cta-row">'+people.map(m => blockBtn(m, nm(m))).join("")+'</div></div>',
    b => {
      const add = $("#sosAdd", b); if (add) add.addEventListener("click", () => { closeDialog(); go("profile"); setTimeout(() => $("#sosName").focus(), 150); });
      $("#rpSend", b).addEventListener("click", async e => {
        if (LIVE.on){   // what they wrote stays in the box until the report has arrived
          const done = working(e.currentTarget, "Sending…");
          const who = $("#rpWho", b).value;   // about a deleted account: the site owner still has the name for a while (admin_reports)
          if (!(await liveReport(p, who, $("#rpReason", b).value+(who === "gone" ? " (deleted account)" : ""), $("#rpText", b).value.trim()))){ done(); return; }
        }
        if (!LIVE.on || dialogIs(mine)) closeDialog();
        toast("Report sent. The Travel Saathi team reviews every report."); });
      $("#sfBlock", b).addEventListener("click", e => {
        const btn = e.target.closest("[data-block]"); if (!btn) return;
        const id = btn.dataset.block;
        if (LIVE.on){ liveBlock(id, names[id], mine, btn); return; }
        if (state.blocked.indexOf(id)<0) state.blocked.push(id);
        closeDialog(); toast(nm(id)+" is blocked. You can undo this in Profile.", {label:"Undo", fn:()=>{ state.blocked = state.blocked.filter(x=>x!==id); renderView(); }});
        renderView();
      });
    });
  ridersWhoLeft(p).then(list => {
    if (!dialogIs(mine)) return;
    if (!list){ $("#sfBlock").insertAdjacentHTML("afterend", '<p class="hint">Is it about someone who has left this pool? Their name didn’t load. Close this box and open it again to try once more.</p>'); return; }
    list.filter(x => people.indexOf(x.user_id) < 0).forEach(x => {
      names[x.user_id] = x.name;
      $("#rpWho").insertAdjacentHTML("beforeend", '<option value="'+esc(x.user_id)+'">'+esc(x.name)+' (left this pool)</option>');
      $("#sfBlock .cta-row").insertAdjacentHTML("beforeend", blockBtn(x.user_id, x.name)); $("#sfBlock").hidden = false;
    });
  });
}

