/* ---------- Women-only check ---------- */
function canWomen(){ return !!me && me.gender === "woman"; }
function openWomenCheck(){
  if (!me) { requireSignIn(openWomenCheck); return; }
  if (canWomen()) return;
  toast("Women-only pools are for women students. Set your gender to Woman in Profile.", {label:"Profile", fn:()=>go("profile")});
}

