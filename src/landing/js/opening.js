/* Runs in the page's head, before anything is drawn (v40): the colours picked earlier on this device, and the font. A
   stylesheet added by a script doesn't hold up the page; with a <link>, a stuck font server kept it blank for 20 seconds. */
(function(){
  // www.travelsaathi.site shows the same site with a memory of its own: whoever isn't signed in there moves on to the main address
  try { if (/^www\./.test(location.hostname) && !Object.keys(localStorage).some(function(k){ return /^sb-.+-auth-token$/.test(k); })) location.replace(location.href.replace("//www.", "//")); } catch(e){}
  try { var t = localStorage.getItem("ts-theme"); if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t); } catch(e){}
  var l = document.createElement("link"); l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,300..800&display=swap";
  document.head.appendChild(l);
})();
