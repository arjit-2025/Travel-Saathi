/* ---------- Settings ----------
   Runs in the page's head, before everything else (shell.html). All of it is public: anyone can read it in the page. */
const SUPABASE_URL = "https://euffabiywfsfnfcwvjjg.supabase.co", SUPABASE_KEY = "sb_publishable_AzSifTMB_Dcx0U3qHQ_-4w_Ie1BbUoH";
/* When the database can't be reached: "error" says so and keeps trying (the live site), "demo" shows sample pools (previews,
   browser checks, tools/serve.py). */
const LIVE_FALLBACK = "error";
/* Bot check at sign-in (415-live-botcheck): the Cloudflare Turnstile SITE key. It is public, like SUPABASE_KEY; the
   secret key goes only into Supabase. "" = no bot check. (let, so the browser checks can switch it on.) */
let TURNSTILE_SITE_KEY = "";
/* Address search and map: free OpenStreetMap services, no key or account needed. "off" = common places only. */
const MAP_MODE = "osm";
