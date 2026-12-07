/* ---------- Age ---------- */
function ageFrom(iso){
  const d = iso.split("-").map(Number), now = new Date();
  let a = now.getFullYear() - d[0];
  if (now.getMonth()+1 < d[1] || (now.getMonth()+1 === d[1] && now.getDate() < d[2])) a--;
  return a;
}

/* ---------- Women-only check ---------- */
function canWomen(){ return !!me && me.gender === "woman"; }
function openWomenCheck(){
  if (!me) { requireSignIn(openWomenCheck); return; }
  if (canWomen()) return;
  toast("Women-only pools are for women students. Set your gender to Woman in Profile.", {label:"Profile", fn:()=>go("profile")});
}

