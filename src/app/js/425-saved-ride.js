/* ---------- What this phone keeps of your next ride (v59) ----------
   There are dead spots on the road and at the station. So after every board that loaded, this phone keeps what a student needs there:
   the rides that aren't over, with their chats and the numbers co-riders share with them, their own profile, and the pools that leave
   next. It's the server's own answer (askBoard), only shorter, so takeBoard draws it like any other. The page itself is kept by the
   service worker (site/sw.js). Without a ride nothing is kept. All of it goes when the ride is over, on signing out (SESSION.finish),
   and when the sign-in it belongs to is gone. */
const KEPT_CHAT = 100, KEPT_POOLS = 60, SAVED_AFTER = 5000;
/* NUMBERS: for each of my rides {at, who, sharing, rows:[{id, phone, shares}]}, as the Contacts box last had them. lastBoard: the
   answer that was kept last. */
let NUMBERS = {}, lastBoard = null, saving = 0;

/* The sign-in that's saved in this browser (supabase-js keeps it, with the student's id and email address), or {}. */
function savedSession(){
  try { const k = Object.keys(localStorage).find(k => /^sb-.+-auth-token$/.test(k)); return k && JSON.parse(localStorage.getItem(k)) || {}; } catch(e){ return {}; }
}
function savedUser(){ return savedSession().user || {}; }
function signInId(){ return savedUser().id || ""; }
function dropSaved(){ NUMBERS = {}; lastBoard = null; pushPrefSet("ts-saved", null); }
/* When the page has time for it: drawing comes first, also on a slow phone. */
function keepSoon(got, uid){
  const no = ++saving, go = () => { if (no === saving) safely(() => { lastBoard = got; keepRide(uid); }); };
  if (window.requestIdleCallback) requestIdleCallback(go, {timeout:2000}); else setTimeout(go, 500);
}
function keepRide(uid){
  const got = lastBoard; if (!got || !me || !uid || uid !== LIVE.uid || uid !== signInId()) return;   // signed out meanwhile, here or in another tab
  const rides = myPools().filter(p => !isOver(p)).concat(fellThrough()), mine = new Set(rides.map(p => p.id)), names = {}, people = new Set();
  if (!rides.length){ dropSaved(); return; }
  const newest = r => listOf(r.messages).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
  const own = listOf(got.mine).filter(r => mine.has(r.id)).map(r => { const chat = newest(r); return Object.assign({}, r, {messages:chat.slice(0, KEPT_CHAT), cut:r.cut || chat.length > KEPT_CHAT}); });
  const soon = got.pools.filter(r => !mine.has(r.id) && new Date(r.departs_at) > Date.now()).slice(0, KEPT_POOLS);
  own.concat(soon).forEach(r => { people.add(r.host_id); listOf(r.riders).concat(listOf(r.messages)).forEach(x => people.add(x.user_id)); });
  people.forEach(id => { if (LIVE.names[id]) names[id] = LIVE.names[id]; });
  Object.keys(NUMBERS).forEach(id => { if (!mine.has(id)) delete NUMBERS[id]; });
  const put = pools => { localStorage.setItem("ts-saved", JSON.stringify({v:1, uid:uid, at:LIVE.boardAt, me:Object.assign({}, me, {email:undefined}), blocked:state.blocked.filter(id => people.has(id)), got:{pools:pools, mine:own, names:names}, numbers:NUMBERS})); };
  try { put(soon); } catch(e){ try { put([]); } catch(e2){ dropSaved(); return; } }   // hardly any room left in this browser: my own rides matter most
  askNumbers(rides.filter(p => p.members.length > 1 && chatOpen(p)), uid);
}

