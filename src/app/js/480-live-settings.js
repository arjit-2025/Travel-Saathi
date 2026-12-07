/* settings */
async function liveSavePrefs(fields, okText, undo){
  if (!featureOn("prefs")){ undo(); renderProfile(); toast("This setting isn’t switched on yet."); return; }
  const res = await LIVE.sb.from("profile_private").update(fields).eq("id", LIVE.uid);
  if (res.error){ undo(); renderProfile(); toast(liveErr(res.error)); return; }
  toast(okText);
}
async function liveReport(p, who, reason, details){
  const isId = /^[0-9a-f-]{36}$/i.test(who || "");
  const res = await LIVE.sb.from("reports").insert({pool_id:p.id, about_id:isId ? who : null, reason:String(reason).slice(0, 80), details:String(details || "").slice(0, 500)});
  toast(res.error ? liveErr(res.error) : "Report sent. The Travel Saathi team reviews every report.");
}

