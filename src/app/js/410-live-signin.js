/* sign-in */
async function liveSendCode(email, errEl){
  const form = $("#siEmailForm"), er = errEl || $("#siEmailErr");
  liveBusy(form, true, LIVE.wait ? "Connecting..." : botCheckOn() && !BOT.token ? "Checking..." : "Sending...");
  if (!(await connected())){ liveBusy(form, false); er.textContent = "Can’t reach the server. Check your connection and try again."; er.hidden = false; return; }
  // the bot check (415-live-botcheck): null = switched off, "" = it didn't finish
  const token = await botToken();
  if (token === ""){ liveBusy(form, false); er.textContent = "We couldn’t check that you’re a person. If a tick box shows below, tick it, then try again."; er.hidden = false; return; }
  const sendBtn = form.querySelector('button[type="submit"]'); if (sendBtn) sendBtn.textContent = "Sending...";
  const opts = {shouldCreateUser:true}; if (token) opts.captchaToken = token;
  const res = await LIVE.sb.auth.signInWithOtp({email:email, options:opts});
  botUsed();
  liveBusy(form, false);
  // "you can only request this after 40 seconds": a code went out less than a minute ago (the page was reloaded, or the first answer got lost), and it works
  const early = res.error && /only request this after (\d+)/i.exec(res.error.message || "");
  if (res.error && !early){ er.textContent = liveErr(res.error); er.hidden = false; return; }
  LIVE.codeSentAt = Date.now() - (early ? Math.max(0, 60 - early[1])*1000 : 0);
  codeStep(email, early); if (errEl && !early) toast("New code sent.");
}
async function liveVerify(code){
  const form = $("#siCodeForm"), er = $("#siCodeErr"), email = $("#siEmail").value.trim().toLowerCase();
  liveBusy(form, true, "Checking...");
  LIVE.authBusy = true; SESSION.open();
  let res = await LIVE.sb.auth.verifyOtp({email:email, token:code, type:"email"});
  if (res.error && !noAnswer(res.error)){ const again = await LIVE.sb.auth.verifyOtp({email:email, token:code, type:"signup"}); if (!again.error || noAnswer(again.error)) res = again; }
  if (res.error || !res.data || !res.data.user){
    liveBusy(form, false); LIVE.authBusy = false;
    er.textContent = noAnswer(res.error) ? liveErr(res.error) : "That code didn’t work. Check it, or ask for a new one below."; er.hidden = false; $("#siCode").focus(); return;
  }
  LIVE.uid = res.data.user.id; LIVE.email = email;
  try { await liveAfterAuth(); }   // the button keeps saying "Checking..." while the profile loads
  finally { liveBusy(form, false); LIVE.authBusy = false; }
}
/* After a sign-in, and from "Sign in" when the profile didn't load: a profile signs the student in, and only the
   database saying there is none asks them to sign up. A profile that didn't load (a weak connection, a server hiccup)
   is never taken as "no profile": that asked students who have one to sign up again, and the database refused the
   second profile ("duplicate key value violates unique constraint profiles_pkey"). phone: a number typed into the
   sign-up form (liveCreateProfile found a profile already there), saved if the profile has none. */
const PROFILE_LOST = "Your profile didn’t load. Check your connection, then tap Sign in.";
async function liveAfterAuth(phone){
  let prof = null;
  try { prof = await liveLoadProfile(); }
  catch(e){
    LIVE.profileErr = true; pending = null;
    if ($("#dlgSignin").open) $("#dlgSignin").close();
    renderTop(); toast(PROFILE_LOST); return;
  }
  LIVE.profileErr = false;
  if (prof){
    if (phone && !prof.phone && !(await LIVE.sb.from("profile_private").update({phone:phone}).eq("id", LIVE.uid)).error) prof.phone = phone;
    finishSignIn(prof); liveAdminCheck(); await liveRefresh(); goOn(); if (!prof.phone && !dialogBusy()) askPhone(); pushInit(); return;
  }
  const d = $("#dlgSignin"); if (!d.open) d.showModal();
  if (!$("#siName").value) $("#siName").value = guessName(LIVE.email);
  siStep(3); $("#siWho").textContent = LIVE.email ? "Signing up as "+LIVE.email+"." : "";
  renderTop(); setTimeout(() => $("#siName").focus(), 40);
}
/* "Sign in" while the profile hasn't loaded (authState "unknown"): load it again, one try at a time. */
async function liveProfileAgain(fn){
  if (LIVE.authBusy) return;
  pending = fn; LIVE.authBusy = true;
  try { await liveAfterAuth(); } finally { LIVE.authBusy = false; }
}
/* The profile, or null only when the database says there is none. A load that fails is tried twice more, then the
   error is thrown. */
