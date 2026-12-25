/* ---------- The install page (v63) ----------
   travelsaathi.site/install (vercel.json sends it to #install): one link for every phone, in place of a file to download. It looks at the
   browser and shows only what this one needs: a button where the browser can ask by itself (Chrome on Android and on computers), the taps
   one after another where the student has to do it (iPhones, and when Chrome isn't ready), the way out of the small browsers inside other
   apps, and the code for the phone on a laptop. Nothing about it is kept.
   What browsers do, as of December 2026:
   - Chrome, Edge, Opera and Samsung Internet send "beforeinstallprompt" when they're ready (INSTALL, 005-opening). Its prompt() works once, and
     only right after a tap. Chrome 158 added navigator.install(), which asks the same question at every tap. Firefox and Safari have neither.
   - Safari on an iPhone names its own version ("Version/27.0"); the iPhone's own number in that line stands still at 18. Since 26, Share is
     behind another button. What's on the Home Screen keeps its own storage there: students sign in once more.
   - getInstalledRelatedApps() says whether the app is here already (Chrome only; manifest: related_applications). An iPhone never tells. */
const INSTALL_LINK = "https://travelsaathi.site/install", SHORT_LINK = "travelsaathi.site/install", IN_THE_DEMO = "This is the demo. On travelsaathi.site this puts the app on your phone.";
const CHROME_LINK = "intent://"+SHORT_LINK+"#Intent;scheme=https;package=com.android.chrome;end";
/* The code for that link: 29 rows of 29 squares, eight hexadecimal digits a row, 1 = dark. It never changes, so there's nothing to load for it. The
   check installCode reads it like a camera does. */
const LINK_CODE = "1fd43f7f105968411747e45d1751195d17438e5d104c46411fd5557f001eca0016e2dc4b00a636f11dfa6cb6048de6e10ed80e2c0d0682470add5ea71d80b0921de327ba0a93a9ae176b248400a51ce4085ebffc0012df1f1fda975a105b111b174469f617527f9917595a251049f19a1fd2178a";
function linkCode(){
  let d = "";
  LINK_CODE.match(/.{8}/g).forEach((row, y) => parseInt(row, 16).toString(2).padStart(29, "0").replace(/1+/g, (run, x) => { d += "M"+x+" "+y+"h"+run.length+"v1h-"+run.length+"z"; }));
  return '<div class="in-qr"><svg viewBox="-4 -4 37 37" role="img" aria-label="QR code that opens '+SHORT_LINK+'" shape-rendering="crispEdges"><path d="'+d+'"/></svg></div>';
}
/* The icon as it stands on the Home Screen (apple-touch-icon.png). It's the same in both looks. */
const APP_ICON = '<svg class="in-icon" viewBox="0 0 64 64" aria-hidden="true"><path fill="#FF8133" d="M0 0h64v64H0z"/><path d="M15.3 32h33.4M33.6 16.9 48.7 32 33.6 47.1" fill="none" stroke="#0A1033" stroke-width="5.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ---------- which phone, which browser ---------- */
/* Chrome with "Desktop site" on, as on Android tablets, says it's a Linux computer, but one that is touched. */
function onAndroid(){ const ua = navigator.userAgent; return /Android/.test(ua) || /Linux/.test(ua) && TOUCH.matches; }
/* The app whose own small browser this is: its name, or "Another app". "" = a browser of its own. */
function insideApp(){
  const ua = navigator.userAgent, m = /Instagram|Snapchat|LinkedIn|Telegram|WhatsApp|Pinterest/.exec(ua);
  return m ? m[0] : /Twitter/.test(ua) ? "X" : /\bFBA[NV]\b|FB_IAB/.test(ua) ? "Facebook" : /\bGSA\//.test(ua) ? "The Google app" : /; wv\)/.test(ua) || isIOS() && !/Safari\//.test(ua) ? "Another app" : "";
}
/* Safari's version on an iPhone or iPad; 0 = another browser. */
function safariHere(){ const ua = navigator.userAgent, m = /Version\/(\d+(?:\.\d+)?)/.exec(ua); return m && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|YaBrowser|Brave/.test(ua) ? +m[1] : 0; }
/* Only an app on the Home Screen can ring on an iPhone, from iOS 16.4 (160-push). */
function iphoneRings(){ const v = safariHere(), m = /OS (\d+)_(\d+)/.exec(navigator.userAgent); return v ? v >= 16.4 : !m || +m[1] > 16 || +m[1] === 16 && +m[2] >= 4; }
function thisApple(){ return /iPhone|iPod/.test(navigator.userAgent) || INSTALL.as ? "iPhone" : "iPad"; }
const canAsk = () => !!(INSTALL.ask || navigator.install || "onbeforeinstallprompt" in window);
/* What this browser needs. INSTALL.as: the phone that the demo shows (demoPhones). */
function installWay(){
  if (INSTALL.as) return INSTALL.as;
  if (isStandalone()) return "app";
  if (insideApp()) return isIOS() ? "insideIphone" : "inside";
  if (isIOS()) return "iphone";
  if (!onAndroid()) return "laptop";
  if (INSTALL.done || INSTALL.adding) return "done";
  // Chrome's own name ends with "Safari/537.36"; the browsers made from it add theirs, and their menus have other words
  return canAsk() && !INSTALL.hand ? "android" : INSTALL.hand && /like Gecko\) Chrome\/[\d.]+ (Mobile )?Safari\/[\d.]+$/.test(navigator.userAgent) ? "hand" : "other";
}

