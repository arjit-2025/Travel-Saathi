/* ---------- Phone notifications (Web Push, database update 10) ---------- */
/* pushState(): "na" (demo, preview or database not updated), "unsupported", "ios-install",
   "blocked", "off" or "on" for this device. PUSH.busy is true while turning on or off. */
const PUSH = {reg:null, sub:null, busy:false};
function isStandalone(){ return (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true; }
function isIOS(){ return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
function pushSupported(){ return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }
function pushState(){
  if (!LIVE.on || !featureKnown("push")) return "na";
  if (!pushSupported()) return isIOS() && !isStandalone() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return PUSH.sub ? "on" : "off";
}
function b64uBytes(s){ const c = s.replace(/-/g, "+").replace(/_/g, "/"); const b = atob(c + "===".slice((c.length + 3) % 4)); const o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
function sameServerKey(sub, key){
  try { const x = new Uint8Array(sub.options.applicationServerKey), y = b64uBytes(key); return x.length === y.length && x.every((v, i) => v === y[i]); } catch(e){ return false; }
}
function pushPrefGet(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }
function pushPrefSet(k, v){ try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch(e){} }
/* "Turned off" and "asked recently" belong to the signed-in student, not to the phone. */
function pushFlag(name){ return "ts-push-" + name + "-" + (LIVE.uid || "anon"); }
/* v29-v31 kept them per phone: hand them to whoever is signed in now, once. */
function pushFlagsMigrate(){
  if (!LIVE.uid) return;
  ["off", "ask"].forEach(n => { const old = pushPrefGet("ts-push-" + n); if (old != null){ pushPrefSet(pushFlag(n), old); pushPrefSet("ts-push-" + n, null); } });
}
/* Subscribes this device (permission must already be granted) and links it to the signed-in student. */
async function pushSubscribeNow(){
  const key = await pushKey();
  if (!PUSH.reg) PUSH.reg = await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameServerKey(sub, key)){ try { await sub.unsubscribe(); } catch(e){} sub = null; }
  if (!sub) sub = await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64uBytes(key)});
  await pushSave(sub);
  PUSH.sub = sub;
}
/* On start-up, sign-in and sign-up. Notifications are on by default as far as browsers allow:
   if this browser already allows them, they switch on by themselves (unless the student turned
   them off on this device); if the browser hasn't asked yet, the student gets a one-time invitation. */