async function liveLoadProfile(uid, email){
  for (let i = 0; ; i++){
    try { return await liveFetchProfile(uid || LIVE.uid, email || LIVE.email); }
    catch(e){ if (i >= 2) throw e; await waitFor(700 * (i + 1)); }
  }
}
async function liveFetchProfile(uid, email){
  const both = await Promise.all([
    LIVE.sb.from("profiles").select("name,campus").eq("id", uid).maybeSingle(),
    LIVE.sb.from("profile_private").select("email,gender,phone,emergency_name,emergency_phone,share_default,email_alerts,email_reminders,email_joins,push_messages").eq("id", uid).maybeSingle()
  ]), a = both[0], b = both[1];
  if (a.error) throw a.error;
  if (!a.data) return null;
  if (b.error) throw b.error;   // half a profile (gender "other", no number) could be saved back over the real one
  const pp = b.data || {};
  return {name:a.data.name, campus:a.data.campus, email:pp.email || email || "", gender:pp.gender || "other", phone:pp.phone || "",
    emergency:pp.emergency_name ? {name:pp.emergency_name, phone:pp.emergency_phone || ""} : null, shareDefault:!!pp.share_default, alerts:pp.email_alerts !== false, reminders:pp.email_reminders !== false, joins:pp.email_joins !== false, chats:pp.push_messages !== false};
}
async function liveCreateProfile(name, campus, gender, phone){
  const form = $("#siProfileForm"), er = $("#siNameErr");
  liveBusy(form, true, "Saving...");
  const res = await LIVE.sb.rpc("create_profile", {p_name:name, p_campus:campus, p_gender:gender, p_adult:true});
  // a profile is already there (an earlier try whose answer got lost, or one that didn't load): sign in with it
  if (res.error && (res.error.code === "23505" || /duplicate key/i.test(res.error.message || ""))){
    try { await liveAfterAuth(phone); } finally { liveBusy(form, false); }
    return;
  }
  liveBusy(form, false);
  if (res.error){ er.textContent = liveErr(res.error); er.hidden = false; return; }
  const ps = phone ? await LIVE.sb.from("profile_private").update({phone:phone}).eq("id", LIVE.uid) : {error:null};
  docsSeen();   // they have just agreed to the newest terms
  finishSignIn({name:name, email:LIVE.email || "", campus:campus, gender:gender, phone:(phone && !ps.error) ? phone : ""});
  if (ps.error) setTimeout(() => toast("You’re signed up, but your number wasn’t saved. Add it in Profile."), 1600);
  await liveRefresh(); goOn();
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
        if (!ph){ er.textContent = inp.value.trim() ? PHONE_HELP : "Enter your mobile number, or tap Later."; er.hidden = false; inp.focus(); return; }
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
async function liveSignOut(said){
  if (LIVE.leaving) return;
  LIVE.leaving = true; SESSION.leaving();
  const slow = said ? 0 : setTimeout(() => toast("Signing out…"), 1200);
  if (PUSH.sub) await Promise.race([pushTurnOff(true), waitFor(serverPatience())]);  // this device stops getting this student's notifications
  await endSession();
  clearTimeout(slow); LIVE.leaving = false;
  forgetStudent(); liveListen();
  toast(said || "Signed out."); go("explore");
  await liveRefresh();
}
async function liveSaveProfile(vals){
  if (me.gender === "woman" && vals.gender !== "woman" && myPools().some(p => p.women && !isDeparted(p))){
    toast("You’re in an upcoming women-only pool. Leave it before changing your gender."); return;
  }
  const done = working($('#pfForm button[type="submit"]'), "Saving…");
  const a = await LIVE.sb.from("profiles").update({name:vals.name, campus:vals.campus}).eq("id", LIVE.uid);
  const b = a.error ? null : await LIVE.sb.from("profile_private").update({gender:vals.gender, phone:vals.phone || null}).eq("id", LIVE.uid);
  const err = a.error || (b && b.error);
  if (err){
    try { const prof = await liveFetchProfile(LIVE.uid, LIVE.email); if (prof) Object.assign(me, prof); } catch(e){}
    done();
    toast("Profile not saved. " + liveErr(err)); return;
  }
  Object.assign(me, vals); if (me.gender !== "woman") state.womenMode = false;
  state.editingProfile = false; renderTop(); renderProfile(); toast("Profile saved.");
}

