/* admin page (update 15): is this account on the admin list, and the calls behind the admin page (350-admin).
   The database checks the admin list on every call, so the Admin card here is only a convenience. */
async function liveAdminCheck(){
  const was = !!state.isAdmin;
  state.isAdmin = false;
  if (LIVE.on && LIVE.uid && featureKnown("admin")){
    try { const r = await LIVE.sb.rpc("is_admin"); state.isAdmin = !r.error && r.data === true; } catch(e){}
  }
  if (was !== state.isAdmin && (state.view === "profile" || state.view === "admin")) renderView();
}
async function liveAdminCall(fn, args){
  const r = await LIVE.sb.rpc(fn, args || {});
  if (r.error) throw r.error;
  return r.data;
}
