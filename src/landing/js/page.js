(function(){
  "use strict";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EF = {AUTO:0.11, SEDAN:0.13, SUV:0.18}, SEATS = {AUTO:3, SEDAN:4, SUV:6};
  var trips = [
    {from:"BDH", fromN:"Bidholi campus", to:"ISBT", toN:"ISBT Dehradun", time:"18:30", day:"TODAY", cab:"SEDAN", km:23, filled:3},
    {from:"DED", fromN:"Jolly Grant Airport", to:"BDH", toN:"Bidholi campus", time:"01:40", day:"TONIGHT", cab:"SUV", km:48, filled:4},
    {from:"KDL", fromN:"Kandoli campus", to:"DDN", toN:"Railway station", time:"06:10", day:"TOMORROW", cab:"AUTO", km:17, filled:2},
    {from:"DDN", fromN:"Railway station", to:"KDL", toN:"Kandoli campus", time:"21:15", day:"FRIDAY", cab:"SEDAN", km:17, filled:4}
  ];
  var cols = ["#F4B13B","#E0745E","#A9B8FF","#8FD8FF","#E9C99A","#F2A58F"];
  var i = 0, pass = document.getElementById("pass");
  function set(id, html){ document.getElementById(id).innerHTML = html; }
  function render(t){
    set("pFrom", t.from+'<small>'+t.fromN+'</small>');
    set("pTo", t.to+'<small>'+t.toN+'</small>');
    set("pTime", t.time); set("pDay", t.day); set("pCab", t.cab); set("pKm", t.km+" KM");
    var n = SEATS[t.cab], s = "";
    for (var k=0;k<n;k++) s += k<t.filled ? '<span class="seat on" style="background:'+cols[k%cols.length]+';animation-delay:'+(k*90)+'ms">'+"ARMSTP".charAt(k)+'</span>' : '<span class="seat" aria-hidden="true"></span>';
    set("pSeats", s);
    document.getElementById("pSeats").setAttribute("aria-label", t.filled+" of "+n+" seats taken");
    var co2 = (n-1)*t.km*EF[t.cab];
    set("pCo2", "Saves ~"+Math.round(co2)+" kg CO₂ when full");
  }
  render(trips[0]);
  if (!reduce) setInterval(function(){
    if (document.hidden) return;
    i = (i+1) % trips.length;
    pass.classList.remove("swap"); void pass.offsetWidth; pass.classList.add("swap");
    setTimeout(function(){ render(trips[i]); }, 200);
  }, 3600);

  var routes = [["Bidholi","ISBT",23],["Bidholi","Railway station",18],["Bidholi","Jolly Grant Airport",48],["Kandoli","ISBT",20],["Kandoli","Railway station",17],["Kandoli","Jolly Grant Airport",45]];
  var items = routes.map(function(r){ return '<span>'+r[0]+' ⇄ '+r[1]+' <small>'+r[2]+' km</small></span>'; }).join("");
  document.getElementById("tape").innerHTML = items + items;

  var ICONS = {
    light:'<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    dark:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    auto:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'
  };
  var NEXT = {auto:"light", light:"dark", dark:"auto"}, NAME = {auto:"follows your device", light:"light", dark:"dark"};
  var root = document.documentElement, tb = document.getElementById("themeBtn");
  function themeMode(){ var t = root.getAttribute("data-theme"); return (t === "light" || t === "dark") ? t : "auto"; }
  function paintTheme(){ var m = themeMode(); tb.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[m]+'</svg>'; tb.setAttribute("aria-label", "Theme: "+NAME[m]+". Tap to change."); tb.title = "Theme: "+NAME[m]; }
  try { var saved = localStorage.getItem("ts-theme"); if (saved==="dark"||saved==="light") root.setAttribute("data-theme", saved); } catch(e){}
  tb.addEventListener("click", function(){
    var n = NEXT[themeMode()];
    if (n === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", n);
    try { if (n === "auto") localStorage.removeItem("ts-theme"); else localStorage.setItem("ts-theme", n); } catch(e){}
    paintTheme();
  });
  paintTheme();
  document.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("[data-copy-email]") : null; if (!b) return;
    var addr = b.getAttribute("data-copy-email");
    function flash(text, ms){ b.textContent = text; setTimeout(function(){ b.textContent = "Copy email"; }, ms); }
    function selectIt(){
      var m = b.closest(".ct-main").querySelector(".ct-mail"), s = window.getSelection && window.getSelection();
      if (m && s){ var r = document.createRange(); r.selectNodeContents(m); s.removeAllRanges(); s.addRange(r); }
      flash("Selected. Now copy it", 2600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(addr).then(function(){ flash("Copied", 1800); }, selectIt);
    else selectIt();
  });
  var h = new Date().getHours();
  document.getElementById("hello").textContent = h<5 ? "Up late? Night pools run 12–6 am." : h<12 ? "Good morning. Weekend exits, late flights, early trains." : h<17 ? "Good afternoon. Weekend exits, late flights, early trains." : "Good evening. Weekend exits, late flights, early trains.";
})();
