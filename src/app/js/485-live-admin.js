/* admin page (update 15): is this account on the admin list, and the calls behind the admin page (350-admin).
   The database checks the admin list on every call, so the Admin card here is only a convenience. */
async function liveAdminCheck(){
  if (!LIVE.on || !LIVE.uid){ state.isAdmin = false; return; }
  const was = state.isAdmin, uid = LIVE.uid; let yes = false;
  state.isAdmin = null;   // not known yet: the Admin page shows placeholders
  try { const r = await LIVE.sb.rpc("is_admin"); yes = !r.error && r.data === true; } catch(e){}
  if (uid !== LIVE.uid) return;   // signed out meanwhile
  state.isAdmin = yes;
  if (state.view === "admin" || state.view === "profile" && !!was !== yes) renderView();
}
async function liveAdminCall(fn, args){
  const r = await LIVE.sb.rpc(fn, args || {});
  if (r.error) throw r.error;
  return r.data;
}
