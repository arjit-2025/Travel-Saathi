const SUPABASE_URL = "https://euffabiywfsfnfcwvjjg.supabase.co", SUPABASE_KEY = "sb_publishable_AzSifTMB_Dcx0U3qHQ_-4w_Ie1BbUoH", LIVE_FALLBACK = "error";
/* Bot check at sign-in (415-live-botcheck): the Cloudflare Turnstile SITE key. It is public, like SUPABASE_KEY; the
   secret key goes only into Supabase. "" = no bot check. (let, so the browser checks can switch it on.) */
let TURNSTILE_SITE_KEY = "";
/* Address search and map: free OpenStreetMap services, no key or account needed. "off" = common places only. */
const MAP_MODE = "osm";
const LIVE = {mode:"demo", on:false, down:false, sb:null, uid:null, email:"", timer:null, authBusy:false, profileErr:false, fails:0, codeSentAt:0, serverReads:{}, notifsLoaded:false, rt:{}, channels:[], listens:0, features:null, boardSig:""};
const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const MIN = 60000;

