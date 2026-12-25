/* ---------- Profile ----------
   Drawn in parts (v56): neither a refresh nor a tapped switch rewrites a form someone is typing in. */
/* The switches in Settings: [id, words, field in me, column in profile_private, what a toast says when it goes on, and off, small words] */
const SWITCHES = [
  ["prShare", "Share my number by default", "shareDefault", "share_default", "Saved. New pools start with your number shared.", "Saved. Your number stays hidden until you share it."],
  ["prJoins", "Email me when someone joins my pool", "joins", "email_joins", "Saved. We’ll email you when someone joins your pool.", "Saved. No join emails."],
  ["prAlerts", "Email me about matching pools", "alerts", "email_alerts", "Saved. We’ll email you about matching pools.", "Saved. No emails about matching pools."],
  ["prRemind", "Email me a reminder before my trips, and when one is cancelled", "reminders", "email_reminders", "Saved. We’ll email you about your trips.", "Saved. No emails about your trips."]];
/* It stands with the phone notifications (pushCardHtml, 160), and only while they're on. */
const CHAT_SWITCH = ["prChats", "Messages in my pools", "chats", "push_messages", "Saved. Your phone tells you when a co-rider writes.", "Saved. Your phone stays quiet about messages.",
  "Your phone tells you when a co-rider writes, also when the app is closed."];
const switchHTML = s => '<label class="toggle-card">'+(s[6] ? '<span><b>'+s[1]+'</b><small>'+s[6]+'</small></span>' : '<b>'+s[1]+'</b>')+'<span class="switch"><input type="checkbox" role="switch" id="'+s[0]+'"></span></label>';
const PROFILE_FRAME = '<div id="pfAdmin"></div><div class="profile-layout"><div><div class="panel" id="pfCard"></div><div class="panel sos-card" id="pfSos"></div></div>'+
  '<div><div id="pfStats"></div><div id="pfThanks"></div><div id="wrapEntry"></div><div class="tabs" role="tablist" aria-label="Profile" id="pfTabs"></div><div class="panel" role="tabpanel" id="pfTab"></div></div></div>';
const switchName = s => s[1]+(s[0] === "prRemind" && hasFeature("moveEmails") ? " or moved" : "");
const SETTINGS = '<div id="pfApp"></div><div id="pfData"></div><div id="pfLooks"></div>'+switchHTML(SWITCHES[0])+'<div id="pushBox"></div>'+SWITCHES.slice(1).map(switchHTML).join("")+'<div id="pfBlocked"></div>'+
  '<div class="toggle-card pf-help"><b>Help shape Travel Saathi</b><div class="cta-row"><a class="btn btn-ghost btn-sm" href="https://docs.google.com/forms/d/e/1FAIpQLScIXTt7yc54XhZuvXb10nsQozr3Iw3Jg9WQB0ljkUid7njePA/viewform" target="_blank" rel="noopener">Suggestions form</a><a class="btn btn-ghost btn-sm" href="#contact">Contact us</a></div></div>';
const PHONE_HELP = "That number doesn’t look right. Enter your 10-digit mobile number, or a full number starting with + for other countries.";

