/* ---------- Sign in ---------- */
let pending = null;
function siStep(n){ $("#siEmailForm").hidden = n!==1; $("#siCodeForm").hidden = n!==2; $("#siProfileForm").hidden = n!==3; ["#sd1","#sd2","#sd3"].forEach((s,i)=>$(s).classList.toggle("on", i<n)); $$(".error", $("#dlgSignin")).forEach(e=>e.hidden=true);
  // the bot check (415-live-botcheck) belongs to the two steps that send codes
  $("#siBot").hidden = n===3; if (n!==3) botStart(); }
function requireSignIn(fn){
  if (me){ if (fn) fn(); return; }
  if (LIVE.down){ toast("Can’t reach the Travel Saathi server right now. Try again in a minute."); return; }
  if (authState() === "unknown"){ liveProfileAgain(fn); return; }   // signed in, the profile didn't load: load it again
  pending = fn; const need = authState() === "needsProfile"; siStep(need ? 3 : 1);
  if (need && !$("#siName").value) $("#siName").value = guessName(LIVE.email);
  $("#siWho").textContent = need && LIVE.email ? "Signing up as "+LIVE.email+"." : "";
  $("#siCode").value = "";
  $("#dlgSignin").showModal(); setTimeout(()=>$("#siEmail").focus(), 40);
}
function finishSignIn(profile){
  me = Object.assign({id:"me", phone:"", emergency:null, shareDefault:false, alerts:true}, profile);
  $("#dlgSignin").close();
  toast("Signed in. Welcome, "+me.name.split(" ")[0]+"!");
  renderTop(); renderView(); renderExplore();
  const fn = pending; pending = null; if (fn) setTimeout(fn, 150);
}
$("#siEmailForm").addEventListener("submit", e => {
  e.preventDefault(); const v = $("#siEmail").value.trim().toLowerCase();
  if (!/^[^\s@]+@stu\.upes\.ac\.in$/.test(v)){ const er = $("#siEmailErr"); er.textContent = "Use your UPES student email, ending in @stu.upes.ac.in."; er.hidden = false; return; }
  if (LIVE.on){ liveSendCode(v); return; }
  $("#siCodeHint").textContent = "We sent a 6-digit code to "+v+". It expires in 10 minutes."; siStep(2); setTimeout(()=>$("#siCode").focus(), 40);
});
$("#siBack").addEventListener("click", () => siStep(1));
$("#siCodeForm").addEventListener("submit", e => {
  e.preventDefault(); if (!/^\d{6,8}$/.test($("#siCode").value.trim())){ const er = $("#siCodeErr"); er.textContent = "Enter the code from the email."; er.hidden = false; return; }
  if (LIVE.on){ liveVerify($("#siCode").value.trim()); return; }
  const local = $("#siEmail").value.trim().split("@")[0].replace(/[._\d]+/g," ").trim();
  $("#siName").value = local ? local.split(" ").map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(" ").slice(0,30) : "";
  siStep(3); setTimeout(()=>$("#siName").focus(), 40);
});
$("#siProfileForm").addEventListener("submit", e => {
  e.preventDefault(); const n = $("#siName").value.trim();
  if (!n){ const er = $("#siNameErr"); er.textContent = "Add the name co-riders will see."; er.hidden = false; return; }
  const er2 = $("#siNameErr");
  const ph = cleanPhone($("#siPhone").value);
  if (!ph){ er2.textContent = $("#siPhone").value.trim() ? "That number doesn’t look right. Enter your 10-digit mobile number, or a full number starting with + for other countries." : "Add your mobile number, so co-riders can reach you at the pickup point."; er2.hidden = false; $("#siPhone").focus(); return; }
  if (!$("#siAgree").checked){ er2.textContent = "Confirm you’re 18 or older and agree to the Terms to continue."; er2.hidden = false; return; }
  if (LIVE.on){ liveCreateProfile(n, $("#siCampus").value, $("#siGender").value, ph); return; }
  finishSignIn({name:n, email:$("#siEmail").value.trim().toLowerCase(), campus:$("#siCampus").value, gender:$("#siGender").value, phone:ph});
});
$$("[data-demo-as]").forEach(b => b.addEventListener("click", () => finishSignIn({name:"Demo Student", email:"demo.student@stu.upes.ac.in", campus:"bidholi", gender:b.dataset.demoAs, phone:"+91 90000 00000"})));
function signOut(){
  if (LIVE.on){ liveSignOut(); return; }
  pools.forEach(p => { p.members = p.members.filter(m=>m!=="me"); if (p.host==="me") p.cancelled = true; p.shareMe = false; });
  forgetStudent();
  toast("Signed out."); go("explore"); renderTop(); renderView();
}
/* Signing out, in this tab or another one: nothing of the student stays in this page (v55). Hidden screens, the pop-up box,
   the forms and the last search keep their words, and the next person at this computer could open them. */
function forgetStudent(){
  me = null; LIVE.uid = null; LIVE.email = ""; LIVE.profileErr = false; LIVE.notifsLoaded = false; LIVE.serverReads = {};
  Object.assign(state, {womenMode:false, boardPool:null, notifs:[], blocked:[], editingProfile:false, isAdmin:false});
  Object.assign(state.find, {from:null, to:null, date:"", cab:"any", women:false, code:""}); $("#fCode").value = "";
  thanksReset(); ridesCache = {uid:null, at:0, list:null, busy:null}; fullSeen = null; arisWaiting = null; ADM.data = {}; adminEnter();
  if ($("#wrapView")) closeWrap();
  closeArisPop(); closeDialog(); $("#dlgTitle").textContent = ""; $("#dlgBody").textContent = "";
  $("#bellMenu").hidden = true; $("#bellMenu").textContent = ""; $("#bellBtn").setAttribute("aria-expanded", "false");
  $$("#dlgSignin form").forEach(f => f.reset()); $("#siWho").textContent = ""; $("#siCodeHint").textContent = ""; clearStartForm();
  [renderExplore, renderFind, renderStart, renderRides, renderBoardView, renderProfile, renderAdmin].forEach(draw => draw());
}

