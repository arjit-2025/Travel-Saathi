/* sign-in */
async function liveSendCode(email, errEl){
  const form = $("#siEmailForm"), er = errEl || $("#siEmailErr");
  liveBusy(form, true, botCheckOn() && !BOT.token ? "Checking..." : "Sending...");
  // the bot check (415-live-botcheck): null = switched off, "" = it didn't finish
  const token = await botToken();
  if (token === ""){ liveBusy(form, false); er.textContent = "We couldn’t check that you’re a person. If a tick box shows below, tick it, then try again."; er.hidden = false; return; }
  const sendBtn = form.querySelector('button[type="submit"]'); if (sendBtn) sendBtn.textContent = "Sending...";
  const opts = {shouldCreateUser:true}; if (token) opts.captchaToken = token;
  const res = await LIVE.sb.auth.signInWithOtp({email:email, options:opts});
  botUsed();
  liveBusy(form, false);
  if (res.error){ er.textContent = liveErr(res.error); er.hidden = false; return; }
  LIVE.codeSentAt = Date.now();
  $("#siCodeHint").textContent = "We emailed a sign-in code to "+email+". Check your inbox and your spam folder.";
  siStep(2); paintResend(); if (errEl) toast("New code sent."); setTimeout(() => $("#siCode").focus(), 40);
}
async function liveVerify(code){
  const form = $("#siCodeForm"), er = $("#siCodeErr"), email = $("#siEmail").value.trim().toLowerCase();
  liveBusy(form, true, "Checking...");
  LIVE.authBusy = true;
  let res = await LIVE.sb.auth.verifyOtp({email:email, token:code, type:"email"});
  if (res.error){ const again = await LIVE.sb.auth.verifyOtp({email:email, token:code, type:"signup"}); if (!again.error) res = again; }
  liveBusy(form, false);
  if (res.error || !res.data || !res.data.user){ LIVE.authBusy = false; er.textContent = "That code didn’t work. Check it, or go back and ask for a new one."; er.hidden = false; return; }
  LIVE.uid = res.data.user.id; LIVE.email = email;
  await liveAfterAuth();
  LIVE.authBusy = false;
}
async function liveAfterAuth(){
  let prof = null;
  try { prof = await liveFetchProfile(); } catch(e){ toast(liveErr(e)); return; }
  if (prof){ finishSignIn(prof); loadNotifs(); await liveRefresh(); if (!prof.phone && !dialogBusy()) askPhone(); pushInit(); return; }
  const d = $("#dlgSignin"); if (!d.open) d.showModal();
  if (!$("#siName").value) $("#siName").value = guessName(LIVE.email);
  siStep(3); $("#siWho").textContent = LIVE.email ? "Signing up as "+LIVE.email+"." : "";
  renderTop(); setTimeout(() => $("#siName").focus(), 40);
}
async function liveFetchProfile(){
  const a = await LIVE.sb.from("profiles").select("name,campus").eq("id", LIVE.uid).maybeSingle();
  if (a.error) throw a.error;
  if (!a.data) return null;
  const basic = "email,gender,phone";
  const prefs = basic + ",emergency_name,emergency_phone,share_default,email_alerts" + (featureKnown("emails") ? ",email_reminders" : "") + (featureKnown("joinEmails") ? ",email_joins" : "");
  let b = await LIVE.sb.from("profile_private").select(featureOn("prefs") ? prefs : basic).eq("id", LIVE.uid).maybeSingle();
  if (b.error && !LIVE.features) b = await LIVE.sb.from("profile_private").select(basic).eq("id", LIVE.uid).maybeSingle();
  const pp = b.data || {};
  return {name:a.data.name, campus:a.data.campus, email:pp.email || LIVE.email || "", gender:pp.gender || "other", phone:pp.phone || "", adult:true,
    emergency:pp.emergency_name ? {name:pp.emergency_name, phone:pp.emergency_phone || ""} : null, shareDefault:!!pp.share_default, alerts:pp.email_alerts !== false, reminders:pp.email_reminders !== false, joins:pp.email_joins !== false};
}
async function liveCreateProfile(name, campus, gender, phone){
  const form = $("#siProfileForm"), er = $("#siNameErr");
  liveBusy(form, true, "Saving...");
  const res = await LIVE.sb.rpc("create_profile", {p_name:name, p_campus:campus, p_gender:gender, p_adult:true});
  liveBusy(form, false);
  if (res.error){ er.textContent = liveErr(res.error); er.hidden = false; return; }
  const ps = phone ? await LIVE.sb.from("profile_private").update({phone:phone}).eq("id", LIVE.uid) : {error:null};
  finishSignIn({name:name, email:LIVE.email || "", campus:campus, gender:gender, phone:(phone && !ps.error) ? phone : "", adult:true});
  if (ps.error) setTimeout(() => toast("You’re signed up, but your number wasn’t saved. Add it in Profile."), 1600);
  await liveRefresh();
  pushInit();
}
/* Asked at sign-in when a student has no number on file, and when the app opens (phoneCheck, at most
   once a day) for students who stay signed in. "Later" waits until then. */