/* ---------- the page ---------- */
const inTop = (title, text, more) => '<div class="in-top"><div class="in-head">'+APP_ICON+'<h1 class="page-title" id="installTitle" tabindex="-1">'+title+'</h1></div><p>'+text+'</p>'+(more || "")+'</div>';
const GET_THE_APP = 'Get the <span class="hl">app</span>', STEP_FIRST = 'One step <span class="hl">first</span>';
/* A step: its words, the sign that belongs to it, small words, and a picture of where it is. What belongs to the phone is drawn light, with a
   cobalt ring where to tap; orange stays for buttons of the app itself, or students would tap the picture. */
const sign = (icon, name) => '<span class="in-key" role="img" aria-label="'+name+'">'+ic(icon,18)+'</span>', hit = icon => '<span class="in-hit">'+ic(icon,18)+'</span>';
const bar = (left, right, kind) => '<span class="in-bar'+(kind || "")+'">'+left+right+'</span>', address = "<span>travelsaathi.site</span>";
function stepsHTML(list){
  return '<ol class="in-steps">'+list.map((s, i) => '<li><span class="in-no" aria-hidden="true">'+(i + 1)+'</span><div class="in-do"><div class="in-say"><span>'+s[0]+'</span>'+(s[1] || "")+'</div>'+
    (s[2] ? '<small>'+s[2]+'</small>' : "")+(s[3] ? '<div class="in-pic" aria-hidden="true">'+s[3]+'</div>' : "")+'</div></li>').join("")+'</ol>';
}
const reason = (icon, title, text) => '<li><span class="in-ic">'+ic(icon,22)+'</span><span><b>'+title+'</b>'+text+'</span></li>';
const REASONS = () => '<ul class="in-list">'+reason("home", "One tap away", "On your Home Screen, like any other app.")+reason("bell", "Your phone rings", "When a co-rider writes, or your pool moves to another time.")+
  reason("nosignal", "Works without signal", "Your next ride, its chat and the numbers stay on your phone.")+'</ul>';
/* What can change while the page is open has a place of its own, or the headline's marker would move again and the keyboard would be lost. Below: the
   way on without installing (a visitor looks at the pools first, a student goes back to where they came from), and on a laptop this computer. The
   button's place there is kept while it isn't sure yet whether this browser can install anything. */
