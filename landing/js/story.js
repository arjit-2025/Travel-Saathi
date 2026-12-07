/* How it works: scroll story (v30).
   Laptop: progress through the pinned section drives the cab along the road. Each step gets an equal share of the scroll.
   Phone: the cab follows the scroll down the road beside the steps; ARIS pops up when the end scene comes into view.
   Reduced motion or no JavaScript: the finished picture stays as it is. */
(function(){
  "use strict";
  var sec = document.getElementById("how");
  if (!sec || !sec.classList.contains("story") || !window.SVGPathElement || !window.requestAnimationFrame) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches){ sec.classList.add("is-static"); return; }
  var road = sec.querySelector(".sr-base"), trail = sec.querySelector(".sr-trail"), cab = sec.querySelector(".sr-cab");
  var pins = sec.querySelectorAll(".sr-pin"), steps = sec.querySelectorAll(".story-step"), bars = sec.querySelectorAll(".story-bars span");
  var count = sec.querySelector(".story-count"), track = sec.querySelector(".story-track"), strip = sec.querySelector(".story-strip");
  var sBase = sec.querySelector(".ss-base"), sDash = sec.querySelector(".ss-dash"), sTrail = sec.querySelector(".ss-trail");
  var cabM = sec.querySelector(".story-cab-m"), scene = sec.querySelector(".story-scene");
  var phone = window.matchMedia("(max-width: 860px)");
  /* Where the three pins sit along the road (share of its length), and how the scroll maps onto the road:
     the cab leaves campus, pauses at each pin while that step is read, then arrives. */
  var STOPS = [0.20, 0.61, 0.91];
  var KEYS = [[0, 0], [0.08, 0.20], [0.18, 0.20], [0.36, 0.61], [0.46, 0.61], [0.64, 0.91], [0.74, 0.91], [0.90, 1], [1, 1]];
  var L = road.getTotalLength(), LS = 1, H = 1, centers = [];
  var last = {active: 0, done: null, cheer: null};
  function clamp(x){ return x < 0 ? 0 : x > 1 ? 1 : x; }
  function roadAt(g){
    for (var i = 1; i < KEYS.length; i++){
      if (g <= KEYS[i][0]){
        var a = KEYS[i - 1], b = KEYS[i], t = (g - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t);
      }
    }
    return 1;
  }
  function setSteps(active, done, cheer){
    if (active === last.active && done === last.done && cheer === last.cheer) return;
    last = {active: active, done: done, cheer: cheer};
    for (var i = 0; i < steps.length; i++){
      var k = i + 1, isDone = done || k < active;
      steps[i].classList.toggle("is-done", isDone);
      steps[i].classList.toggle("is-active", !done && k === active);
      steps[i].querySelector(".story-num").textContent = isDone ? "✓" : String(k);
    }
    for (var b = 0; b < bars.length; b++) bars[b].classList.toggle("on", done || b < active);
    if (count) count.textContent = done ? " · all done" : " · step " + active + " of 3";
    sec.classList.toggle("is-arrived", done);
    sec.classList.toggle("is-cheer", cheer);
  }
  function setRoad(f){
    var p = road.getPointAtLength(f * L);
    cab.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + p.y.toFixed(1) + ")");
    trail.style.strokeDasharray = (f * 100).toFixed(2) + " 100";
    for (var i = 0; i < pins.length; i++) pins[i].classList.toggle("lit", f >= STOPS[i] - 0.002);
  }
  /* The phone road is drawn to the height of the steps, so it never stretches. */
  function layoutStrip(){
    H = Math.max(120, track.clientHeight);
    var y = function(t){ return (10 + (H - 20) * t).toFixed(1); };
    var d = "M28 " + y(0) + " C46 " + y(0.12) + " 10 " + y(0.26) + " 28 " + y(0.4) + " S46 " + y(0.66) + " 28 " + y(0.8) + " S10 " + y(0.96) + " 28 " + y(1);
    strip.setAttribute("viewBox", "0 0 56 " + H); strip.setAttribute("width", "56"); strip.setAttribute("height", String(H));
    sBase.setAttribute("d", d); sDash.setAttribute("d", d); sTrail.setAttribute("d", d);
    LS = sBase.getTotalLength() || 1;
    centers = [];
    for (var i = 0; i < steps.length; i++) centers.push(steps[i].offsetTop + 33);
  }
  function lengthAtY(y){
    var lo = 0, hi = LS;
    for (var k = 0; k < 18; k++){ var mid = (lo + hi) / 2; if (sBase.getPointAtLength(mid).y < y) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function updatePhone(){
    var r = track.getBoundingClientRect(), yT = window.innerHeight * 0.55 - r.top;
    var l = lengthAtY(Math.max(10, Math.min(H - 10, yT)));
    var p = sBase.getPointAtLength(l), a = sBase.getPointAtLength(Math.min(LS, l + 2)), b = sBase.getPointAtLength(Math.max(0, l - 2));
    var ang = Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI + 90;
    cabM.style.transform = "translate(" + p.x.toFixed(1) + "px," + p.y.toFixed(1) + "px) rotate(" + ang.toFixed(1) + "deg)";
    sTrail.style.strokeDasharray = l.toFixed(1) + " " + (LS + 10).toFixed(1);
    var active = 1;
    for (var i = 1; i < centers.length; i++) if (yT >= centers[i] - 6) active = i + 1;
    setSteps(active, yT >= H - 12, scene.getBoundingClientRect().top < window.innerHeight * 0.6);
  }
  function updateLaptop(){
    var s = sec.getBoundingClientRect(), total = sec.offsetHeight - window.innerHeight;
    var g = clamp(((total > 0 ? -s.top / total : 1) - 0.02) / 0.86), f = roadAt(g);
    setRoad(f);
    var active = 1 + (f >= STOPS[1] - 0.002 ? 1 : 0) + (f >= STOPS[2] - 0.002 ? 1 : 0), done = f >= 0.998;
    setSteps(active, done, done);
  }
  var ticking = false;
  function update(){ ticking = false; if (phone.matches) updatePhone(); else updateLaptop(); }
  function onScroll(){ if (!ticking){ ticking = true; window.requestAnimationFrame(update); } }
  function onResize(){ if (phone.matches) layoutStrip(); onScroll(); }
  sec.classList.add("is-live");
  layoutStrip();
  window.addEventListener("scroll", onScroll, {passive: true});
  window.addEventListener("resize", onResize);
  if (phone.addEventListener) phone.addEventListener("change", onResize); else if (phone.addListener) phone.addListener(onResize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);
  window.addEventListener("load", onResize);
  update();
})();
