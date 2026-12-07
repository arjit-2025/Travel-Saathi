/* ---------- Global actions ---------- */
document.addEventListener("click", e => {
  const a = e.target.closest("[data-act]"); if (!a) return;
  const act = a.dataset.act, p = a.dataset.id ? findPool(a.dataset.id) : null;
  if (act==="join" && p) requireSignIn(() => joinPool(p));
  else if (act==="share" && p) sharePool(p);
  else if (act==="board" && p){ state.boardPool = p.id; state.boardTab = "chat"; go("board"); }
  else if (act==="split" && p){ state.boardPool = p.id; state.boardTab = "split"; go("board"); }
  else if (act==="contacts" && p) openContacts(p);
  else if (act==="safety" && p) openSafety(p);
  else if (act==="leave" && p) leavePool(p);
  else if (act==="notify") openNotify();
  else if (act==="womencheck") requireSignIn(openWomenCheck);
  else if (act==="seeCode"){ Object.assign(state.find, {from:null, to:null, date:"", code:$("#sTrip").value.trim()}); syncPickers(); go("find"); }
  else if (act==="return" && p) startReturn(p);
  else if (act==="signin") requireSignIn(null);
  else if (act==="co2info") openCo2Info();
  else if (act==="startFromFind"){ const F = state.find; if (F.from) startForm.from = Object.assign({}, F.from); if (F.to) startForm.to = Object.assign({}, F.to); syncPickers(); go("start"); setTimeout(() => startMap(true), 80); }
});

