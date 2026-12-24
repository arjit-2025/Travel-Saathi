/* ---------- Toasts, confetti ---------- */
/* Two places. What the student's own tap did stands at the bottom, near the thumb. News about what others did (v57) comes in under
   the top bar: it can come at any moment, and at the bottom it lay on the very button that was about to be tapped.
   Where the first ones show: at the bottom of the page. Behind an open pop-up box nobody could read them, so then inside that box. In a
   pool chat they stand above the message box and its quick replies, which can be used at once. */
function placeToasts(){
  const box = $("#toasts"), home = $("#dlg").open ? $("#dlg") : $("#dlgSignin").open ? $("#dlgSignin") : document.body;
  if (box.parentNode !== home) home.appendChild(box);
  const chat = home === document.body && state.view === "board" && $("#composer") ? $("#chatFoot") : null, top = chat ? chat.getBoundingClientRect().top : 0;
  box.style.bottom = (top > 160 ? Math.max(0, window.innerHeight - top + 18 - parseFloat(getComputedStyle(box).paddingBottom)) : 0) + "px";
  return box;
}
function placeNews(){
  const box = $("#news"); box.style.top = Math.max(0, ...[".topbar", "#notes"].map(s => $(s).getBoundingClientRect().bottom)) + "px";
  return box;
}
/* action: a button, {label, fn}; here: the words belong to this page and go when it's left (show, 070); news: see above. The same
   words never stand there twice. */
function toast(msg, action){
  const box = action && action.news ? placeNews() : placeToasts();
  Array.from(box.children).forEach(x => { if (x.firstChild.textContent === msg) x.remove(); });
  const t = document.createElement("div"); t.className = "toast"+(action && action.here ? " here" : ""); t.setAttribute("role","status");
  const span = document.createElement("span"); span.textContent = msg; t.appendChild(span);
  if (action && action.label){ const b = document.createElement("button"); b.type="button"; b.textContent = action.label; b.addEventListener("click", function(){ action.fn(); t.remove(); }); t.appendChild(b); }
  box.appendChild(t);
  while (box.children.length > 2) box.removeChild(box.firstChild);
  setTimeout(() => t.remove(), action ? 6500 : 3800);
}
function burst(x, y){
  if (reduce || !document.body.animate) return;
  const cols = (blushOn() ? ["#FF7A93","#A3195B"] : ["#FF8133","#1F4BFF"]).concat("#12A150","#F4B13B","#F472B6");  // the look's two main colours first
  for (let i=0;i<26;i++){
    const c = document.createElement("span"); c.className = "confetti";
    c.style.left = x+"px"; c.style.top = y+"px"; c.style.background = cols[i%cols.length];
    document.body.appendChild(c);
    const ang = Math.random()*Math.PI*2, dist = 70 + Math.random()*120;
    const dx = Math.cos(ang)*dist, dy = Math.sin(ang)*dist - 60;
    c.animate([{transform:"translate(0,0) rotate(0deg)", opacity:1},{transform:"translate("+dx+"px,"+(dy+140)+"px) rotate("+(Math.random()*720-360)+"deg)", opacity:0}],{duration:1100+Math.random()*500, easing:"cubic-bezier(.2,.7,.4,1)"}).onfinish = () => c.remove();
  }
}
function burstCenter(){ burst(window.innerWidth/2, window.innerHeight/2.6); }

