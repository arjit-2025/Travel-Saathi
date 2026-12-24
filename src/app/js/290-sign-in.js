/* ---------- Sign in ---------- */
/* pending: what to do after signing in. SIGN.then: the same in a word, for a page that the phone closed meanwhile (reopenCode):
   "pool ID" or "publish". SIGN.tried: the code that was checked last; each is checked by itself only once. */
let pending = null;
const SIGN = {then:"", tried:""}, SIGN_HELLO = "Hi, I’m ARIS! Sign in with your UPES email and I’ll find you a ride.";
function siStep(n){ $("#siEmailForm").hidden = n!==1; $("#siCodeForm").hidden = n!==2; $("#siProfileForm").hidden = n!==3; ["#sd1","#sd2","#sd3"].forEach((s,i)=>$(s).classList.toggle("on", i<n));
  formOk($("#dlgSignin")); $$(".error", $("#dlgSignin")).forEach(e=>e.hidden=true); siEnding();
  // the bot check (415-live-botcheck) belongs to the two steps that send codes
  $("#siBot").hidden = n===3; if (n!==3) botStart(); }
/* why: {say, then}, what ARIS says it's for, and SIGN.then. */
function requireSignIn(fn, why){
  if (me){ if (fn) fn(); return; }
  if (LIVE.down){ retry(); toast("Can’t reach the Travel Saathi server right now. Check your internet connection."); return; }
  if (whenStarted(() => requireSignIn(fn, why))) return;
  if (authState() === "unknown"){ liveProfileAgain(fn); return; }   // signed in, the profile didn't load: load it again
  pending = fn; const need = authState() === "needsProfile"; siStep(need ? 3 : 1);
  if (need && !$("#siName").value) $("#siName").value = guessName(LIVE.email);
  SIGN.then = why && why.then || ""; $("#siSay").textContent = why && why.say || SIGN_HELLO;
  $("#siWho").textContent = need && LIVE.email ? "Signing up as "+LIVE.email+"." : "";
  $("#siCode").value = SIGN.tried = "";
  $("#dlgSignin").showModal(); setTimeout(()=>$("#siEmail").focus(), 40);
}
function finishSignIn(profile){
  me = Object.assign({}, ME_DEFAULTS, profile);
  LIVE.waitMine = LIVE.on;         // the board on the page is still the visitors' one (waitForMine, 085)
  if (!pending) toast("Signed in. Welcome, "+me.name.split(" ")[0]+"!");   // otherwise what they tapped comes next
  $("#dlgSignin").close();
  renderTop(); renderView(); renderExplore();
  if (LIVE.on) liveListen();       // from now on as this student; what they tapped waits for their own board (410)
  else setTimeout(goOn, 150);
}
/* What the student tapped before signing in, like "Join". */
function goOn(){ const fn = pending; pending = null; if (fn) fn(); }
/* The ending of every UPES address stands in the field and needn't be typed (v57); it goes once there's an @. */
const UPES_MAIL = "@stu.upes.ac.in";
function siEnding(){ $("#siEmail").parentNode.classList.toggle("full", $("#siEmail").value.indexOf("@") >= 0); }
$("#siEmail").addEventListener("input", siEnding);
$("#siEmailForm").addEventListener("submit", e => {
  e.preventDefault(); const el = $("#siEmail"); let v = el.value.trim().toLowerCase();
  if (v && v.indexOf("@") < 0){ v += UPES_MAIL; el.value = v; siEnding(); }
  if (!/^[^\s@]+@stu\.upes\.ac\.in$/.test(v)){ fieldError(el, v ? "Use your UPES student email. It ends in "+UPES_MAIL+"." : "Type the part of your UPES email before "+UPES_MAIL+"."); return; }
  if (LIVE.on){ liveSendCode(v); return; }
  $("#siCodeHint").textContent = "We sent a 6-digit code to "+v+". It expires in 10 minutes."; siStep(2); setTimeout(()=>$("#siCode").focus(), 40);
});
$("#siBack").addEventListener("click", () => { tabKeep("ts-code", null); siStep(1); setTimeout(() => $("#siEmail").focus(), 40); });
/* Six digits are the whole code, so it's checked without another tap (v57). */
$("#siCode").addEventListener("input", e => {
  const el = e.target, v = el.value.replace(/\D/g, ""); if (v !== el.value) el.value = v;
  if (v.length === 6) setTimeout(() => { if (el.value === v && v !== SIGN.tried && !$("#siCodeForm").hidden && !$('#siCodeForm button[type="submit"]').disabled) $("#siCodeForm").requestSubmit(); }, 200);
});
$("#siCodeForm").addEventListener("submit", e => {
  e.preventDefault(); const code = SIGN.tried = $("#siCode").value.trim();
  if (!/^\d{6,8}$/.test(code)){ fieldError($("#siCode"), "Enter the 6 digits from the email."); return; }
  if (LIVE.on){ liveVerify(code); return; }
  const local = $("#siEmail").value.trim().split("@")[0].replace(/[._\d]+/g," ").trim();
  $("#siName").value = local ? local.split(" ").map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(" ").slice(0,30) : "";
  siStep(3); setTimeout(()=>$("#siName").focus(), 40);
});
$("#siProfileForm").addEventListener("submit", e => {
  e.preventDefault(); const n = $("#siName").value.trim();
  if (!n){ fieldError($("#siName"), "Add the name co-riders will see."); return; }
  const ph = cleanPhone($("#siPhone").value);
  if (!ph){ fieldError($("#siPhone"), $("#siPhone").value.trim() ? PHONE_HELP : "Add your mobile number, so co-riders can reach you at the pickup point."); return; }
  if (!$("#siAgree").checked){ fieldError($("#siAgree"), "Tick this to go on: you’re 18 or older and agree to the Terms."); return; }
  if (LIVE.on){ liveCreateProfile(n, $("#siCampus").value, $("#siGender").value, ph); return; }
  finishSignIn({name:n, email:$("#siEmail").value.trim().toLowerCase(), campus:$("#siCampus").value, gender:$("#siGender").value, phone:ph});
});
$$("[data-demo-as]").forEach(b => b.addEventListener("click", () => finishSignIn({name:"Demo Student", email:"demo.student@stu.upes.ac.in", campus:"bidholi", gender:b.dataset.demoAs, phone:"+91 90000 00000"})));
/* said: other words than "Signed out.", for an account that was just deleted (265). */
function signOut(said){
  if (LIVE.on){ liveSignOut(said); return; }
  pools.forEach(p => { p.members = p.members.filter(m=>m!=="me"); if (p.host==="me") p.cancelled = true; p.shareMe = false; });
  forgetStudent();
  toast(said || "Signed out."); go("explore"); renderTop(); renderView();
}
/* Signing out, in this tab or another one: nothing of the student stays in this page (v55). Hidden screens, the pop-up box,
   the forms and the last search keep their words, and the next person at this computer could open them. */
