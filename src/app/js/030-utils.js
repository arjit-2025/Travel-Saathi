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
   Once the owner has run that update, remove the check and any fallback (CLAUDE.md). */
function featureKnown(name){ return !!(LIVE.features && LIVE.features[name] === true); }
/* Every time limit the app uses comes from the database (app_settings) when it can; these are the same numbers as a fallback. */
const TIMING_DEFAULTS = {chatGraceHours:6, boardDays:7, cleanupDays:30, reportKeepDays:365, unfinishedSignupDays:7, maxAlerts:10, matchKm:3};
function timing(k){ const s = LIVE.features && LIVE.features.settings; const v = s ? +s[k] : NaN; return v > 0 ? v : TIMING_DEFAULTS[k]; }
function chatGrace(){ return timing("chatGraceHours") * 3600000; }
function chatOpen(p){ return !p.cancelled && p.time.getTime() > Date.now() - chatGrace(); }
function isDeparted(p){ const s = poolStatus(p); return s === "departed" || s === "cancelled"; }
function ends(p){ return [p.from, p.to]; }
function fmt12(d){ const h=d.getHours(), m=d.getMinutes(); return (h%12||12)+":"+pad(m)+" "+(h<12?"am":"pm"); }
function fmt24(d){ return pad(d.getHours())+":"+pad(d.getMinutes()); }
function dayKey(d){ return d.getFullYear()+"-"+d.getMonth()+"-"+d.getDate(); }
function fmtDay(d){ const t = new Date(), tm = new Date(Date.now()+86400000), y = new Date(Date.now()-86400000);
  if (dayKey(d)===dayKey(t)) return "Today"; if (dayKey(d)===dayKey(tm)) return "Tomorrow"; if (dayKey(d)===dayKey(y)) return "Yesterday";
  return d.toLocaleDateString("en-IN",{weekday:"short", day:"numeric", month:"short"}); }
/* Directions between two places in Google Maps (the pool chat links to it). */
function mapsUrl(a, b){ const pt = x => encodeURIComponent((+x.lat).toFixed(6)+","+(+x.lng).toFixed(6)); return "https://www.google.com/maps/dir/?api=1&origin="+pt(a)+"&destination="+pt(b)+"&travelmode=driving"; }
function fullDay(d){ return d.toLocaleDateString("en-IN",{weekday:"short", day:"numeric", month:"short"}); }
function ago(d){ const m = Math.round((Date.now()-d.getTime())/MIN); if (m<1) return "just now"; if (m<60) return m+" min ago"; const h=Math.round(m/60); if (h<24) return h+" h ago"; if (h<48) return "yesterday"; return Math.round(h/24)+" days ago"; }
function rupees(n){ return "₹"+Number(n).toLocaleString("en-IN"); }
function isoDate(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function findPool(id){ return pools.find(p => p.id===id) || null; }
function isMember(p){ return !!me && p.members.indexOf("me")>=0; }
function routeText(p){ const e = ends(p); return e[0].name+" → "+e[1].name; }
/* Visitors don't see women-only pools (v55): the live site doesn't send them any since update 18, and the demo does the same. */
function visible(p){ if (p.cancelled || (p.women && !me)) return false; if (state.blocked.indexOf(p.host)>=0 && !isMember(p)) return false; if (state.womenMode && !p.women) return false; return true; }
function openPools(){ return pools.filter(p => visible(p) && !isDeparted(p)).sort((a,b)=>a.time-b.time); }
function myPools(){ return me ? pools.filter(p => !p.cancelled && isMember(p)) : []; }

