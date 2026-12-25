/* actions: each one says what it's doing on the button that was tapped (working, 140) until the page shows the result */
/* A try to post a pool whose answer is still missing, so it may be there: its number (ref), from, to and time, the whole form in one
   line (form), the pools I had before it, whether my phone number goes with it, and the pool it's to replace (drop). Kept in the tab
   too, because the phone may close the page while it waits (v57). */
let postTry = null;
function keepPost(t){ postTry = t; tabKeep("ts-post", t && Object.assign({}, t, {uid:LIVE.uid, at:Date.now()})); }
const myPosts = () => pools.filter(x => x.host === "me" && !x.cancelled);
const formWords = d => JSON.stringify([d.from && d.from.name, d.to && d.to.name, +d.time, d.cab, d.fare, d.bags, d.note, d.women, d.stops, d.code]);
/* The pool of that try, once it's on the board: a new one of mine, between the same places at the same time. The database tidies names,
   so the spot on the map counts too. What I posted on another device meanwhile is not it. */
const sameSpot = (a, b) => a.name === b.name || Math.abs(a.lat - b.lat) < .0005 && Math.abs(a.lng - b.lng) < .0005;
const arrived = t => myPosts().find(x => t.before.indexOf(x.id) < 0 && +x.time === t.time && sameSpot(x.from, t.from) && sameSpot(x.to, t.to));
/* That try is on the board: my number goes with it if I want that, and the pool it replaces goes now, not before, so that there's
   always one (v57). */
async function settle(id, share){
  const drop = postTry && postTry.drop, sharing = liveShareNumber(id, share); keepPost(null);
  if (drop && drop !== id){
    const res = await LIVE.sb.from("pools").update({cancelled:true}).eq("id", drop), old = findPool(drop);
    if (res.error) toast("Your new pool is on the board, but the old one is still there too. Cancel it in My rides."); else if (old) old.cancelled = true;
  }
  await sharing;
}
/* The page is back after the phone closed it, and the form with it (startKept, 130). */
function postBack(){
  const k = tabKept("ts-post"); if (!k) return;
  if (k.uid !== LIVE.uid || !k.from || Date.now() - k.at > 3600000){ keepPost(null); return; }
  postTry = k; postHere();
}
/* After every board that loaded: did a try without an answer arrive after all? Then the student hears of it, and the form has done its
   job. Not while Publish itself is looking, and not when the form was changed since: then the next tap asks which one counts. */
let posting = false;
function postHere(){
  const t = postTry, there = t && !posting && arrived(t); if (!there || t.form !== formWords(readStart())) return;
  settle(there.id, t.share); clearStartForm();
  toast("Your pool to "+there.to.name+" is on the board.", {label:"Open", fn:() => openPool(there.id)});
}
async function livePublish(d, fail, old){ posting = true; try { await postNow(d, fail, old); } finally { posting = false; } }
/* old: the pool that this one replaces */
async function postNow(d, fail, old){
  const trip = $("#sTrip").value.trim().toUpperCase().slice(0, 20), done = working($('#startForm button[type="submit"]'), "Publishing…");
  if (postTry){   // look before posting it a second time
    await lookAgain(); if (LIVE.fails){ done(); return fail(liveErr({status:0})); }
    const there = arrived(postTry);
    if (there){ done(); return postedBefore(there, d, fail); }
  }
  const ref = postTry ? postTry.ref : newRef(), words = formWords(d), spot = x => ({name:x.name, lat:x.lat, lng:x.lng});
  const drop = old ? old.id : postTry && postTry.form === words ? postTry.drop : null;   // asked for with this very form, not with another one later
  keepPost({ref:ref, from:spot(d.from), to:spot(d.to), time:+d.time, form:words, before:myPosts().map(x => x.id), share:!!d.share, drop:drop});
  const res = await LIVE.sb.from("pools").insert({ref:ref, from_name:d.from.name, from_address:(d.from.addr || "").slice(0, 300), from_lat:d.from.lat, from_lng:d.from.lng, to_name:d.to.name, to_address:(d.to.addr || "").slice(0, 300), to_lat:d.to.lat, to_lng:d.to.lng, departs_at:d.time.toISOString(), cab:d.cab, seats:CABS[d.cab].seats,
    fare:d.fare == null ? null : Math.min(100000, Math.round(d.fare)), bags:d.bags, note:d.note, stops:d.stops, trip_code:trip, women_only:d.women}).select("id").single();
  if (res.error && res.error.code === "23505"){   // the database has it: the browser sent it twice by itself, or the first try was only slow
    const own = await LIVE.sb.from("pools").select("id").eq("ref", ref).maybeSingle();
    if (!own.error && own.data) await liveRefresh();
    const p = own.data && findPool(own.data.id); done();
    return p ? postedBefore(p, d, fail) : fail(liveErr(own.error || {status:0}));   // not to be seen yet: the next tap looks again
  }
  if (res.error){
    if (!noAnswer(res.error)) keepPost(null);
    done(); return fail(liveErr(res.error)+(drop ? " Your old pool is still on the board." : ""));
  }
  const settled = settle(res.data.id, d.share); if (drop) await settled;
  await liveRefresh(); await settled;
  done(); published(res.data.id);
}
/* It's on the board already. When anything in the form was changed since that try, the student says which one counts: otherwise the
   board would have both, or a pool that isn't women-only although the switch is on now (v57). */
