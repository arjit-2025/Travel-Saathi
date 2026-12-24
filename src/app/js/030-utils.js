/* ---------- Utils ---------- */
const $ = (s, r) => (r||document).querySelector(s);
const $$ = (s, r) => Array.from((r||document).querySelectorAll(s));
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c])); }
function pad(n){ return (n<10?"0":"")+n; }
function normCode(s){ return String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,""); }
function cap(p){ return CABS[p.cab].seats; }
function free(p){ return cap(p) - p.members.length; }
function isLeft(p){ return p.time.getTime() < Date.now(); }
/* The one place that says what state a pool is in. */
function poolStatus(p){ return p.cancelled ? "cancelled" : isLeft(p) ? "departed" : free(p) === 0 ? "full" : "open"; }
/* A feature from a database update the owner hasn't run yet is used only once db_features() reports its flag.
   Once the owner has run that update, remove the check and any fallback (CLAUDE.md). hasFeature(): the same, and true in the demo. */
function featureKnown(name){ return !!(LIVE.features && LIVE.features[name] === true); }
function hasFeature(name){ return !LIVE.on || featureKnown(name); }
/* Every time limit the app uses comes from the database (app_settings) when it can; these are the same numbers as a fallback. */
const TIMING_DEFAULTS = {chatGraceHours:6, boardDays:7, cleanupDays:30, reportKeepDays:365, unfinishedSignupDays:7, maxAlerts:10, matchKm:3, maxTimeChanges:3, timeNoticeHours:2};
function timing(k){ const s = LIVE.features && LIVE.features.settings; const v = s ? +s[k] : NaN; return v > 0 ? v : TIMING_DEFAULTS[k]; }
function chatGrace(){ return timing("chatGraceHours") * 3600000; }
function chatOpen(p){ return !p.cancelled && p.time.getTime() > Date.now() - chatGrace(); }
function isDeparted(p){ const s = poolStatus(p); return s === "departed" || s === "cancelled"; }
/* For two hours after the planned time my ride is under way (v57), unless nobody joined it. A cab often comes late, and whoever still waits
   at the pickup point needs the chat and the numbers more than ever: until then it stays "your ride" on Home, in My rides and in
   Chats, and only after that the app asks how it was. */
const RIDE_TIME = 2*3600000;
function underway(p){ return isMember(p) && p.members.length > 1 && poolStatus(p) === "departed" && Date.now() - p.time < RIDE_TIME; }
function isOver(p){ return isDeparted(p) && !underway(p); }
/* Something is missing or wrong in a form (v57): the words stand between the label and the field they're about, where neither the
   keyboard nor a list of places covers them, and the field gets the cursor. They go as soon as it's changed. */
function fieldError(el, text){
  fieldOk(el);
  const lab = el.closest("label") || $('label[for="'+el.id+'"]'), er = document.createElement("p");
  er.className = "error field-error"; er.id = el.id+"-error"; er.setAttribute("role", "alert"); er.textContent = text;
  lab.insertAdjacentElement(lab.contains(el) ? "beforebegin" : "afterend", er);
  el.focus({preventScroll:true}); el.setAttribute("aria-invalid", "true"); el.setAttribute("aria-describedby", er.id);
  er.scrollIntoView({block:"center", behavior:reduce ? "auto" : "smooth"});
}
function fieldOk(el){ const er = document.getElementById(el.id+"-error"); if (er){ er.remove(); el.setAttribute("aria-invalid", "false"); el.removeAttribute("aria-describedby"); } }
function formOk(form){ $$(".field-error", form).forEach(er => fieldOk(document.getElementById(er.id.replace(/-error$/, "")))); }
["input", "change"].forEach(ev => document.addEventListener(ev, e => { if (e.target.id) fieldOk(e.target); }));
/* What this tab remembers until it's closed (v57): phones with little memory close a page while the student looks for the sign-in
   code in the mail app, and then what was typed must still be there. */
function tabKeep(k, v){ try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch(e){} }
function tabKept(k){ try { return JSON.parse(sessionStorage.getItem(k)) || null; } catch(e){ return null; } }
/* A number of its own for a pool or a message (update 19): the database takes each only once, whoever sent it a second time, the
   student, the app or the browser by itself. */