async function pushInit(){
  if (!LIVE.on || !featureKnown("push") || !pushSupported()) return;
  pushFlagsMigrate();
  try {
    PUSH.reg = await navigator.serviceWorker.register("/sw.js");
    PUSH.sub = await PUSH.reg.pushManager.getSubscription();
    if (LIVE.uid && me){
      if (PUSH.sub) await pushSave(PUSH.sub);
      else if (Notification.permission === "granted" && pushPrefGet(pushFlag("off")) !== "1") await pushSubscribeNow();
    }
  } catch(e){}
  renderPushBits();
  if (LIVE.uid && me) pushMaybeAsk();
}
/* The one-time invitation. "Not now" waits a week; it never opens over another dialog. */
function pushMaybeAsk(){
  if (pushState() !== "off" || Notification.permission !== "default" || pushPrefGet(pushFlag("off")) === "1") return;
  if (Date.now() - (+(pushPrefGet(pushFlag("ask")) || 0)) < 7 * 86400000) return;
  setTimeout(() => {
    if (!me || !LIVE.uid || dialogBusy() || pushState() !== "off" || Notification.permission !== "default") return;
    pushPrefSet(pushFlag("ask"), String(Date.now()));
    openDialog(ic("bell",22)+" Turn on phone notifications?",
      '<p style="margin:0 0 8px">Know the moment someone joins your pool, leaves it, or proposes a fare plan, even when Travel Saathi is closed.</p>'+
      '<p class="hint" style="margin:0">Your browser will ask you to allow it. You can turn it off any time in Profile.</p>'+
      '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Not now</button><button class="btn btn-primary" type="button" id="pushAskOn">'+ic("bell",16)+'Turn on</button></div>',
      body => $("#pushAskOn", body).addEventListener("click", () => { closeDialog(); pushTurnOn(); }));
  }, 2500);
}
async function pushKey(){
  if (LIVE.features && LIVE.features.pushKey) return LIVE.features.pushKey;
  const res = await fetch(SUPABASE_URL + "/functions/v1/send-push", {method:"GET"});
  const j = res.ok ? await res.json() : null;
  if (!j || !j.publicKey) throw new Error("push-not-ready");
  if (LIVE.features) LIVE.features.pushKey = j.publicKey;
  return j.publicKey;
}
async function pushSave(sub){
  const j = sub.toJSON();
  const r = await LIVE.sb.rpc("save_push_subscription", {p_endpoint:j.endpoint, p_p256dh:j.keys.p256dh, p_auth:j.keys.auth});
  if (r.error) throw r.error;
}
function pushErr(e){
  const m = (e && e.message) || "";
  if (m === "push-not-ready") return "Phone notifications aren’t set up on the server yet. Try again later.";
  if ((e && e.name === "NotAllowedError") || /permission denied/i.test(m)) return "Notifications are blocked for this site. Allow them in your browser settings, then try again.";
  if (e && /^(AbortError|NotSupportedError|InvalidStateError)$/.test(e.name || "")) return "This browser couldn’t turn on notifications. Try Chrome, or on iPhone open Travel Saathi from your Home Screen.";
  return liveErr(e);
}
async function pushTurnOn(){
  if (PUSH.busy || !pushSupported()) return;
  PUSH.busy = true; renderPushBits();
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted"){ toast(perm === "denied" ? "Notifications are blocked. Allow them for travelsaathi.site in your browser settings." : "Notifications weren’t turned on."); return; }
    await pushSubscribeNow();
    pushPrefSet(pushFlag("off"), null);
    toast("Phone notifications are on. Tap “Send a test” in Profile to check.");
  } catch(e){ toast(pushErr(e)); }
  finally { PUSH.busy = false; renderPushBits(); }
}
/* quiet = sign-out (not the student's choice); otherwise the student turned it off, so it stays off on this device. */
async function pushTurnOff(quiet){
  if (PUSH.busy) return;
  PUSH.busy = true; renderPushBits();
  try {
    const sub = PUSH.sub || (PUSH.reg ? await PUSH.reg.pushManager.getSubscription() : null);
    if (sub){
      if (LIVE.sb && LIVE.uid){ try { await LIVE.sb.rpc("remove_push_subscription", {p_endpoint:sub.endpoint}); } catch(e){} }
      try { await sub.unsubscribe(); } catch(e){}
    }
    PUSH.sub = null;
    if (!quiet){ pushPrefSet(pushFlag("off"), "1"); toast("Phone notifications are off on this device."); }
  } catch(e){}
  finally { PUSH.busy = false; renderPushBits(); }
}
async function pushTest(){
  const r = await LIVE.sb.rpc("send_test_notification");
  toast(r.error ? liveErr(r.error) : "Test sent. It should pop up in a few seconds.");
}
function pushCardHtml(){
  const s = pushState();
  if (s === "na") return LIVE.on ? "" : '<div class="toggle-card"><div><b>Phone notifications</b><small>On travelsaathi.site you can get a pop-up on your phone when someone joins your pool.</small></div></div>';
  const msg = {
    "unsupported": "This browser can’t show notifications. Try Chrome on Android, or Safari on iPhone after adding the site to your Home Screen.",
    "ios-install": "On iPhone: tap the Share button, then “Add to Home Screen”. Open Travel Saathi from your Home Screen and turn this on there.",
    "blocked": "Notifications are blocked for this site. Allow them in your browser’s site settings, then come back.",
    "off": "Get a pop-up on this phone when someone joins or leaves your pool, a pool is cancelled, or there’s a new fare plan.",
    "on": "On for this device. Everything that appears under the bell also pops up here."
  }[s];
  let btns = "";
  if (s === "off") btns = '<button class="btn btn-primary btn-sm" type="button" id="pushOn"'+(PUSH.busy?" disabled":"")+'>'+ic("bell",15)+(PUSH.busy?"Turning on…":"Turn on")+'</button>';
  if (s === "on") btns = '<button class="btn btn-soft btn-sm" type="button" id="pushTest">Send a test</button><button class="btn btn-ghost btn-sm" type="button" id="pushOff"'+(PUSH.busy?" disabled":"")+'>Turn off</button>';
  return '<div class="toggle-card push-card"><div><b>Phone notifications</b><small>'+msg+'</small>'+(btns ? '<div class="push-btns">'+btns+'</div>' : '')+'</div></div>';
}
function bindPushCard(root){
  const on = $("#pushOn", root), off = $("#pushOff", root), test = $("#pushTest", root);
  if (on) on.addEventListener("click", pushTurnOn);
  if (off) off.addEventListener("click", () => pushTurnOff(false));
  if (test) test.addEventListener("click", pushTest);
}
function renderPushBits(){
  const box = $("#pushBox");
  if (box){ box.innerHTML = pushCardHtml(); bindPushCard(box); }
  const hint = $("#shPushHint");
  if (hint && pushState() !== "off") hint.remove();
}

