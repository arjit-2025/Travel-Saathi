/* ---------- Profile ---------- */
function renderProfile(){
  const body = $("#profileBody");
  if (!me){ body.innerHTML = emptyState("user","Sign in to see your profile","Your verified UPES account, safety contacts and ride history live here.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin">Sign in</button>'); return; }
  const mine = myPools();
  const hosted = mine.filter(p=>p.host==="me").length, joined = mine.filter(p=>p.host!=="me").length;
  const coriders = new Set(); mine.forEach(p => p.members.forEach(m => { if (m!=="me") coriders.add(m); }));
  const genderTxt = {woman:"Woman", man:"Man", other:"Prefer not to say"}[me.gender];
  const left = state.editingProfile ?
    '<form id="pfForm" novalidate><div class="field"><label class="flabel" for="pfName">Name</label><input class="inp" id="pfName" maxlength="30" value="'+esc(me.name)+'"></div>'+
      '<div class="field"><label class="flabel" for="pfPhone">Phone number</label><input class="inp" id="pfPhone" inputmode="tel" maxlength="16" placeholder="+91 98765 43210" value="'+esc(me.phone)+'"></div>'+
      '<div class="row2"><div class="field"><label class="flabel" for="pfCampus">Campus</label><select class="inp" id="pfCampus"><option value="bidholi"'+(me.campus==="bidholi"?" selected":"")+'>Bidholi</option><option value="kandholi"'+(me.campus==="kandholi"?" selected":"")+'>Kandoli</option></select></div>'+
      '<div class="field"><label class="flabel" for="pfGender">Gender</label><select class="inp" id="pfGender"><option value="woman"'+(me.gender==="woman"?" selected":"")+'>Woman</option><option value="man"'+(me.gender==="man"?" selected":"")+'>Man</option><option value="other"'+(me.gender==="other"?" selected":"")+'>Prefer not to say</option></select></div></div>'+
      '<div class="dlg-foot"><button class="btn btn-ghost btn-sm" type="button" id="pfCancel">Cancel</button><button class="btn btn-primary btn-sm" type="submit">Save profile</button></div></form>'
    :
    '<dl class="kv"><dt>Campus</dt><dd>'+PLACES[me.campus].en+'</dd><dt>Email</dt><dd>'+esc(me.email)+'</dd><dt>Phone</dt><dd>'+(me.phone?esc(me.phone):'<span style="color:var(--ink-2)">Not added</span>')+'</dd><dt>Gender</dt><dd>'+genderTxt+'</dd><dt>Age</dt><dd>18+ confirmed</dd><dt>Emergency contact</dt><dd>'+(me.emergency?esc(me.emergency.name):'<span style="color:var(--ink-2)">Not added</span>')+'</dd></dl>'+
    '<button class="btn btn-ghost btn-sm btn-block" type="button" id="pfEdit">'+ic("edit",15)+'Edit profile</button>'+
    '<button class="btn btn-soft btn-sm btn-block pf-signout" type="button" id="pfSignOut">'+ic("logout",15)+'Sign out</button>';
  body.innerHTML =
    '<div class="profile-layout">'+
      '<div>'+
        '<div class="panel"><div class="pf-top">'+avatar("me","lg")+'<div><h2>'+esc(me.name)+'</h2><span class="verified">'+ic("check",13)+'Verified UPES student</span></div></div>'+left+'</div>'+
        '<div class="panel sos-card"><h3>'+ic("phone",17)+'Emergency SOS contact</h3>'+(me.emergency ?
          '<p style="margin:0 0 10px"><b>'+esc(me.emergency.name)+'</b><br><span style="color:var(--ink-2)">'+esc(me.emergency.phone)+'</span></p><button class="btn btn-ghost btn-sm" type="button" id="sosRemove">Remove</button>' :
          '<p class="hint" style="margin:0 0 10px">Someone we can show you a one-tap call button for during a ride.</p><div class="field"><label class="flabel" for="sosName">Name</label><input class="inp" id="sosName" maxlength="30" placeholder="e.g. Mom"></div><div class="field"><label class="flabel" for="sosPhone">Phone</label><input class="inp" id="sosPhone" inputmode="tel" maxlength="16"></div><button class="btn btn-primary btn-sm" type="button" id="sosSave">Add contact</button>')+'</div>'+
      '</div>'+
      '<div>'+
        '<div class="stats">'+
          '<div class="stat c-gold"><span class="si">'+ic("leaf",20)+'</span><b data-kg="'+mine.reduce((t,x)=>t+myCo2(x),0)+'">0 kg</b><small>CO₂ avoided (est.)</small></div>'+
          '<div class="stat c-cobalt"><b data-count="'+joined+'">0</b><small>Pools joined</small></div>'+
          '<div class="stat c-clay"><b data-count="'+hosted+'">0</b><small>Pools hosted</small></div>'+
          '<div class="stat"><b data-count="'+coriders.size+'">0</b><small>Co-riders met</small></div></div>'+
        '<div id="wrapEntry"></div>'+
        '<div class="tabs" role="tablist"><button class="chip" role="tab" type="button" data-ptab="prefs" aria-selected="'+(state.profileTab==="prefs")+'">Preferences and safety</button><button class="chip" role="tab" type="button" data-ptab="history" aria-selected="'+(state.profileTab==="history")+'">My campus rides history ('+mine.length+')</button></div>'+
        '<div class="panel" id="pfTab"></div>'+
      '</div>'+
    '</div>';
  $$("[data-count]", body).forEach(el => countUp(el, +el.dataset.count));
  $$("[data-kg]", body).forEach(el => countUpKg(el, +el.dataset.kg));
  renderWrapEntry();
  const tab = $("#pfTab");
  if (state.profileTab==="history"){
    tab.innerHTML = mine.length ? mine.slice().sort((a,b)=>b.time-a.time).map(p => '<div class="history-item"><div><b>'+esc(routeText(p))+'</b><small>'+fmtDay(p.time)+', '+fmt12(p.time)+', '+(p.host==="me"?"hosted":"joined")+'</small></div><button class="btn btn-ghost btn-sm" type="button" data-act="board" data-id="'+p.id+'">Open</button></div>').join("") :
      emptyState("inbox","No rides yet","Pools you join or start will show up here.",'<a class="btn btn-primary btn-sm btn-find" href="#find">Find a pool</a>').replace('class="empty-state"','class="empty-state" style="border:0"');
  } else {
    tab.innerHTML =
      '<div class="toggle-card pf-theme"><div><b>Appearance</b></div><div class="seg" role="group" aria-label="Appearance">'+
        [["auto","Phone"],["light","Light"],["dark","Dark"]].map(o => '<button type="button" data-theme-set="'+o[0]+'" aria-pressed="'+(themeMode()===o[0])+'">'+o[1]+'</button>').join("")+'</div></div>'+
      '<div class="toggle-card"><div><b>Share my number by default</b></div><label class="switch"><span class="sr">Share by default</span><input type="checkbox" class="ok" id="prShare"'+(me.shareDefault?" checked":"")+'></label></div>'+
      '<div id="pushBox">'+pushCardHtml()+'</div>'+
      (joinEmailsReady() ?
        '<div class="toggle-card"><div><b>Email me when someone joins my pool</b></div><label class="switch"><span class="sr">Join emails</span><input type="checkbox" class="ok" id="prJoins"'+(me.joins!==false?" checked":"")+'></label></div>' : '')+
      (emailsReady() ?
        '<div class="toggle-card"><div><b>Email me about matching pools</b></div><label class="switch"><span class="sr">Email alerts</span><input type="checkbox" class="ok" id="prAlerts"'+(me.alerts!==false?" checked":"")+'></label></div>'+
        '<div class="toggle-card"><div><b>Email me a reminder before my trips</b></div><label class="switch"><span class="sr">Trip reminders</span><input type="checkbox" class="ok" id="prRemind"'+(me.reminders!==false?" checked":"")+'></label></div>'
      : '<div class="toggle-card"><div><b>Also email me about matching pools</b></div><label class="switch"><span class="sr">Email alerts</span><input type="checkbox" class="ok" id="prAlerts"'+(me.alerts!==false?" checked":"")+'></label></div>')+
      (state.blocked.length ? '<h3>'+ic("ban",17)+'Blocked students</h3>'+state.blocked.map(id => '<div class="blocked-row"><span style="display:flex;align-items:center;gap:10px">'+avatar(id,"sm")+esc(nm(id))+'</span><button class="btn btn-ghost btn-sm" type="button" data-unblock="'+id+'">Unblock</button></div>').join("") : '')+
      '<div class="toggle-card pf-help"><div><b>Help shape Travel Saathi</b></div><div class="cta-row">'+
        '<a class="btn btn-ghost btn-sm" href="https://docs.google.com/forms/d/e/1FAIpQLScIXTt7yc54XhZuvXb10nsQozr3Iw3Jg9WQB0ljkUid7njePA/viewform" target="_blank" rel="noopener">Suggestions form</a><a class="btn btn-ghost btn-sm" href="#contact">Contact us</a></div></div>';
    $("#prShare").addEventListener("change", e => { const v = e.target.checked; me.shareDefault = v; if (LIVE.on) liveSavePrefs({share_default:v}, "Saved.", () => { me.shareDefault = !v; }); else toast("Saved."); });
    $("#prAlerts").addEventListener("change", e => { const v = e.target.checked; me.alerts = v; if (LIVE.on) liveSavePrefs({email_alerts:v}, "Saved.", () => { me.alerts = !v; }); else toast("Saved."); });
    bindPushCard(tab);
    const jn = $("#prJoins");
    if (jn) jn.addEventListener("change", e => { const v = e.target.checked; me.joins = v; if (LIVE.on) liveSavePrefs({email_joins:v}, v ? "Saved. We’ll email you when someone joins your pool." : "Saved. No join emails.", () => { me.joins = !v; }); else toast("Saved."); });
    const rm = $("#prRemind");
    if (rm) rm.addEventListener("change", e => { const v = e.target.checked; me.reminders = v; if (LIVE.on) liveSavePrefs({email_reminders:v}, v ? "Saved. We’ll email you before your trips." : "Saved. No trip reminders.", () => { me.reminders = !v; }); else toast("Saved."); });
    $$("[data-unblock]", tab).forEach(b => b.addEventListener("click", () => { if (LIVE.on){ liveUnblock(b.dataset.unblock); return; } state.blocked = state.blocked.filter(x=>x!==b.dataset.unblock); renderProfile(); toast("Unblocked."); }));
  }
  if (state.editingProfile){
    $("#pfCancel").addEventListener("click", () => { state.editingProfile = false; renderProfile(); });
    $("#pfForm").addEventListener("submit", e => { e.preventDefault(); const n = $("#pfName").value.trim(); if (!n){ toast("Add your name."); return; }
      const rawPh = $("#pfPhone").value.trim(), ph = rawPh ? cleanPhone(rawPh) : "";
      if (rawPh && !ph){ toast("That number doesn’t look right. Enter your 10-digit mobile number, or a full number starting with + for other countries."); return; }
      const vals = {name:n, phone:ph, campus:$("#pfCampus").value, gender:$("#pfGender").value};
      if (LIVE.on){ liveSaveProfile(vals); return; }
      Object.assign(me, vals); if (me.gender!=="woman") state.womenMode = false;
      state.editingProfile = false; renderTop(); renderProfile(); toast("Profile saved."); });
  } else { $("#pfEdit").addEventListener("click", () => { state.editingProfile = true; renderProfile(); }); $("#pfSignOut").addEventListener("click", signOut); }
  const ss = $("#sosSave"); if (ss) ss.addEventListener("click", () => { const n = $("#sosName").value.trim(), ph = $("#sosPhone").value.trim(); if (!n || !ph){ toast("Add a name and a phone number."); return; } const old = me.emergency; me.emergency = {name:n, phone:ph}; renderProfile(); if (LIVE.on) liveSavePrefs({emergency_name:n, emergency_phone:ph}, "Emergency contact added.", () => { me.emergency = old; }); else toast("Emergency contact added."); });
  const sr = $("#sosRemove"); if (sr) sr.addEventListener("click", () => { const old = me.emergency; me.emergency = null; renderProfile(); if (LIVE.on) liveSavePrefs({emergency_name:null, emergency_phone:null}, "Emergency contact removed.", () => { me.emergency = old; }); });
}
document.addEventListener("click", e => { const t = e.target.closest("[data-ptab]"); if (t){ state.profileTab = t.dataset.ptab; renderProfile(); } });

