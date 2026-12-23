/* ---------- Contacts & safety ---------- */
/* Numbers show while the pool's chat is open, then they're hidden again (v55, update 18). */
function contactsOver(){ return '<p class="hint" style="margin:0 0 14px">Numbers show only until '+timing("chatGraceHours")+' hours after the ride, so they’re hidden again now.</p>'; }
function openContacts(p){
  if (LIVE.on){ liveContacts(p); return; }
  function body(){
    const rows = p.members.filter(m=>m!=="me").map(m => {
      const u = users[m]; const both = p.shareMe && u.share;
      return '<div class="contact-row"><div class="who">'+avatar(m,"sm")+'<div><b>'+esc(nm(m))+'</b><small>'+(m===p.host?"Host":"Co-rider")+'</small></div></div>'+
        (!chatOpen(p) ? '<span class="lock">'+ic("lock",14)+'Hidden</span>' : both ? '<span style="display:flex;gap:6px;align-items:center"><small style="font-weight:650">'+esc(u.phone)+'</small><button class="btn btn-ghost btn-sm" type="button" disabled aria-label="Call '+esc(nm(m))+', disabled in prototype">'+ic("phone",14)+'</button></span>' :
          '<span class="lock">'+ic("lock",14)+(p.shareMe ? (u.share?"":"Waiting for them") : "Not shared")+'</span>')+'</div>';
    }).join("") || '<p class="hint">No co-riders yet. Contacts appear here once people join.</p>';
    if (!chatOpen(p)) return contactsOver()+rows;
    return '<p class="hint" style="margin:0 0 14px">Numbers are shared only between people on this ride, and only when both of you opt in.</p>'+
      '<div class="toggle-card"><div><b>Share my number with co-riders</b><small>'+(me.phone?esc(me.phone):"Add your number in Profile first")+'. You can turn this off at any time.</small></div><label class="switch"><span class="sr">Share my number</span><input type="checkbox" class="ok" id="shareToggle"'+(p.shareMe?" checked":"")+(me.phone?"":" disabled")+'></label></div>'+rows+
      '<p class="proto">Prototype: numbers are fake and calls are disabled.</p>';
  }
  openDialog(ic("phone",22)+" Contacts for this ride", body(), function wire(b){
    const t = $("#shareToggle", b); if (t) t.addEventListener("change", () => { p.shareMe = t.checked; $("#dlgBody").innerHTML = body(); wire($("#dlgBody")); toast(p.shareMe?"Your number is shared with co-riders who also opt in.":"Your number is hidden again."); });
  });
}
/* People who left this pool before the ride (v55, update 18): someone who joins, reads the chat and leaves again can still
   be reported and blocked. [{user_id, name}] */
async function ridersWhoLeft(p){
  if (!LIVE.on) return (p.left || []).map(id => ({user_id:id, name:nm(id)}));
  try { const r = await LIVE.sb.rpc("riders_who_left", {p_pool:p.id}); return (!r.error && r.data) || []; } catch(e){ return []; }
}
function openSafety(p){
  const people = p.members.filter(m=>m!=="me"), names = {};
  const blockBtn = (id, name) => '<button class="btn btn-danger btn-sm" type="button" data-block="'+esc(id)+'">Block '+esc(name.split(" ")[0])+'</button>';
  const mine = openDialog(ic("shield",22)+" Safety centre",
    '<div class="sos-box"><b>'+ic("phone",16)+'In an emergency, call now</b><p>Travel Saathi doesn’t track rides live. Call these numbers directly.</p><div class="cta-row"><a class="btn btn-danger btn-sm" href="tel:112">Call 112, national emergency</a><a class="btn btn-danger btn-sm" href="tel:1091">Call 1091, women’s helpline</a></div></div>'+
    '<h3 style="display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:1.05rem">'+ic("flag",17)+'Report a problem</h3>'+
    '<div class="field"><label class="flabel" for="rpReason">What happened</label><select class="inp" id="rpReason"><option>Harassment or unsafe behaviour</option><option>Unsafe driving</option><option>Didn’t show up</option><option>Overcharging</option><option>Fake or suspicious profile</option><option>Shouldn’t be in a women-only pool</option><option>Something else</option></select></div>'+
    '<div class="field"><label class="flabel" for="rpWho">Who it’s about</label><select class="inp" id="rpWho"><option value="">No specific person</option>'+people.map(m=>'<option value="'+m+'">'+esc(nm(m))+'</option>').join("")+'</select></div>'+
    '<div class="field"><label class="flabel" for="rpText">Details (optional)</label><textarea class="inp" id="rpText" maxlength="500"></textarea></div>'+
    '<button class="btn btn-primary btn-block" type="button" id="rpSend">Send report</button>'+
    '<div id="sfBlock"'+(people.length ? '' : ' hidden')+'><h3 style="display:flex;align-items:center;gap:8px;margin:20px 0 6px;font-size:1.05rem">'+ic("ban",17)+'Block someone</h3><p class="hint" style="margin:0 0 10px">You won’t see each other’s pools any more, and neither of you can join a pool the other is in.</p><div class="cta-row">'+people.map(m => blockBtn(m, nm(m))).join("")+'</div></div>',
    b => {
      $("#rpSend", b).addEventListener("click", () => {
        if (LIVE.on){ liveReport(p, $("#rpWho", b).value, $("#rpReason", b).value, $("#rpText", b).value.trim()); closeDialog(); return; }
        closeDialog(); toast("Report sent. The Travel Saathi team reviews every report."); });
      $("#sfBlock", b).addEventListener("click", e => {
        const btn = e.target.closest("[data-block]"); if (!btn) return;
        const id = btn.dataset.block;
        if (LIVE.on){ closeDialog(); liveBlock(id, names[id]); return; }
        if (state.blocked.indexOf(id)<0) state.blocked.push(id);
        closeDialog(); toast(nm(id)+" is blocked. You can undo this in Profile.", {label:"Undo", fn:()=>{ state.blocked = state.blocked.filter(x=>x!==id); renderView(); }});
        renderView();
      });
    });
  ridersWhoLeft(p).then(list => {
    if (!dialogIs(mine)) return;
    list.filter(x => people.indexOf(x.user_id) < 0).forEach(x => {
      names[x.user_id] = x.name;
      $("#rpWho").insertAdjacentHTML("beforeend", '<option value="'+esc(x.user_id)+'">'+esc(x.name)+' (left this pool)</option>');
      $("#sfBlock .cta-row").insertAdjacentHTML("beforeend", blockBtn(x.user_id, x.name)); $("#sfBlock").hidden = false;
    });
  });
}