const MORE = '<p class="in-more" id="inMore"></p>', HERE = '<div class="in-here" id="inHere"></div>';
const wayOn = () => me || waitingForMe() ? 'Not now? <a class="link-btn" href="#'+(INSTALL.from || "explore")+'">Go back</a>' : 'Not sure yet? <a class="link-btn" href="#explore">Look around first</a>';
const thisComputer = () => INSTALL.done ? '<p>'+ic("check",18)+'It’s on this computer, too.</p>'
  : '<button class="btn btn-ghost'+(INSTALL.ask || navigator.install || INSTALL.as ? "" : " in-later")+'" type="button" data-in="install">'+ic("save",18)+'Install it on this computer</button>';
const copyCard = where => '<div class="in-card"><h2>Or copy the link</h2><p>Then paste it into '+where+'.</p><div class="in-copy"><span class="in-bar"><span>'+SHORT_LINK+'</span></span><button class="btn btn-ghost btn-sm" type="button" data-in="copy">Copy</button></div></div>';
const friendCard = () => '<div class="in-card"><h2>Get a friend on board</h2><p>They point their camera at this code. It works on every phone.</p>'+linkCode()+'<p class="in-addr">'+SHORT_LINK+'</p><button class="btn btn-primary btn-block" type="button" data-in="send">'+ic("share",18)+'Send the link</button></div>';
const openChrome = '<a class="btn btn-primary btn-block" data-in="chrome" href="'+CHROME_LINK+'">Open in Chrome'+ic("external",19)+'</a>';
const smallBrowser = who => who+' opened this page in a small browser of its own. Nothing can be installed from there.';
/* The first taps on an iPhone, by the browser: where Share is. */
function iphoneFirst(v, iphone){
  const share = ["Tap <b>Share</b>", sign("up", "Share: a box with an arrow up"), "In sight already? Skip step 1."];
  // iPads, and Chrome on an iPhone. Other browsers there have it somewhere in a menu
  if (!iphone) return [["Tap "+sign("up", "Share: a box with an arrow up")+" next to the address", "", v ? "" : "Not there? Then open this page in Safari.", bar(address, hit("up"))]];
  if (v >= 27) return [["Tap "+sign("menu", "the three lines")+" next to the address", "", "", bar(hit("menu"), address, " left")], share];
  if (v >= 26) return [["Tap "+sign("dots", "the three dots")+" next to the address", "", "", bar(address, hit("dots"))], share];
  return [["Tap "+sign("up", "Share: a box with an arrow up")+" at the bottom of Safari", "", "", bar(ic("prev",19)+ic("next",19)+hit("up"), ic("book",19)+ic("tabs",19), " tools")]];
}
const INSTALL_PAGES = {
  android:() => inTop(GET_THE_APP, "Free for UPES students. You don’t need the Play Store.", '<button class="btn btn-primary btn-block" type="button" data-in="install">'+ic("save",21)+'Install</button>')+REASONS()+MORE,
  hand:() => inTop(GET_THE_APP, "Chrome isn’t ready for one tap yet. By hand it goes like this:")+stepsHTML([
    ["Tap "+sign("dotsv", "the three dots")+" next to the address", "", "", bar(address, hit("dotsv"))],
    ["Tap <b>Install and create shortcut</b>", "", "It can also be called “Add to Home screen”."],
    ["Tap <b>Install</b>", "", "", '<span class="in-sheet">'+APP_ICON+'<span>Travel Saathi</span><span class="in-chip">Install</span></span>']])+MORE,
  other:() => inTop(STEP_FIRST, "This browser can’t put the app on your phone in one tap. Chrome can.", openChrome)+copyCard("Chrome"),
  inside:() => inTop(STEP_FIRST, smallBrowser(INSTALL.as ? "Instagram" : insideApp()), openChrome)+copyCard("Chrome"),
  insideIphone:() => { const who = INSTALL.as ? "Instagram" : insideApp(), insta = who === "Instagram"; return inTop(STEP_FIRST, smallBrowser(who))+stepsHTML([
    insta ? ["Tap "+sign("dots", "the three dots")+" at the top right", "", "", bar(address, hit("dots"))] : ["Open the app’s menu", sign("dots", "often three dots")],
    ["Tap <b>"+(insta ? "Open in external browser" : "Open in Safari")+"</b>", sign("external", "an arrow out of a box"), insta ? "" : "It can also be called “Open in browser”."]])+copyCard("Safari"); },
  iphone(){
    const v = INSTALL.as ? 27 : safariHere(), what = thisApple();
    return inTop(GET_THE_APP, "A few taps"+(v ? " in Safari" : "")+", no App Store."+(iphoneRings() ? ' Then it can ring when a <span class="in-one">co-rider</span> writes.' : ""))+stepsHTML(iphoneFirst(v, v && what === "iPhone").concat([
      ["Tap <b>Add to Home Screen</b>", sign("plusbox", "a plus in a box"), v && v < 26 ? "Scroll down a little to find it." : "Not there? Scroll down, or tap “View More”."],
      ["Tap <b>Add</b>", v && v < 26 ? "" : '<span class="in-tick" aria-hidden="true"></span>', v && v < 26 ? "" : v ? "Leave “Open as Web App” on." : "If it asks, leave “Open as Web App” on."]]))+
      '<p class="in-note">'+ic("user",20)+'<span><b>Then open it there and sign in.</b> Your '+what+' keeps the app apart from '+(v ? "Safari" : "the browser")+'.</span></p>'+MORE;
  },
  done:() => (INSTALL.adding && !INSTALL.done ? inTop('Almost <span class="hl">there</span>', "Your phone is putting it on your Home Screen. That can take half a minute. From then on, open it with this icon.")
    : inTop('It’s on your <span class="hl">phone</span>', "From now on, open it with this icon."))+friendCard(),
  app:() => inTop('It’s on your <span class="hl">'+device()+'</span>', "You’re in the app right now.")+friendCard(),
  laptop:() => '<div class="in-top"><div class="in-head">'+APP_ICON+'<h1 class="page-title" id="installTitle" tabindex="-1">'+GET_THE_APP+'</h1></div>'+
    '<p>Point your phone’s camera at the code, or type <b>'+SHORT_LINK+'</b> there. Free for UPES students, and without any app store.</p>'+linkCode()+HERE+'</div>'+REASONS()+MORE
};
/* In the demo, where nobody has every phone at hand: the page as each of them sees it. */
const DEMO_PHONES = [["android", "Android"], ["iphone", "iPhone"], ["inside", "inside Instagram"], ["done", "once it’s installed"], ["laptop", "a laptop"]];
const demoPhones = () => LIVE.on ? "" : '<div class="in-demo"><p>Demo: see it on</p><div class="chips">'+DEMO_PHONES.map(p => '<button class="chip" type="button" data-as="'+p[0]+'" aria-pressed="'+(p[0] === installWay())+'">'+p[1]+'</button>').join("")+'</div></div>';
function renderInstall(){
  const way = installWay(), body = $("#installBody"); body.className = "in-page in-"+way;
  paint(body, INSTALL_PAGES[way]()+demoPhones());
  [["#inHere", thisComputer], ["#inMore", wayOn]].forEach(x => { const el = $(x[0], body); if (el) paint(el, x[1]()); });
}
/* Coming to the page, from another one or at the start, and leaving it. The steps by hand stay for one visit only: next time the browser may be
   ready. And a "Pool full!" that waited shows now. */
