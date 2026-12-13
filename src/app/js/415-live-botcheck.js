/* ---------- Bot check at sign-in (Cloudflare Turnstile, free, v45) ----------
   Stops bots asking for sign-in codes, which use up the email allowance and bounce. Off until TURNSTILE_SITE_KEY is
   set in 000-config. Supabase checks the token only once CAPTCHA protection is on there (docs/SETUP.md), so the app
   can send tokens before that. The check is invisible; Cloudflare shows a tick box only when it isn't sure.
   api.js has no integrity pin: Cloudflare changes it and says it must load straight from them. */
const BOT = {id:null, token:"", waiters:[], loading:null, wait:20000};
function botCheckOn(){ return LIVE.on && !!TURNSTILE_SITE_KEY; }
function botLoad(){
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!BOT.loading) BOT.loading = new Promise(res => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true;
    s.onload = () => res(window.turnstile || null);
    s.onerror = () => { BOT.loading = null; res(null); };  // try again next time
    document.head.appendChild(s);
  });
  return BOT.loading;
}
function botGot(t){ BOT.token = t || ""; if (BOT.token) BOT.waiters.splice(0).forEach(f => f(BOT.token)); }
/* Starts the check when the sign-in box opens, so the token is usually ready before "Send code". */
async function botStart(){
  if (!botCheckOn() || BOT.id !== null) return;
  const ts = await botLoad();
  if (!ts || BOT.id !== null || !$("#dlgSignin").open) return;
  try {
    BOT.id = ts.render("#siBot", {sitekey:TURNSTILE_SITE_KEY, action:"sign-in", appearance:"interaction-only", size:"flexible",
      theme:document.documentElement.getAttribute("data-theme") || "auto",
      callback:botGot, "expired-callback":() => { BOT.token = ""; }, "error-callback":() => { BOT.token = ""; }});
  } catch(e){ BOT.id = null; }
}
/* The token for one code request: waits for the check (and the tick box, if Cloudflare shows one). "" = no token. */
async function botToken(){
  if (!botCheckOn()) return null;
  if (BOT.token) return BOT.token;
  await botStart();
  if (BOT.token) return BOT.token;
  return new Promise(res => {
    const t = setTimeout(() => { BOT.waiters = BOT.waiters.filter(f => f !== done); res(""); }, BOT.wait);
    const done = tok => { clearTimeout(t); res(tok); };
    BOT.waiters.push(done);
  });
}
/* A token works once: after each code request, start a fresh check for "Send a new code". */
function botUsed(){
  BOT.token = "";
  if (BOT.id !== null && window.turnstile){ try { window.turnstile.reset(BOT.id); } catch(e){} }
}
function botStop(){
  if (BOT.id !== null && window.turnstile){ try { window.turnstile.remove(BOT.id); } catch(e){} }
  BOT.id = null; BOT.token = ""; BOT.waiters.splice(0).forEach(f => f(""));
}
// nothing keeps checking in the background once the box is closed
$("#dlgSignin").addEventListener("close", botStop);
