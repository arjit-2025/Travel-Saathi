/* ---------- Phone notifications (Web Push, database update 10) ---------- */
/* pushState(): "demo" (Profile shows it as if it were on), "unsupported", "ios-install", "blocked", "off" or "on" for this
   device. PUSH.busy is true while turning on or off. */
const PUSH = {reg:null, sub:null, busy:false};
function isIOS(){ return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
function pushSupported(){ return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }
function pushState(){
  if (!LIVE.on) return "demo";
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
/* The service worker (sw.js) asks whether a chat is on the screen before it shows a message from it, and has the page go where a
   tapped notification leads when it can't do that itself. */
function fromWorker(e){
  const q = e.data || {}, p = me && q.chat ? findPool(q.chat) : null, seen = !!p && chatOnScreen(p);
  if (e.ports[0]) e.ports[0].postMessage(seen);
  if (seen && !rtOk()) liveRefresh();   // the message hasn't come over the live connection
  if (q.go) location.hash = q.go;
}
/* What the phone still shows about this pool goes once its chat is on the screen (kind: only the newest of that kind, noticesOver, 050);
   on signing out, everything goes (v58). */
function ringsOver(p, kind){
  const its = n => !p || (kind ? n.tag === kind+"-"+p.id : String((n.data || {}).url).endsWith("="+p.id));
  if (PUSH.reg && PUSH.reg.getNotifications) PUSH.reg.getNotifications().then(all => all.filter(its).forEach(n => n.close()), () => {});
}
/* On start-up, sign-in and sign-up. Notifications are on by default as far as browsers allow:
   if this browser already allows them, they switch on by themselves (unless the student turned
   them off on this device); if the browser hasn't asked yet, the student gets a one-time invitation. */
async function pushInit(){
  if (!LIVE.on || !navigator.serviceWorker) return;
  navigator.serviceWorker.addEventListener("message", fromWorker);   // the same function again counts once
  try { PUSH.reg = await navigator.serviceWorker.register("/sw.js"); } catch(e){}   // it also keeps the app's page for a place without signal, so every browser gets it (v59)
  if (!pushSupported()) return;
  pushFlagsMigrate();
  try {
    PUSH.sub = await PUSH.reg.pushManager.getSubscription();
    if (LIVE.cutShort && !LIVE.uid && PUSH.sub) await pushTurnOff(true);   // the sign-out that was cut short last time (490)
    if (LIVE.uid && me){
      if (PUSH.sub) await pushSave(PUSH.sub);
      else if (Notification.permission === "granted" && pushPrefGet(pushFlag("off")) !== "1") await pushSubscribeNow();
    }
  } catch(e){}
  renderPushBits();
  if (LIVE.uid && me) pushMaybeAsk(CAN_RING);
}
/* The invitations. An iPhone rings only from the app on its Home Screen (iOS 16.4 and newer): there the question comes right after joining or
   starting a pool, when a message can come any moment, and leads to the steps (327, v63). */
const CAN_RING = {
  ok:() => pushState() === "off" && Notification.permission === "default" && pushPrefGet(pushFlag("off")) !== "1",
  open:() => openDialog(ic("bell",22)+" Turn on phone notifications?",
    '<p style="margin:0 0 8px">Know the moment a co-rider writes, someone joins your pool, or its time changes, even when Travel Saathi is closed.</p>'+
    '<p class="hint" style="margin:0">Your browser will ask you to allow it. You can turn it off any time in Profile.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Not now</button><button class="btn btn-primary" type="button" id="pushAskOn">'+ic("bell",16)+'Turn on</button></div>',
    body => $("#pushAskOn", body).addEventListener("click", () => { closeDialog(); pushTurnOn(); }))
}, COULD_RING = {
  ok:() => pushState() === "ios-install" && iphoneRings(),
  open:() => openDialog(ic("bell",22)+" Should your "+thisApple()+" ring?",
    '<p style="margin:0 0 8px">When a co-rider writes or the time of your pool changes, your '+thisApple()+' can tell you. For that, Travel Saathi has to be on your Home Screen.</p>'+
    '<p class="hint" style="margin:0">It takes a few taps. We show you which.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Not now</button><a class="btn btn-primary" href="#install">Show me how</a></div>', closeOnLeave)
};
/* "Not now" waits a week. A question never opens over another box or while the student is typing: it waits its turn, for up to two
   minutes (v57). Before, whoever signed in through "Join" had the join box open and was never asked. */
function pushMaybeAsk(which){
  if (!which.ok() || Date.now() - (+(pushPrefGet(pushFlag("ask")) || 0)) < 7 * 86400000) return;
  const ask = left => setTimeout(() => {
    if (!me || !LIVE.uid || !which.ok()) return;
    if (dialogBusy() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)){ if (left) ask(left - 1); return; }
    pushPrefSet(pushFlag("ask"), String(Date.now())); which.open();
  }, 2500);
  ask(48);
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
  PUSH.busy = true; renderPushBits(); if (quiet) ringsOver();
  try {
    const sub = PUSH.sub || (PUSH.reg ? await PUSH.reg.pushManager.getSubscription() : null);
    if (sub){
      // both at once (v55): a slow server, or a tab closed right after "Sign out", mustn't leave this device subscribed
      const told = LIVE.sb && LIVE.uid ? Promise.resolve(LIVE.sb.rpc("remove_push_subscription", {p_endpoint:sub.endpoint})) : null;
      await Promise.all([sub.unsubscribe(), told].map(j => Promise.resolve(j).catch(() => {})));
    }
    PUSH.sub = null;
    if (!quiet){ pushPrefSet(pushFlag("off"), "1"); toast("Phone notifications are off on this device."); }
  } catch(e){}
  finally { PUSH.busy = false; renderPushBits(); }
}
async function pushTest(e){
  if (!LIVE.on){ toast("This is the demo. On travelsaathi.site your phone rings now."); return; }
  const done = working(e.currentTarget, "Sending…"), r = await LIVE.sb.rpc("send_test_notification");
  done(); toast(r.error ? liveErr(r.error) : "Test sent. It should pop up in a few seconds.");
}
function pushCardHtml(){
  const s = pushState(), on = s === "on" || s === "demo";
  // Only a problem gets a line of explanation (v41): otherwise the title and its buttons say it all.
  const msg = {
    "unsupported": "This browser can’t show notifications. Try Chrome on Android, or Safari on iPhone after adding the site to your Home Screen.",
    "ios-install": iphoneRings() ? "They work once Travel Saathi is on your Home Screen. Turn them on there." : "They need iOS 16.4 or newer.",
    "blocked": "Notifications are blocked for this site. Allow them in your browser’s site settings, then come back."
  }[s] || "";
  let btns = "";
  if (s === "off") btns = '<button class="btn btn-primary btn-sm" type="button" id="pushOn"'+(PUSH.busy?" disabled":"")+'>'+ic("bell",15)+(PUSH.busy?"Turning on…":"Turn on")+'</button>';
  if (s === "ios-install" && iphoneRings()) btns = '<a class="btn btn-ghost btn-sm" href="#install">Show me how</a>';
  if (on) btns = '<button class="btn btn-soft btn-sm" type="button" id="pushTest">Send a test</button>'+(LIVE.on ? '<button class="btn btn-ghost btn-sm" type="button" id="pushOff"'+(PUSH.busy?" disabled":"")+'>Turn off</button>' : '');
  return '<div class="toggle-card push-card"><div><b>Phone notifications</b>'+(msg ? '<small>'+msg+'</small>' : '')+(btns ? '<div class="push-btns">'+btns+'</div>' : '')+'</div></div>'+
    (on && hasFeature("chatPush") ? switchHTML(CHAT_SWITCH) : '');
}
function bindPushCard(root){
  const on = $("#pushOn", root), off = $("#pushOff", root), test = $("#pushTest", root);
  if (on) on.addEventListener("click", pushTurnOn);
  if (off) off.addEventListener("click", () => pushTurnOff(false));
  if (test) test.addEventListener("click", pushTest);
}
function renderPushBits(){
  const box = $("#pushBox");
  if (box && paint(box, pushCardHtml())) bindPushCard(box);
  const chats = $("#"+CHAT_SWITCH[0]); if (chats && me) chats.checked = me.chats !== false;
  const hint = $("#shPushHint");
  if (hint && pushState() !== "off") hint.remove();
}

