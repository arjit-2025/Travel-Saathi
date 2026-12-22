/* ---------- Toasts, confetti ---------- */
function toast(msg, action){
  const box = $("#toasts");
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role","status");
  const span = document.createElement("span"); span.textContent = msg; t.appendChild(span);
  if (action){ const b = document.createElement("button"); b.type="button"; b.textContent = action.label; b.addEventListener("click", function(){ action.fn(); t.remove(); }); t.appendChild(b); }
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
function countUp(el, to){
  if (reduce){ el.textContent = to; return; }
  const start = performance.now(), dur = 700;
  function f(t){ const k = Math.min(1,(t-start)/dur); el.textContent = Math.round(to*(1-Math.pow(1-k,3))); if (k<1) requestAnimationFrame(f); }
  requestAnimationFrame(f);
}

function countUpKg(el, to){
  if (!el) return;
  if (reduce){ el.textContent = kg(to); return; }
  const start = performance.now(), dur = 900;
  function f(t){ const k = Math.min(1,(t-start)/dur); el.textContent = kg(to*(1-Math.pow(1-k,3))); if (k<1) requestAnimationFrame(f); }
  requestAnimationFrame(f);
}

