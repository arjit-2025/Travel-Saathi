/* ---------- The blush look: softer colours for women (v54) ---------- */
/* On while the signed-in student's profile says Woman; everyone else keeps the usual look. Only the styling changes
   (175-blush.css: colours and rounder cards), never what a page shows or does. She can pick Classic in Profile >
   Colours, because the look tells anyone who sees her screen that this is a woman's account. Remembered on this device
   only, like the theme: "ts-look" is "blush" while the look is on (005-opening then opens the page in it, so nothing
   flashes) or "classic" if she chose so. */
const LOOK_BARS = $$('meta[name="theme-color"]').map((m, i) => ({el:m, usual:m.content, blush:["#FCEEF2","#1F0A17"][i]}));  // the phone's own bar, light and dark
let lookPick = "", lookTold = false;
try { lookPick = localStorage.getItem("ts-look") || ""; lookTold = localStorage.getItem("ts-look-told") === "1"; } catch(err){}
function keepLook(v){ lookPick = v; try { if (v) localStorage.setItem("ts-look", v); else localStorage.removeItem("ts-look"); } catch(err){} }
function keepLookTold(){ lookTold = true; try { localStorage.setItem("ts-look-told", "1"); } catch(err){} }
function blushOn(){ return document.documentElement.getAttribute("data-look") === "blush"; }
/* renderTop() calls this first, and renderTop() runs after every sign-in, sign-out, start-up and Profile save. */
function paintLook(){
  const root = document.documentElement, known = !waitingForMe();   // while the profile is still loading, the page keeps the look it opened in
  const on = known ? canWomen() && lookPick !== "classic" : blushOn();
  if (on !== blushOn()){ if (on) root.setAttribute("data-look", "blush"); else root.removeAttribute("data-look"); }
  if (known && lookPick !== "classic" && on !== (lookPick === "blush")) keepLook(on ? "blush" : "");   // her Classic choice stays, also after signing out
  LOOK_BARS.forEach(b => { b.el.content = on ? b.blush : b.usual; });
  if (known && on && !lookTold){ lookTold = true; setTimeout(tellLook, 1500); }
}
/* Once on each device: say what this is, and offer the classic look right there. */
function tellLook(){
  if (!blushOn()){ lookTold = false; return; }               // signed out before it could show: next time, then
  if (dialogBusy() || $("#toasts").firstChild || $("#news").firstChild){ setTimeout(tellLook, 2000); return; }   // one thing at a time: no open box, no other message
  keepLookTold();
  toast("This is the blush look for women. Prefer the classic one?", {label:"Use classic", fn:() => setLook("classic")});
}
function setLook(v){
  keepLook(v === "classic" ? "classic" : ""); keepLookTold(); paintLook();
  $$("[data-look-set]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.lookSet === v)));
  toast(v === "classic" ? "Classic look on. You can switch back in Profile." : "Blush look on.");
}
/* Profile > Preferences, under Appearance. Only women see it: everyone else has one look. */
function lookCardHTML(){
  if (!canWomen()) return "";
  return '<div class="toggle-card pf-theme"><div><b>Colours</b><small>Blush is only for women. Classic is what everyone else sees.</small></div><div class="seg" role="group" aria-label="Colours">'+
    [["blush","Blush"],["classic","Classic"]].map(o => '<button type="button" data-look-set="'+o[0]+'" aria-pressed="'+(blushOn() === (o[0] === "blush"))+'">'+o[1]+'</button>').join("")+'</div></div>';
}
document.addEventListener("click", e => { const b = e.target.closest("[data-look-set]"); if (b) setLook(b.dataset.lookSet); });