function forgetStudent(){
  me = null; LIVE.uid = null; LIVE.email = ""; LIVE.profileErr = false; LIVE.notifsLoaded = false; LIVE.serverReads = {}; LIVE.names = {}; LIVE.news = []; LIVE.waitMine = false; LIVE.lost = {blocks:false, notices:false}; BELL.seen = {}; tabKeep("ts-code", null); tabKeep("ts-chat", null); keepPost(null); whyTry = {}; dropSaved(); LIVE.saved = OPENING.saved = false; try { localStorage.removeItem("ts-hidden"); } catch(e){}
  if (LIVE.on){ pools.length = 0; Object.keys(users).forEach(k => { delete users[k]; }); LIVE.blank = true; }   // the visitors' board comes next
  Object.assign(state, {womenMode:false, boardPool:null, boardTab:"chat", typing:null, notifs:[], blocked:[], editingProfile:false, isAdmin:false});
  Object.assign(state.find, {from:null, to:null, date:"", cab:"any", women:false, code:""}); $("#fCode").value = "";
  chatReset(); thanksReset(); ridesCache = {uid:null, at:0, list:null, busy:null}; fullSeen = null; arisWaiting = null; Object.assign(ADM, {data:{}, count:0, counted:0, goTo:null}); adminEnter();
  if ($("#wrapView")) closeWrap();
  closeArisPop(); closeDialog(); $("#dlgTitle").textContent = ""; $("#dlgBody").textContent = "";
  closeBell(); $("#bellMenu").textContent = "";
  $$("#dlgSignin form").forEach(f => f.reset()); $("#siWho").textContent = ""; $("#siCodeHint").textContent = ""; clearStartForm();
  [renderExplore, renderFind, renderStart, renderRides, renderBoardView, renderProfile, renderAdmin].forEach(draw => draw());
}

