/* "Your data" (265) on the live site: what the database keeps about me, and deleting my account (update 22) */
async function liveMyData(){
  const r = await LIVE.sb.rpc("my_data"); if (r.error || !r.data) throw r.error || new Error("an empty answer");
  return r.data;
}
/* Asked twice is the same as once, so after a lost answer a second tap settles it. */
async function liveDelete(ticket, btn){
  const uid = LIVE.uid, done = working(btn, "Deleting…"), r = await LIVE.sb.rpc("delete_my_account");
  if (uid !== LIVE.uid) return;   // signed out meanwhile
  if (r.error){ done(); boxError(ticket, liveErr(r.error)); return; }
  await liveSignOut(ACCOUNT_GONE); forgetAccount(uid);
}
/* What signing out leaves in this browser for the next time (which messages were read, what the app has asked): it goes with the account. */
function forgetAccount(uid){
  keepLook("");
  try { Object.keys(localStorage).filter(k => /^ts-/.test(k) && k.indexOf(uid) > 0 || ["ts-docs", "ts-look", "ts-look-told"].indexOf(k) >= 0).forEach(k => localStorage.removeItem(k)); } catch(e){}
}
/* A sign-in without a profile is one that was never finished, or its account was deleted: on another phone, or by the site owner. Only
   the server knows, and without its answer it counts as never finished. */
async function accountGone(){
  let e; try { e = (await inTime(LIVE.sb.auth.getUser())).error; } catch(x){ return false; }
  return !!e && !noAnswer(e) && (/^(user|session)_not_found$/.test(e.code || "") || /does not exist|session missing/i.test(e.message || ""));
}