async function postedBefore(there, d, fail){
  const same = postTry.form === formWords(d); await settle(there.id, d.share);
  if (same) published(there.id); else keepWhich(there, d, fail);
}
function keepWhich(there, d, fail){
  const n = there.members.length - 1, btn = (id, words, main) => '<button class="btn '+(main ? "btn-primary" : "btn-ghost")+'" type="button" id="'+id+'">'+words+'</button>';
  const keep = btn("keepIt", "Keep that one", n > 0), change = btn("swapIt", "Replace it with the new one", !n);
  openDialog("Your pool is already on the board", '<p>Your first try did arrive, with what you had filled in then:</p><div class="shared-pool">'+poolCard(there, {preview:true, own:true})+'</div>'+
    (n > 0 ? '<p>'+(n === 1 ? "One student has" : n+" students have")+' already joined it. If you replace it, they’re told that it’s cancelled.</p>' : '')+'<div class="dlg-foot">'+(n > 0 ? change+keep : keep+change)+'</div>',
    body => {
      $("#keepIt", body).addEventListener("click", () => { closeDialog(); published(there.id); });
      $("#swapIt", body).addEventListener("click", () => { closeDialog(); livePublish(d, fail, there); });
    });
}
/* The pool is posted: its chat opens, with the box to share it. */
function published(id){
  clearStartForm();
  const p = findPool(id);
  if (!p){ toast("Pool published. It shows here once your connection is back."); go("rides"); return; }
  state.boardPool = id; state.boardTab = "chat"; offerReturn(p); go("board");
  setTimeout(() => sharePool(p, {fresh:true}), 450); pushMaybeAsk(COULD_RING);
}
async function liveJoin(p, ticket, btn, share){
  const done = working(btn, "Joining…");
  // the time this page showed at the tap goes along: when the host is changing it in this very moment, the rider is asked about the new one
  const res = await LIVE.sb.from("pool_members").insert({pool_id:p.id, time_ok:p.time.toISOString()});
  if (res.error && res.error.code !== "23505"){   // 23505: already in it
    done(); boxError(ticket, liveErr(res.error)); await liveRefresh();
    const now = findPool(p.id); if (now && !free(now) && !isMember(now) && !isDeparted(now) && dialogIs(ticket)) openPool(p.id, JUST_FULL);   // the last seat went meanwhile: what else goes that way
    return;
  }
  const sharing = res.error ? null : liveShareNumber(p.id, share);
  state.boardPool = p.id; state.boardTab = "chat";
  await liveRefresh(); await sharing;
  const q = findPool(p.id);
  if (q && me && !isMember(q)) q.members.push("me");   // you're in, only the board didn't load again (a weak connection)
  if (dialogIs(ticket)) closeDialog();
  if (q) offerReturn(q);
  go("board");
  const full = !!q && free(q) === 0;
  if (full && arisPopPool !== q.id) setTimeout(() => celebrateFull(q), 250);
  toast(q && askedMe(q) ? "You’re in, but the host has just changed the time: see the chat." : full ? "You’re in, and the pool is full!" : "You joined the pool. Say hi to your co-riders.");
  pushMaybeAsk(COULD_RING);
}
/* The switch in the box to join and on Start (shareSwitch, 250). */
function liveShareNumber(id, share){
  if (!share) return null;
  return LIVE.sb.from("pool_members").update({share_phone:true}).eq("pool_id", id).eq("user_id", LIVE.uid).then(() => {}, () => {});
}
async function liveLeave(p, hosting, ticket, btn, why){
  const done = working(btn, hosting ? "Cancelling…" : "Leaving…");
  if (why && !(await sayWhy(p, CANCEL_WORDS+why))){ done(); boxError(ticket, liveErr({status:0})); return; }
  const res = hosting ? await LIVE.sb.from("pools").update({cancelled:true}).eq("id", p.id)
                      : await LIVE.sb.from("pool_members").delete().eq("pool_id", p.id).eq("user_id", LIVE.uid);
  if (res.error){ done(); boxError(ticket, (why && whyTry.told ? "Your riders can already read why, but the pool isn’t cancelled yet. " : "")+liveErr(res.error)); return; }
  whyTry = {}; if (dialogIs(ticket)) closeDialog();
  if (state.boardPool === p.id) state.boardPool = null;
  const q = findPool(p.id);   // gone from this screen at once; the refresh brings the rest
  if (q && hosting) q.cancelled = true; else if (q) q.members = q.members.filter(m => m !== "me");
  noticesOver(p); redraw(); toast(hosting ? "Pool cancelled." : "You left the pool.");
  liveRefresh();
}
/* The host's reason goes into the chat first, because after cancelling nobody can write there any more. Once it's there (told) it isn't
   sent again, however often the cancelling has to be tried, also after the page was closed: the box comes up with it (leavePool, 140).
   False: it got no answer, so nothing is cancelled yet, and the next try looks whether it's there. When the server refuses it, the pool
   is cancelled without. */