function newRef(){
  if (crypto.randomUUID) return crypto.randomUUID();
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => (x + 256).toString(16).slice(1)).join("");   // older phones
  return hex.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-4$3-a$4-$5");
}
/* A fault in our own code mustn't look like a lost connection, or leave a button waiting. */
function safely(f){ try { return f(); } catch(e){ console.error(e); } }
/* "in 25 min", for a pool that leaves within an hour and a half; "" for all others. */
function leavesIn(p){ const m = Math.ceil((p.time - Date.now())/MIN); return m > 0 && m <= 90 ? "in "+m+" min" : ""; }
function ends(p){ return [p.from, p.to]; }
function fmt12(d){ const h=d.getHours(), m=d.getMinutes(); return (h%12||12)+":"+pad(m)+" "+(h<12?"am":"pm"); }
function fmt24(d){ return pad(d.getHours())+":"+pad(d.getMinutes()); }
function dayKey(d){ return d.getFullYear()+"-"+d.getMonth()+"-"+d.getDate(); }
function fmtDay(d){ const t = new Date(), tm = new Date(Date.now()+86400000), y = new Date(Date.now()-86400000);
  if (dayKey(d)===dayKey(t)) return "Today"; if (dayKey(d)===dayKey(tm)) return "Tomorrow"; if (dayKey(d)===dayKey(y)) return "Yesterday";
  return fullDay(d); }
/* The same inside a sentence: "today", "tomorrow", "Sun, 20 Dec". */
function dayWords(d){ const t = fmtDay(d); return /^(Today|Tomorrow|Yesterday)$/.test(t) ? t.toLowerCase() : t; }
/* "Sun, 20 Dec" and "1,23,456", the way the browser writes them for India (en-IN). Asking the browser itself costs a slow phone
   a tenth of a second the first time, right when the first pools come. */
const WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"], MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sept","Oct","Nov","Dec"];
function fullDay(d){ return WEEKDAYS[d.getDay()]+", "+d.getDate()+" "+MONTHS[d.getMonth()]; }
function commas(n){ return String(Math.round(n)).replace(/(\d)(?=(\d\d)+\d$)/g, "$1,"); }
/* Directions between two places in Google Maps (the pool chat links to it). */
function mapsUrl(a, b){ const pt = x => encodeURIComponent((+x.lat).toFixed(6)+","+(+x.lng).toFixed(6)); return "https://www.google.com/maps/dir/?api=1&origin="+pt(a)+"&destination="+pt(b)+"&travelmode=driving"; }
function ago(d){ const m = Math.round((Date.now()-d.getTime())/MIN); if (m<1) return "just now"; if (m<60) return m+" min ago"; const h=Math.round(m/60); if (h<24) return h+" h ago"; if (h<48) return "yesterday"; return Math.round(h/24)+" days ago"; }
function rupees(n){ return "₹"+commas(n); }
/* "Riya", "Riya and Dev", "Riya, Dev and Noor" */
function listed(names){ return names.length > 1 ? names.slice(0, -1).join(", ")+" and "+names[names.length - 1] : names[0] || ""; }
function isoDate(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function findPool(id){ return pools.find(p => p.id===id) || null; }
function isMember(p){ return !!me && p.members.indexOf("me")>=0; }
function routeText(p){ const e = ends(p); return e[0].name+" → "+e[1].name; }
/* Women-only pools show to women students, and to nobody else (visitors: v55, men: v57; the database keeps them back too, updates 18
   and 19): where women meet, when and on which flight is not for everyone. */
function forWomen(p){ return p.women && !canWomen() && !isMember(p); }
/* all: also what the women-only button in the top bar hides just now. */
function visible(p, all){ return !p.cancelled && !forWomen(p) && (state.blocked.indexOf(p.host) < 0 || isMember(p)) && (all || !state.womenMode || p.women); }
function openPools(all){ return pools.filter(p => visible(p, all) && !isDeparted(p)).sort((a,b)=>a.time-b.time); }
function myPools(){ return me ? pools.filter(p => !p.cancelled && isMember(p)) : []; }
/* My rides that aren't over, the one nearest to this moment first: the ride under way, or else the next one. */
function ridesNearest(){ const away = p => Math.abs(p.time - Date.now()); return myPools().filter(p => !isOver(p)).sort((a, b) => away(a) - away(b)); }