/* ---------- the co-riders' numbers ---------- */
/* Both answers of the Contacts box (440): do I share mine on this ride, and who's on it. */
function contactsOf(p){
  return Promise.all([
    LIVE.sb.from("pool_members").select("share_phone").eq("pool_id", p.id).eq("user_id", LIVE.uid).maybeSingle(),
    LIVE.sb.rpc("pool_contacts", {p_pool:p.id})
  ]);
}
const whoIsIn = p => p.members.slice().sort().join();
function takeNumbers(p, both){
  if (both[0].error || both[1].error) return false;
  NUMBERS[p.id] = {at:Date.now(), who:whoIsIn(p), sharing:!!(both[0].data && both[0].data.share_phone), rows:listOf(both[1].data).map(r => ({id:r.user_id, phone:r.phone || "", shares:!!r.shares}))};
  return true;
}
/* Asked for every five minutes at most, and when somebody has joined or left. */
let askingNumbers = false;
async function askNumbers(rides, uid){
  const old = rides.filter(p => { const n = NUMBERS[p.id]; return !n || Date.now() - n.at > 5*MIN || n.who !== whoIsIn(p); });
  if (askingNumbers || !old.length || offline()) return;
  askingNumbers = true; let some = false;
  try { for (const p of old){ const both = await contactsOf(p); if (uid !== LIVE.uid) break; some = takeNumbers(p, both) || some; } }
  catch(e){}
  finally { askingNumbers = false; }
  if (some && uid === LIVE.uid) safely(() => keepRide(uid));
}
/* A co-rider's number, "" when there's none on this phone. */
function savedNumber(p, m){
  if (!LIVE.on) return p.shareMe && users[m] && users[m].share ? users[m].phone : "";
  const n = NUMBERS[p.id], r = n && chatOpen(p) && n.rows.find(x => x.id === m); return r ? r.phone : "";
}
/* Why there's no number at all to call. */
function whyNoNumbers(p){
  const n = LIVE.on ? NUMBERS[p.id] : {sharing:p.shareMe};
  return !n ? "Your co-riders’ numbers aren’t saved on this "+device()+"." : !n.sharing ? "You don’t share your number on this ride, so you don’t see theirs." : "No co-rider shares a number on this ride.";
}

/* ---------- opening without a connection ---------- */
/* What's saved, or null. Whatever is over, or belongs to another sign-in, is thrown away here. */
function savedRide(){
  let k = null; try { k = JSON.parse(localStorage.getItem("ts-saved")); } catch(e){}
  if (!k) return null;
  const goesOn = r => Date.now() - new Date(r.departs_at) < (listOf(r.riders).length > 1 ? RIDE_TIME : 0);
  if (k.v !== 1 || !k.uid || k.uid !== signInId() || !k.me || !k.got || !(k.got.mine = listOf(k.got.mine).filter(goesOn)).length){ dropSaved(); return null; }
  return k;
}
/* Before the library is here nothing can be asked: every question gets the answer that a lost connection gives. */
const NO_LINE = new Proxy(function(){}, {
  get:(_, k) => k === "then" ? (yes, no) => Promise.resolve({data:null, error:{message:"Failed to fetch", status:0}}).then(yes, no) : NO_LINE,
  apply:() => NO_LINE
});
/* Puts the saved ride on the page while the app goes on trying to connect (initLive, 490). mode: "stale" when there's no connection,
   "slow" when there's only no answer yet. False when nothing is saved. */
function showSaved(mode){
  const k = LIVE.blank && !me ? savedRide() : null;
  if (k){
    if (!LIVE.sb) LIVE.sb = NO_LINE;
    LIVE.uid = k.uid; LIVE.email = savedUser().email || ""; me = Object.assign({}, ME_DEFAULTS, k.me, {email:LIVE.email}); NUMBERS = k.numbers || {}; state.blocked = listOf(k.blocked);
    unsentBack(); takeBoard(k.got, k.uid); LIVE.boardAt = k.at; LIVE.blank = false; LIVE.saved = true;
    document.documentElement.classList.remove("booting");
  }
  if (!LIVE.saved) return false;
  setMode(mode); if (k){ renderTop(); renderView(); openSharedPool(); }
  return true;
}
/* The phone itself says when it has no connection. The page says so two and a half seconds later, unless it was only for a moment. */
window.addEventListener("offline", () => setTimeout(() => {
  if (navigator.onLine === false && LIVE.mode === "live"){ LIVE.sick = false; setMode("stale"); redraw(); }
}, 2500));
