/* settings */
/* True when it was saved; undo() puts back what the page showed before. */
async function liveSavePrefs(fields, okText, undo){
  const res = await LIVE.sb.from("profile_private").update(fields).eq("id", LIVE.uid);
  if (res.error){ undo(); if (state.view === "profile") renderProfile(); toast("Not saved. " + liveErr(res.error)); return false; }
  toast(okText); return true;
}
async function liveReport(p, who, reason, details){
  const isId = /^[0-9a-f-]{36}$/i.test(who || "");
  const res = await LIVE.sb.from("reports").insert({pool_id:p.id, about_id:isId ? who : null, reason:String(reason).slice(0, 80), details:String(details || "").slice(0, 500)});
  if (res.error) toast("Report not sent. " + liveErr(res.error));
  return !res.error;
}

