const SUPABASE_URL = "https://euffabiywfsfnfcwvjjg.supabase.co", SUPABASE_KEY = "sb_publishable_AzSifTMB_Dcx0U3qHQ_-4w_Ie1BbUoH", LIVE_FALLBACK = "error";
/* Address search and map: free OpenStreetMap services, no key or account needed. "off" = common places only. */
const MAP_MODE = "osm";
const LIVE = {mode:"demo", on:false, down:false, sb:null, uid:null, email:"", timer:null, authBusy:false, fails:0, codeSentAt:0, serverReads:{}, notifsLoaded:false, rt:{}, features:null, featuresState:"unknown", boardSig:""};
const reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const MIN = 60000;

