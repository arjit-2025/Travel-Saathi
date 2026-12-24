/* ---------- Global actions ---------- */
document.addEventListener("click", e => {
  const a = e.target.closest("[data-act]"); if (!a) return;
  const act = a.dataset.act, p = a.dataset.id ? findPool(a.dataset.id) : null;
  // looked up again after a sign-in: the student's own board has the host, the exact places and the seats of this moment
  if (act==="join" && offline()){ toast("No connection. You can join once you’re back online."); return; }
  if (act==="join" && p) requireSignIn(() => { const now = findPool(p.id); if (now) joinPool(now); else openPool(p.id); }, {say:"Sign in with your UPES email to join the pool to "+p.to.name+".", then:"pool "+p.id});
  else if (act==="share" && p) sharePool(p);
  else if (act==="board" && p){ state.boardPool = p.id; state.boardTab = "chat"; go("board"); }
  else if (act==="split" && p){ state.boardPool = p.id; state.boardTab = "split"; go("board"); }
  else if (act==="contacts" && p) openContacts(p);
  else if (act==="safety" && p) openSafety(p);
  else if (act==="leave" && p) leavePool(p);
  else if (act==="move" && p) openMove(p);
  else if (act==="timeOk" && p) timeWorks(p, a);
  else if (act==="imHere" && p) imHere(p);
  else if (act==="imLate" && p) openLate(p);
  else if (act==="cabHere" && p) cabHere(p);
  else if (act==="notify") openNotify();
  else if ((act==="alertLike" || act==="findLike") && p){ const t = sameTrip(p); Object.assign(state.find, {from:t.from, to:t.to, date:p.cancelled ? t.date : "", cab:"any", women:false, code:""}); syncPickers(); if (act==="findLike") go("find"); else openNotify(); }
  else if (act==="startLike" && p){ closeDialog(); startFrom(Object.assign(sameTrip(p), {cab:p.cab, time:fmt24(p.time), ask:true}, p.cancelled ? {stops:p.stops, women:p.women} : {})); }
  else if (act==="hidePool" && p) hidePool(p);
  else if (act==="allPools"){ state.womenMode = false; renderTop(); renderView(); }
  else if (act==="seeCode"){ Object.assign(state.find, {from:null, to:null, date:"", cab:"any", women:false, code:$("#sTrip").value.trim()}); syncPickers(); go("find"); }
  else if (act==="return" && p) startReturn(p);
  else if (act==="signin") requireSignIn(null, a.dataset.say ? {say:a.dataset.say} : null);
  else if (act==="retry") retry();
  else if (act==="co2info") openCo2Info();
  else if (act==="startFromFind") startFrom(state.find);
});