function installEnter(from){ INSTALL.from = from; lookInstalled(); }
function installLeave(){ INSTALL.hand = false; flushAris(); }
/* Is the app on this device already? */
function lookInstalled(){
  if (!LIVE.on || INSTALL.looked || isStandalone() || !navigator.getInstalledRelatedApps) return;
  INSTALL.looked = true; navigator.getInstalledRelatedApps().then(apps => { if (apps.length && !INSTALL.ask){ INSTALL.done = true; INSTALL.tell(); } }, () => {});
}
/* The browser is ready, or the app is on the phone. */
INSTALL.tell = () => {
  if (INSTALL.done && INSTALL.adding){ INSTALL.adding = false; if (state.view !== "install") toast("Travel Saathi is on your Home Screen."); }
  if (INSTALL.here) INSTALL.here();
  if (state.view === "install") renderInstall(); else if (state.view === "profile" && me) renderAppCard();
};

/* ---------- the taps ---------- */
/* The browser's own question: "yes", "no", or "" when it can't ask. It may only just be getting ready, so the tap waits for it a moment, though
   not longer than a tap counts (five seconds in Chrome). */
async function askInstall(){
  if (!INSTALL.ask && !navigator.install){ await Promise.race([new Promise(go => { INSTALL.here = go; }), waitFor(3500)]); INSTALL.here = null; }
  try {
    if (INSTALL.ask){ const q = INSTALL.ask; INSTALL.ask = null; await q.prompt(); return (await q.userChoice).outcome === "accepted" ? "yes" : "no"; }
    if (navigator.install){ await navigator.install(); return "yes"; }
  } catch(e){ if (e && e.name === "AbortError") return "no"; }
  return "";
}
async function installNow(btn){
  if (!LIVE.on){ toast(IN_THE_DEMO); return; }
  const done = working(btn, "One moment…"), said = await askInstall(); done();
  if (said === "no") return;
  if (said && onAndroid() && !INSTALL.done) INSTALL.adding = true; else if (said) INSTALL.done = true; else INSTALL.hand = true;
  if (state.view !== "install"){ if (said) renderAppCard(); else go("install"); return; }
  renderInstall(); $("#installTitle").focus({preventScroll:true}); window.scrollTo({top:0, behavior:"instant"});
}
function sendLink(){
  const copied = () => { const words = () => toast(INSTALL_LINK); if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(INSTALL_LINK).then(() => toast("Copied. Paste it in any chat."), words); else words(); };
  if (navigator.share) navigator.share({title:"Travel Saathi", text:"Cab pools for UPES students. Get the app:", url:INSTALL_LINK}).catch(e => { if (!e || e.name !== "AbortError") copied(); }); else copied();
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-in]"), as = e.target.closest("[data-as]");
  if (as){ INSTALL.as = as.dataset.as; renderInstall(); window.scrollTo({top:0, behavior:"instant"}); }
  if (!b) return;
  if (b.dataset.in === "install") installNow(b);
  else if (b.dataset.in === "copy") copyWords(b, INSTALL_LINK, $(".in-bar span", b.parentNode));
  else if (b.dataset.in === "send") sendLink();
  else if (!LIVE.on){ e.preventDefault(); toast(IN_THE_DEMO); }   // "Open in Chrome" would leave the demo
});

/* ---------- the card on top of Profile > Settings, until the app is on this phone ---------- */
function appCardHTML(){
  if (isStandalone() || onAndroid() && INSTALL.done) return "";
  const android = onAndroid() && !insideApp(), where = isIOS() ? "Free, and without the App Store." : onAndroid() ? "Free, and without the Play Store." : "Free, and without any app store.";
  return '<div class="toggle-card pf-app"><b>Get the app</b><p class="hint">'+(INSTALL.adding ? "Your phone is putting it on your Home Screen. That can take half a minute." : "On your "+(TOUCH.matches ? "" : "phone’s ")+"Home Screen, one tap away. "+where)+'</p>'+
    (INSTALL.adding ? "" : android && INSTALL.ask ? '<button class="btn btn-primary btn-sm" type="button" data-in="install">'+ic("save",16)+'Install</button>' : '<a class="btn btn-primary btn-sm" href="#install">'+(android ? ic("save",16)+"Install" : "Show me how")+'</a>')+'</div>';
}
function renderAppCard(){ const el = $("#pfApp"); if (el){ paint(el, appCardHTML()); lookInstalled(); } }