function renderProfile(){
  const body = $("#profileBody");
  if (!me){ paint(body, waitForMe() || emptyState("Sign in to see your profile","Your verified UPES account, emergency contact and ride history live here.",'<button class="btn btn-primary btn-sm" type="button" data-act="signin">Sign in</button>')); return; }
  paint(body, PROFILE_FRAME);
  paint($("#pfAdmin"), adminAllowed() ? adminCardHTML() : ""); if (adminAllowed()) admCount();
  if (!state.editingProfile) paint($("#pfCard"), profileCard());
  else if (!$("#pfForm")) paint($("#pfCard"), profileForm());   // an open form is left alone
  paint($("#pfSos"), sosCard());
  paint($("#pfThanks"), thanksCardHTML());
  if (state.profileTab !== "history") drawSettings();
  withHistory("profile", drawMyHistory);
}
const pfTop = () => '<div class="pf-top">'+avatar("me","lg")+'<div><h2>'+esc(me.name)+'</h2><span class="verified">'+ic("check",13)+'Verified UPES student</span></div></div>';
function profileCard(){
  const row = (name, value) => '<dt>'+name+'</dt><dd>'+value+'</dd>';
  return pfTop()+'<dl class="kv">'+row("Campus", PLACES[me.campus].en)+row("Email", esc(me.email).replace("@", "@<wbr>"))+row("Phone", me.phone ? esc(me.phone) : '<span class="none">Not added</span>')+
      row("Gender", {woman:"Woman", man:"Man", other:"Prefer not to say"}[me.gender])+row("Age", "18+ confirmed")+'</dl>'+
    '<button class="btn btn-ghost btn-sm btn-block" type="button" id="pfEdit">'+ic("edit",15)+'Edit profile</button>'+
    '<button class="btn btn-soft btn-sm btn-block pf-signout" type="button" id="pfSignOut">'+ic("logout",15)+'Sign out</button>';
}
function profileForm(){
  const pick = (id, label, now, list) => '<div class="field"><label class="flabel" for="'+id+'">'+label+'</label><select class="inp" id="'+id+'">'+list.map(o => '<option value="'+o[0]+'"'+(o[0] === now ? " selected" : "")+'>'+o[1]+'</option>').join("")+'</select></div>';
  return pfTop()+'<form id="pfForm" tabindex="-1" aria-label="Edit profile" novalidate><div class="field"><label class="flabel" for="pfName">Name</label><input class="inp" id="pfName" maxlength="30" autocomplete="name" value="'+esc(me.name)+'"></div>'+
    '<div class="field"><label class="flabel" for="pfPhone">Phone number</label><input class="inp" id="pfPhone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" placeholder="+91 98765 43210" value="'+esc(me.phone)+'"></div>'+
    '<div class="row2">'+pick("pfCampus", "Campus", me.campus, [["bidholi","Bidholi"],["kandholi","Kandoli"]])+pick("pfGender", "Gender", me.gender, [["woman","Woman"],["man","Man"],["other","Prefer not to say"]])+'</div>'+
    '<div class="dlg-foot"><button class="btn btn-ghost btn-sm" type="button" id="pfCancel">Cancel</button><button class="btn btn-primary btn-sm" type="submit">Save profile</button></div></form>';
}
/* The person to call in an emergency: their call button is in the Safety centre of every pool chat (callsHTML, 250). */
function sosCard(){
  const c = me.emergency;
  return '<h2 class="box-h">'+ic("phone",17)+'Emergency contact</h2>'+(c ?
    '<p class="sos-who"><b>'+esc(c.name)+'</b><span>'+esc(c.phone)+'</span></p><p class="hint">Their call button is under Safety in all your pool chats.</p>'+
      '<div class="cta-row">'+(dialable(c.phone) ? '<a class="btn btn-ghost btn-sm" href="tel:'+dialable(c.phone)+'">'+ic("phone",15)+'Call</a>' : '')+'<button class="btn btn-ghost btn-sm" type="button" id="sosRemove">Remove</button></div>' :
    '<p class="hint">Someone you trust, like a parent. Under Safety in all your pool chats you then have a button to call them. Only you see their number.</p>'+
      '<form id="sosForm" novalidate><div class="field"><label class="flabel" for="sosName">Name</label><input class="inp" id="sosName" maxlength="30" autocomplete="off" placeholder="e.g. Mom"></div><div class="field"><label class="flabel" for="sosPhone">Phone</label><input class="inp" id="sosPhone" type="tel" inputmode="tel" maxlength="16" autocomplete="off"></div>'+
      '<button class="btn btn-primary btn-sm" type="submit">Add contact</button></form>');
}
/* A number as a phone dials it; "" when there's nothing to dial. */
function dialable(v){ const n = String(v || "").replace(/[^+\d]/g, ""); return n.length > 2 ? n : ""; }
/* An emergency contact's number can also be a landline, with its area code: 0135 277 0137. */
function anyPhone(v){ const d = String(v || "").replace(/\D/g, ""); return cleanPhone(v) || (/^0\d{10}$/.test(d) ? d : ""); }

