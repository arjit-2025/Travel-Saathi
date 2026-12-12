(function(){
  "use strict";
  function $(id){ return document.getElementById(id); }

  /* Hero search. The Search button is a real link, so it also works in previews: it opens the app's Find page
     with the route and day already picked (#find-FROM-TO, plus -today or -tomorrow). */
  var from = $("hsFrom"), to = $("hsTo"), when = $("hsWhen"), go = $("hsGo");
  if (from && to && when && go){
    var base = go.getAttribute("href").split("#")[0];
    var paint = function(){
      if (from.value === to.value && to.value !== "any") to.value = "any";
      go.setAttribute("href", base + "#find-" + from.value + "-" + to.value + (when.value ? "-" + when.value : ""));
    };
    from.addEventListener("change", paint); to.addEventListener("change", paint); when.addEventListener("change", paint);
    /* A browser that reloads this page on Back puts the student's last picks back into the boxes after this script
       has run, so paint again when the page shows and on every tap: the link always matches the boxes. */
    window.addEventListener("pageshow", paint); go.addEventListener("click", paint);
    paint();
  }

  /* Theme: follows the device, or light, or dark. Remembered on this device only. */
  var ICONS = {
    light:'<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    dark:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    auto:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'
  };
  var NEXT = {auto:"light", light:"dark", dark:"auto"}, NAME = {auto:"follows your device", light:"light", dark:"dark"};
  var root = document.documentElement, tb = $("themeBtn");
  function themeMode(){ var t = root.getAttribute("data-theme"); return (t === "light" || t === "dark") ? t : "auto"; }
  function paintTheme(){
    var m = themeMode();
    tb.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[m]+'</svg>';
    tb.setAttribute("aria-label", "Theme: "+NAME[m]+". Tap to change."); tb.title = "Theme: "+NAME[m];
  }
  try { var saved = localStorage.getItem("ts-theme"); if (saved === "dark" || saved === "light") root.setAttribute("data-theme", saved); } catch(e){}
  tb.addEventListener("click", function(){
    var n = NEXT[themeMode()];
    if (n === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", n);
    try { if (n === "auto") localStorage.removeItem("ts-theme"); else localStorage.setItem("ts-theme", n); } catch(e){}
    paintTheme();
  });
  paintTheme();

  /* Copy email: uses the clipboard when allowed, otherwise selects the address so it can be copied by hand. */
  document.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("[data-copy-email]") : null; if (!b) return;
    var addr = b.getAttribute("data-copy-email");
    function flash(text, ms){ b.textContent = text; setTimeout(function(){ b.textContent = "Copy email"; }, ms); }
    function selectIt(){
      var card = b.closest(".contact-card"), m = card && card.querySelector(".cc-mail"), s = window.getSelection && window.getSelection();
      if (m && s){ var r = document.createRange(); r.selectNodeContents(m); s.removeAllRanges(); s.addRange(r); }
      flash("Selected. Now copy it", 2600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(addr).then(function(){ flash("Copied", 1800); }, selectIt);
    else selectIt();
  });

  /* The greeting inside the phone picture, and this year in the footer. */
  var h = new Date().getHours(), g = $("phGreet"), y = $("year");
  if (g) g.textContent = h < 5 ? "Up late?" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  if (y) y.textContent = String(new Date().getFullYear());
})();
