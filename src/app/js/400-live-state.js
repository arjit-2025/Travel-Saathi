/* ---------- Live data (Supabase) ---------- */
const ME_DEFAULTS = {id:"me", phone:"", emergency:null, shareDefault:false, alerts:true, reminders:true, joins:true, chats:true};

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
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {global:{fetch:fetchInTime}, auth:Object.assign({detectSessionInUrl:false}, auth || {storage:SESSION})});
}
/* Every question to the server gets an answer, or an error after 20 seconds (v56): a phone can show signal and still get
   nothing through, and then a button would go on saying "Joining…" for minutes. */
function fetchInTime(url, options){
  const stop = new AbortController(); setTimeout(() => stop.abort(), 20000);
  return fetch(url, Object.assign({}, options, {signal:stop.signal})).catch(e => { throw stop.signal.aborted ? new TypeError("Failed to fetch") : e; });
}
/* No answer came back. What was asked may have arrived all the same, so whatever changes something must bear being asked twice:
   joining or leaving again is the same as once; messages and new pools are looked for first (460-live-actions). */
function noAnswer(e){ return !!e && (e.status === 0 || (e.status >= 502 && e.status <= 504) || /^\s*<|Failed to fetch|NetworkError|Load failed|no answer|abort|upstream server|name resolution/i.test(e.message || "")); }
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
/* A promise, or an error when it takes longer than 20 seconds: a server that never answers counts as one that isn't there. */
function inTime(p){ return Promise.race([p, waitFor(20000).then(() => { throw new Error("no answer"); })]); }
function serverPatience(){ return navigator.onLine === false ? 500 : 4000; }
/* An action started before sign-in only runs if this sign-in finishes. */
$("#dlgSignin").addEventListener("close", () => { tabKeep("ts-code", null); if (!me) pending = null; });
/* What a sign-in was for, from its word (SIGN.then). */
function thenDo(word){
  const pool = /^pool (.+)$/.exec(word || "");
  return pool ? () => openPool(pool[1], "The pool you picked") : word === "publish" ? () => { go("start"); publishPool(); } : null;
}
/* The phone closed the page while the student was in the mail app: the box opens again at the code, for as long as that one can
   still be good, and goes on with what the sign-in was for (v57). */
function reopenCode(){
  const c = tabKept("ts-code"); if (!c || !c.email || Date.now() - c.at > 10*MIN || me || dialogBusy()) return;
  requireSignIn(thenDo(c.then), {then:c.then});
  $("#siEmail").value = c.email; LIVE.codeSentAt = c.at; codeStep(c.email, true);
}
/* Step two: the code is on its way. */
function codeStep(email, early){
  $("#siCodeHint").textContent = "We emailed a sign-in code to "+email+(early ? " a moment ago" : "")+". Check your inbox and your spam folder.";
  $("#siCode").value = SIGN.tried = ""; tabKeep("ts-code", {email:email, at:LIVE.codeSentAt, then:SIGN.then});
  siStep(2); paintResend(); setTimeout(() => $("#siCode").focus(), 40);
}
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

/* The app is in exactly one of: "demo" (sample data); on the live site "starting", "slow" (still starting after 8 seconds),
   "live", "stale" (a board is showing, but the last tries to refresh it failed) or "down" (nothing loaded, the server can't
   be reached). */
const MODE_NOTES = {slow:"Still connecting. Your internet seems slow.", stale:"Connection lost. This is the last board we loaded; we’ll keep trying.",
  down:"Can’t reach the Travel Saathi server right now. We’ll keep trying."};
function setMode(mode){
  LIVE.mode = mode; LIVE.on = mode !== "demo"; LIVE.down = mode === "down";
  $$("[data-demo]").forEach(el => { el.hidden = LIVE.on; });
  const kept = mode === "down" && tabKept("ts-unsent"), waits = !!kept && (kept.out || []).some(o => !o.no && Date.now() - o.at < 3600000);   // written before the page was closed (240)
  $("#netNote").hidden = !MODE_NOTES[mode]; $("#netNote p").textContent = (MODE_NOTES[mode] || "")+(waits ? " Your message to the pool is kept and goes out by itself." : "");
}

/* Re-draw the moment the next pool departs, instead of waiting for the minute timer. */
let departTimer = null;
function scheduleDeparture(){
  clearTimeout(departTimer);
  const now = Date.now(); let next = Infinity;
  pools.forEach(p => { const t = p.time.getTime(); if (!p.cancelled && t > now && t < next) next = t; });
  if (next === Infinity || next - now > 6*3600000) return;
  departTimer = setTimeout(() => {
    redraw(); scheduleDeparture();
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
  if (noAnswer(e)) return "Can’t reach the server. Check your connection and try again.";
  if (/error sending/i.test(m)) return "We couldn’t send the email just now. Wait a while, then try again.";   // the email service said no
  if (/^(57014|53\d{3}|PGRST00\d)$/.test((e && e.code) || "")) return "The server is busy right now. Try again in a moment.";
  if ((e && e.status === 429) || /rate limit/i.test(m)) return "Too many tries just now. Wait a few minutes and try again.";
  if (/captcha/i.test(m)) return "We couldn’t check that you’re a person. Wait a moment, then try again.";
  if (/\bJWT\b/i.test(m)) return "Your sign-in needs a refresh. Reload the page and try again.";
  // the database's own words for "you may not": the pool has changed since this page last looked
  if ((e && e.code === "42501") || /row-level security|permission denied/i.test(m)) return "That isn’t possible any more. Reload the page to see what changed.";
  // sentences written for students: the database's own (raise exception, P0001) and those of the sign-in service
  if (e && (e.code === "P0001" || e.__isAuthError) && !/^\W*$/.test(m)) return m;
  // anything else is a fault of ours, and its words help nobody: students once read: record "new" has no field "host_id" (v57).
  // The short code tells whoever looks after the site what happened
  console.error("Travel Saathi:", e);
  const code = String((e && (e.code || e.name)) || "").replace(/[^\w.-]/g, "").slice(0, 24);
  return "Something went wrong on our side"+(code ? " (code "+code+")" : "")+". Try again, and tell us if it keeps happening.";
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

