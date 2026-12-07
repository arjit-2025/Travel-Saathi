/* ---------- Contacts & safety ---------- */
function openContacts(p){
  if (LIVE.on){ liveContacts(p); return; }
  function body(){
    const rows = p.members.filter(m=>m!=="me").map(m => {
      const u = users[m]; const both = p.shareMe && u.share;
      return '<div class="contact-row"><div class="who">'+avatar(m,"sm")+'<div><b>'+esc(nm(m))+'</b><small>'+(m===p.host?"Host":"Co-rider")+'</small></div></div>'+
        (both ? '<span style="display:flex;gap:6px;align-items:center"><small style="font-weight:650">'+esc(u.phone)+'</small><button class="btn btn-ghost btn-sm" type="button" disabled aria-label="Call '+esc(nm(m))+', disabled in prototype">'+ic("phone",14)+'</button></span>' :
          '<span class="lock">'+ic("lock",14)+(p.shareMe ? (u.share?"":"Waiting for them") : "Not shared")+'</span>')+'</div>';
    }).join("") || '<p class="hint">No co-riders yet. Contacts appear here once people join.</p>';
    return '<p class="hint" style="margin:0 0 14px">Numbers are shared only between people on this ride, and only when both of you opt in.</p>'+
      '<div class="toggle-card"><div><b>Share my number with co-riders</b><small>'+(me.phone?esc(me.phone):"Add your number in Profile first")+'. You can turn this off at any time.</small></div><label class="switch"><span class="sr">Share my number</span><input type="checkbox" class="ok" id="shareToggle"'+(p.shareMe?" checked":"")+(me.phone?"":" disabled")+'></label></div>'+rows+
      '<p class="proto">Prototype: numbers are fake and calls are disabled.</p>';
  }
  openDialog(ic("phone",22)+" Contacts for this ride", body(), function wire(b){
    const t = $("#shareToggle", b); if (t) t.addEventListener("change", () => { p.shareMe = t.checked; $("#dlgBody").innerHTML = body(); wire($("#dlgBody")); toast(p.shareMe?"Your number is shared with co-riders who also opt in.":"Your number is hidden again."); });
  });
}
function openSafety(p){
  const people = p.members.filter(m=>m!=="me");
  openDialog(ic("shield",22)+" Safety centre",
    '<div class="sos-box"><b>'+ic("phone",16)+'In an emergency, call now</b><p>Travel Saathi doesn’t track rides live. Call these numbers directly.</p><div class="cta-row"><a class="btn btn-danger btn-sm" href="tel:112">Call 112, national emergency</a><a class="btn btn-danger btn-sm" href="tel:1091">Call 1091, women’s helpline</a></div></div>'+
    '<h3 style="display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:1.05rem">'+ic("flag",17)+'Report a problem</h3>'+
    '<div class="field"><label class="flabel" for="rpReason">What happened</label><select class="inp" id="rpReason"><option>Harassment or unsafe behaviour</option><option>Unsafe driving</option><option>Didn’t show up</option><option>Overcharging</option><option>Fake or suspicious profile</option><option>Shouldn’t be in a women-only pool</option><option>Something else</option></select></div>'+
    '<div class="field"><label class="flabel" for="rpWho">Who it’s about</label><select class="inp" id="rpWho"><option value="">No specific person</option>'+people.map(m=>'<option value="'+m+'">'+esc(nm(m))+'</option>').join("")+'</select></div>'+
    '<div class="field"><label class="flabel" for="rpText">Details (optional)</label><textarea class="inp" id="rpText" maxlength="500"></textarea></div>'+
    '<button class="btn btn-primary btn-block" type="button" id="rpSend">Send report</button>'+
    (people.length?'<h3 style="display:flex;align-items:center;gap:8px;margin:20px 0 6px;font-size:1.05rem">'+ic("ban",17)+'Block someone</h3><p class="hint" style="margin:0 0 10px">Blocked students can’t join pools you’re in, and you won’t see pools they host.</p><div class="cta-row">'+people.map(m=>'<button class="btn btn-danger btn-sm" type="button" data-block="'+m+'">Block '+esc(firstName(m))+'</button>').join("")+'</div>':''),
    b => {
      $("#rpSend", b).addEventListener("click", () => {
        if (LIVE.on){ liveReport(p, $("#rpWho", b).value, $("#rpReason", b).value, $("#rpText", b).value.trim()); closeDialog(); return; }
        closeDialog(); toast("Report sent. The Travel Saathi team reviews every report."); });
      $$("[data-block]", b).forEach(btn => btn.addEventListener("click", () => {
        const id = btn.dataset.block;
        if (LIVE.on){ closeDialog(); liveBlock(id); return; }
        if (state.blocked.indexOf(id)<0) state.blocked.push(id);
        closeDialog(); toast(nm(id)+" is blocked. You can undo this in Profile.", {label:"Undo", fn:()=>{ state.blocked = state.blocked.filter(x=>x!==id); renderView(); }});
        renderView();
      }));
    });
}