let whyTry = {};
async function sayWhy(p, text){
  const inChat = () => { const q = findPool(p.id); return !!q && q.messages.some(m => m.from === "me" && m.text === text); };
  const again = whyTry.what === p.id+text, t = whyTry = again ? whyTry : {what:p.id+text, ref:newRef(), told:false};
  if (!t.told) t.told = inChat();
  if (!t.told && again){ await lookAgain(); if (LIVE.fails) return false; t.told = inChat(); }
  if (t.told) return true;
  const res = await LIVE.sb.from("messages").insert({ref:t.ref, pool_id:p.id, body:text});
  if (res.error && noAnswer(res.error)) return false;
  t.told = !res.error || res.error.code === "23505"; return true;
}
/* The messages waiting in CHAT.out (240-pool-chat), one at a time and in order. When one isn't taken, the others of that pool
   wait with it, so the group never reads them in the wrong order. */
async function liveSendAll(){
  if (CHAT.busy) return;
  CHAT.busy = true; let sent = 0, late = false, no = null;
  for (let o; (o = CHAT.out.find(x => x.state === "sending"));){
    let res;
    try { res = await LIVE.sb.from("messages").insert({ref:o.ref, pool_id:o.pool, body:o.text}); } catch(e){ res = {error:e}; }
    if (res.error && res.error.code === "23505") res = {};   // the group has it already: the browser sent it twice by itself
    if (CHAT.out.indexOf(o) < 0) continue;   // signed out meanwhile
    if (res.error){
      const lost = noAnswer(res.error);
      CHAT.out.forEach(x => { if (x.pool === o.pool && x.state === "sending") Object.assign(x, {state:"failed", lost:lost}); });
      if (!lost) no = {pool:o.pool, why:liveErr(res.error)};   // without an answer the line at the message says that it goes out by itself
    } else { o.state = "sent"; sent++; late = late || o.quiet && !(state.view === "board" && state.boardPool === o.pool); if (o.say && !o.quiet) toast(o.say); }
    keepUnsent(); showOut();
  }
  CHAT.busy = false;
  if (late) toast("You’re back online, and your message to the pool has gone out.");
  if (sent || no) await liveRefresh();
  // refused: perhaps the pool was cancelled just now. Then the message itself says so, once the page knows (chatItems, 240)
  const p = no && findPool(no.pool), out = !p || !isMember(p);
  if (no && (out || chatOpen(p))) toast("Message not sent. "+(out ? "You’re not in that pool any more." : no.why));
}
/* After a question that got no answer: is it there after all? The first refresh proves that the connection works again; what was
   still under way before it is certain to be in the second. */
async function lookAgain(){ await liveRefresh(); if (!LIVE.fails) await liveRefresh(); }
/* Trying again, at a tap or by itself (quiet): first a look at the chat, because a message can have arrived although its answer got
   lost; it's then taken off the list (stillOut) and doesn't go out twice. */
async function liveSendAgain(p, quiet){
  const mine = CHAT.out.filter(o => o.pool === p.id && o.state === "failed" && (!quiet || o.lost));
  mine.forEach(o => { o.state = "again"; }); showOut();
  await lookAgain();
  const q = findPool(p.id); if (q) stillOut(q);
  mine.forEach(o => { Object.assign(o, LIVE.fails ? {state:"failed", lost:true} : {state:"sending", quiet:!!quiet}); });
  keepUnsent(); showOut(); liveSendAll();
}
/* After every refresh that worked (v57): what got no answer goes out by itself. Only for an hour, because after that "Cab’s here"
   may not be true any more; then it's the student's tap that counts, as with a message the server refused. */
const goesLater = o => o.state === "failed" && !!o.lost && Date.now() - o.at < 3600000;
function sendLate(){
  if (!me) return;
  CHAT.out = CHAT.out.filter(o => { const p = findPool(o.pool); return o.state !== "failed" || !!p && isMember(p); }); keepUnsent();   // not my pool any more
  new Set(CHAT.out.filter(goesLater).map(o => o.pool)).forEach(id => { const p = findPool(id); if (p && isMember(p) && chatOpen(p)) liveSendAgain(p, true); });
}