/* ---------- the two tabs ---------- */
function drawSettings(){
  paint($("#pfTab"), SETTINGS); renderAppCard();
  paint($("#pfData"), dataCard());
  paint($("#pfLooks"), '<div class="toggle-card pf-theme"><b>Appearance</b><div class="seg" role="group" aria-label="Appearance">'+
    [["auto","Phone"],["light","Light"],["dark","Dark"]].map(o => '<button type="button" data-theme-set="'+o[0]+'" aria-pressed="'+(themeMode()===o[0])+'">'+o[1]+'</button>').join("")+'</div></div>'+lookCardHTML());
  SWITCHES.forEach(s => { $("#"+s[0]).checked = !!(me[s[2]] == null ? ME_DEFAULTS[s[2]] : me[s[2]]); });
  $("#prRemind").closest("label").querySelector("b").textContent = switchName(SWITCHES[3]);
  renderPushBits();
  paint($("#pfBlocked"), state.blocked.length ? '<h2 class="box-h">'+ic("ban",17)+'Blocked students</h2>'+state.blocked.map(id => '<div class="blocked-row"><span>'+avatar(id,"sm")+esc(nm(id))+'</span><button class="btn btn-ghost btn-sm" type="button" data-unblock="'+esc(id)+'">Unblock</button></div>').join("") :
    LIVE.lost.blocks ? '<p class="hint">The list of students you’ve blocked didn’t load. They stay blocked. <button class="link-btn" type="button" data-act="retry">Try again</button></p>' : "");
}
/* Everything that needs the finished rides (withHistory, 230): the numbers, Saathi Wrapped and the history tab. */
function drawMyHistory(older){
  const rides = finishedRides(older), past = state.profileTab === "history", s = myWrap(older);
  paintTabs($("#pfTabs"), "ptab", [["prefs", "Settings"], ["history", withCount("Ride history", older ? rides.length : null)]], past ? "history" : "prefs", "pfTab");
  paintSums($("#pfStats"), older);
  paint($("#wrapEntry"), s ? wrapEntryHTML(s) : "");
  if (past) paint($("#pfTab"), rideRows(rides, older) || emptyState("No rides yet","Pools you join or start show up here once they’ve left.",FIND_LINK));
}

/* ---------- what's tapped, switched and sent on this page ---------- */
document.addEventListener("click", e => { const t = e.target.closest("[data-ptab]"); if (t){ state.profileTab = t.dataset.ptab; renderProfile(); } });
$("#profileBody").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b || !me) return;
  if (b.id === "pfEdit"){ state.editingProfile = true; renderProfile(); $("#pfForm").focus(); }
  else if (b.id === "pfCancel"){ state.editingProfile = false; renderProfile(); $("#pfEdit").focus(); }
  else if (b.id === "pfSignOut") signOut();
  else if (b.id === "sosRemove") removeEmergency();
  else if ("wrapOpen" in b.dataset) openWrap(myWrap(ridesNow()));
  else if (b.dataset.unblock){
    if (LIVE.on){ liveUnblock(b.dataset.unblock, b); return; }
    state.blocked = state.blocked.filter(x => x !== b.dataset.unblock); renderProfile(); toast("Unblocked.");
  }
});
$("#profileBody").addEventListener("change", e => {
  const s = SWITCHES.concat([CHAT_SWITCH]).find(x => x[0] === e.target.id); if (!s || !me) return;
  const who = me, on = e.target.checked, was = who[s[2]], said = on ? s[4] : s[5]; who[s[2]] = on;
  if (LIVE.on) liveSavePrefs({[s[3]]:on}, said, () => { who[s[2]] = was; }); else toast(said);
});
$("#profileBody").addEventListener("submit", e => {
  e.preventDefault(); if (!me) return;
  if (e.target.id === "sosForm") addEmergency(e.target); else if (e.target.id === "pfForm") saveProfile();
});
function saveProfile(){
  const n = $("#pfName").value.trim(), typed = $("#pfPhone").value.trim(), ph = typed ? cleanPhone(typed) : "";
  if (!n){ toast("Add your name."); $("#pfName").focus(); return; }
  if (typed && !ph){ toast(PHONE_HELP); $("#pfPhone").focus(); return; }
  const vals = {name:n, phone:ph, campus:$("#pfCampus").value, gender:$("#pfGender").value};
  if (LIVE.on){ liveSaveProfile(vals); return; }
  Object.assign(me, vals); if (me.gender !== "woman") state.womenMode = false;
  state.editingProfile = false; renderTop(); renderProfile(); toast("Profile saved.");
}
async function addEmergency(form){
  const n = $("#sosName").value.trim(), ph = anyPhone($("#sosPhone").value);
  if (!n){ toast("Add their name."); $("#sosName").focus(); return; }
  if (!ph){ toast("That number doesn’t look right. Enter a 10-digit mobile number, or a landline with its area code."); $("#sosPhone").focus(); return; }
  const who = me, said = n+" is your emergency contact. Their call button is under Safety in your pool chats.";
  if (LIVE.on){   // what's typed stays in the form until it's saved
    const done = working($('button[type="submit"]', form), "Saving…");
    if (!(await liveSavePrefs({emergency_name:n, emergency_phone:ph}, said, done))) return;
  } else toast(said);
  who.emergency = {name:n, phone:ph}; if (me === who && state.view === "profile") renderProfile();
}
function removeEmergency(){
  const who = me, was = me.emergency; me.emergency = null; renderProfile();
  if (LIVE.on) liveSavePrefs({emergency_name:null, emergency_phone:null}, "Emergency contact removed.", () => { who.emergency = was; }); else toast("Emergency contact removed.");
}
