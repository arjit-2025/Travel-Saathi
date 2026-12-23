/* ---------- Live data (Supabase) ---------- */
const ME_DEFAULTS = {id:"me", phone:"", emergency:null, shareDefault:false, alerts:true, reminders:true, joins:true};

/* Sign-in is in exactly one of: "out", "needsProfile" (email confirmed, no profile yet), "in", or "unknown" (signed
   in, but the profile didn't load: never taken as "no profile", see liveAfterAuth). */
function authState(){ return me ? "in" : !(LIVE.on && LIVE.uid) ? "out" : LIVE.profileErr ? "unknown" : "needsProfile"; }
/* The saved sign-in (v55). supabase-js keeps it in the browser through this object, which works like the storage it uses
   by itself, plus what signing out on a shared computer needs: finish() removes it for certain, and from then on this page
   can't read it or bring it back; leaving() leaves a mark, so a sign-out that was cut short (the tab was closed at once)
   is finished the next time the app opens. */
const SESSION = {
  shut:false, mem:{},
  getItem(k){ if (this.shut) return null; let v = null; try { v = localStorage.getItem(k); } catch(e){} return v == null ? (this.mem[k] || null) : v; },
  setItem(k, v){ if (this.shut) return; try { localStorage.setItem(k, v); } catch(e){ this.removeItem(k); this.mem[k] = v; } },
  removeItem(k){ delete this.mem[k]; try { localStorage.removeItem(k); } catch(e){} },
  leaving(){ pushPrefSet("ts-leaving", "1"); },
  finish(){ this.shut = true; this.mem = {}; pushPrefSet("ts-leaving", null);
    try { Object.keys(localStorage).filter(k => /^sb-.+-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch(e){} },
  open(){ this.shut = false; }
};
/* The one way to reach the database. detectSessionInUrl is off (v55): students sign in with an emailed code only, and with
   it on, a doctored travelsaathi.site link could sign whoever opens it in to someone else's account. */
function makeClient(auth){
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth:Object.assign({detectSessionInUrl:false}, auth || {storage:SESSION})});
}
/* Signs this device out whatever the connection (v55). supabase-js asks the server first and keeps the sign-in when that
   fails: the app said "Signed out." and the next person on that computer was still signed in as the student. The server
   gets a few seconds to end the session everywhere, then it's gone from this device in any case. */
async function endSession(){
  const ask = ms => Promise.race([Promise.resolve().then(() => LIVE.sb.auth.signOut()).catch(e => ({error:e})), waitFor(ms, {error:"slow"})]);
  const r = await ask(serverPatience());
  SESSION.finish();
  if (r && r.error) await ask(500);   // there's nothing left to read, so this only tells the library and other tabs
}
function waitFor(ms, v){ return new Promise(r => setTimeout(() => r(v), ms)); }
function serverPatience(){ return navigator.onLine === false ? 500 : 4000; }
/* An action started before sign-in only runs if this sign-in finishes. */
$("#dlgSignin").addEventListener("close", () => { if (!me) pending = null; });
/* "Send a new code" waits 60 seconds between emails. */
let resendTimer = null;
function paintResend(){
  const b = $("#siResend"); if (!b) return;
  const left = LIVE.codeSentAt ? Math.ceil((LIVE.codeSentAt + 60000 - Date.now()) / 1000) : 0;
  b.disabled = left > 0; b.textContent = left > 0 ? "Send a new code in " + left + "s" : "Send a new code";
  clearTimeout(resendTimer); if (left > 0) resendTimer = setTimeout(paintResend, 1000);
}
$("#siResend").addEventListener("click", () => {
  const v = $("#siEmail").value.trim().toLowerCase();
  $("#siCodeErr").hidden = true;
  if (LIVE.on){ liveSendCode(v, $("#siCodeErr")); return; }
  LIVE.codeSentAt = Date.now(); paintResend(); toast("New code sent.");
});
$("#siRestart").addEventListener("click", async () => {
  // no forgetStudent() here: it's the same person, and the pool they typed before signing in must stay
  if (LIVE.on && LIVE.uid && !LIVE.leaving){
    LIVE.leaving = true; try { await endSession(); } finally { LIVE.leaving = false; }
    LIVE.uid = null; LIVE.email = ""; liveListen(); renderTop();
  }
  $("#siName").value = ""; siStep(1); setTimeout(() => $("#siEmail").focus(), 40);
});

/* The app is in exactly one of: "demo", "live", "stale" (live, but the last refreshes failed), "down". */
function setMode(mode){
  LIVE.mode = mode; LIVE.on = mode === "live" || mode === "stale"; LIVE.down = mode === "down";
  $$("[data-demo]").forEach(el => { el.hidden = mode !== "demo"; });
  const note = $("#netNote");
  note.hidden = !(mode === "stale" || mode === "down");
  note.querySelector("p").textContent = mode === "stale" ? "Connection lost. This is the last board we loaded; we’ll keep trying."
    : mode === "down" ? "Can’t reach the Travel Saathi server right now. We’ll keep trying." : "";
}
function liveRetry(){
  setInterval(async () => {
    if (document.hidden || !window.supabase || !window.supabase.createClient) return;
    try {
      LIVE.probe = LIVE.probe || makeClient({persistSession:false, autoRefreshToken:false});
      const res = await LIVE.probe.rpc("db_features");  // the same check as at start-up (490-live-startup)
      if (!res.error) location.reload();
    } catch(e){}
  }, 20000);
}

/* Re-draw the moment the next pool departs, instead of waiting for the minute timer. */
let departTimer = null;
function scheduleDeparture(){
  clearTimeout(departTimer);
  const now = Date.now(); let next = Infinity;
  pools.forEach(p => { const t = p.time.getTime(); if (!p.cancelled && t > now && t < next) next = t; });
  if (next === Infinity || next - now > 6*3600000) return;
  departTimer = setTimeout(() => {
    if (LIVE.on) liveRender(); else if (state.view !== "start" && state.view !== "board") renderView();
    scheduleDeparture();
  }, next - now + 500);
}
/* Phone numbers: Indian mobiles (10 digits starting 6-9, with or without +91 or 0) become "+91 98765 43210";
   other countries need a full number starting with + (8 to 15 digits). Anything else gives "". */
function cleanPhone(v){
  const raw = String(v || "").trim();
  let d = raw.replace(/\D/g, "");
  if (raw.startsWith("+") && !raw.startsWith("+91")) return d.length >= 8 && d.length <= 15 ? "+" + d : "";
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? "+91 " + d.slice(0, 5) + " " + d.slice(5) : "";
}
function liveErr(e){
  const m = (e && e.message) || "";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Can’t reach the server. Check your connection and try again.";
  if ((e && e.status === 429) || /rate limit/i.test(m)) return "Too many tries just now. Wait a few minutes and try again.";
  if (/captcha/i.test(m)) return "We couldn’t check that you’re a person. Wait a moment, then try again.";
  return m || "Something went wrong. Try again.";
}
function liveBusy(form, on, label){
  const b = form.querySelector('button[type="submit"]'); if (!b) return;
  if (on){ b.dataset.label = b.textContent; b.textContent = label || "Please wait..."; b.disabled = true; }
  else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
}
function guessName(email){
  const local = String(email || "").split("@")[0].replace(/[._\d]+/g, " ").trim();
  return local ? local.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").slice(0, 30) : "";
}