function phoneCheck(){
  if (!LIVE.on || !LIVE.uid || !me || me.phone) return;
  if (Date.now() - (+(pushPrefGet("ts-phone-ask-" + LIVE.uid) || 0)) < 86400000) return;
  setTimeout(() => { if (me && LIVE.uid && !me.phone && !dialogBusy()) askPhone(); }, 1200);
}
function askPhone(){
  if (LIVE.uid) pushPrefSet("ts-phone-ask-" + LIVE.uid, String(Date.now()));
  openDialog(ic("phone",22)+" Add your phone number",
    '<p style="margin:0 0 10px">Co-riders use it to find you at the pickup point. It’s shown only to people in your pools, and only when you both turn on number sharing.</p>'+
    '<form id="apForm" novalidate><div class="field"><label class="flabel" for="apPhone">Phone number (WhatsApp)</label><input class="inp" id="apPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="98765 43210"></div>'+
    '<p class="error" id="apErr" hidden></p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Later</button><button class="btn btn-primary" type="submit">Save number</button></div></form>',
    body => {
      const mine = dlgTicket;
      setTimeout(() => { const i = $("#apPhone", body); if (i) i.focus(); }, 60);
      $("#apForm", body).addEventListener("submit", async e => {
        e.preventDefault();
        const inp = $("#apPhone", body), er = $("#apErr", body), btn = $('#apForm button[type="submit"]', body);
        const ph = cleanPhone(inp.value);
        if (!ph){ er.textContent = inp.value.trim() ? "That number doesn’t look right. Enter your 10-digit mobile number, or a full number starting with + for other countries." : "Enter your mobile number, or tap Later."; er.hidden = false; inp.focus(); return; }
        btn.disabled = true; btn.textContent = "Saving...";
        const r = await LIVE.sb.from("profile_private").update({phone:ph}).eq("id", LIVE.uid);
        if (r.error){ btn.disabled = false; btn.textContent = "Save number"; er.textContent = liveErr(r.error); er.hidden = false; return; }
        if (me) me.phone = ph;
        if (dialogIs(mine)) closeDialog();
        toast("Number saved.");
        if (state.view === "profile") renderProfile();
      });
    });
}
async function liveSignOut(){
  fullSeen = null; ridesCache = {uid:null, at:0, list:null, busy:null};
  if (PUSH.sub) await pushTurnOff(true);  // this device stops getting this student's notifications
  try { await LIVE.sb.auth.signOut(); } catch(e){}
  LIVE.uid = null; LIVE.email = "";
  me = null; state.womenMode = false; state.boardPool = null; state.notifs = []; state.blocked = []; state.editingProfile = false;
  LIVE.notifsLoaded = false; LIVE.serverReads = {};
  toast("Signed out."); go("explore");
  await liveRefresh();
}
async function liveSaveProfile(vals){
  const btn = $('#pfForm button[type="submit"]');
  if (me.gender === "woman" && vals.gender !== "woman" && myPools().some(p => p.women && !isDeparted(p))){
    toast("You’re in an upcoming women-only pool. Leave it before changing your gender."); return;
  }
  if (btn){ btn.disabled = true; btn.textContent = "Saving..."; }
  const a = await LIVE.sb.from("profiles").update({name:vals.name, campus:vals.campus}).eq("id", LIVE.uid);
  const b = a.error ? null : await LIVE.sb.from("profile_private").update({gender:vals.gender, phone:vals.phone || null}).eq("id", LIVE.uid);
  const err = a.error || (b && b.error);
  if (err){
    try { const prof = await liveFetchProfile(); if (prof) Object.assign(me, prof); } catch(e){}
    if (btn){ btn.disabled = false; btn.textContent = "Save profile"; }
    toast("Profile not saved. " + liveErr(err)); return;
  }
  Object.assign(me, vals); if (me.gender !== "woman") state.womenMode = false;
  state.editingProfile = false; renderTop(); renderProfile(); toast("Profile saved.");
}

