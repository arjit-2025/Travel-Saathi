/* ---------- Women-only check ---------- */
const SAY_WOMEN = {say:"Women-only pools show to signed-in women students. Sign in with your UPES email."};
function canWomen(){ return !!me && me.gender === "woman"; }
function openWomenCheck(){
  if (!me) { requireSignIn(openWomenCheck, SAY_WOMEN); return; }
  if (canWomen()) return;
  toast("Women-only pools are for women students. Set your gender to Woman in Profile.", {label:"Profile", fn:()=>go("profile")});
}

