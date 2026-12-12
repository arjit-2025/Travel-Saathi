/* ---------- Theme: follows the phone, light, or dark ---------- */
/* Two ways to choose, always in step (v42): the top-bar button cycles Phone → Light → Dark, and Profile > Appearance
   picks one directly. Remembered on this device only. */
const THEME_ICONS = {
  light:'<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  auto:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'
};
const THEME_NEXT = {auto:"light", light:"dark", dark:"auto"};
const THEME_NAME = {auto:"follows your phone", light:"light", dark:"dark"};
function themeMode(){ const t = document.documentElement.getAttribute("data-theme"); return (t === "light" || t === "dark") ? t : "auto"; }
function paintThemeBtn(){
  const mode = themeMode(), b = $("#themeBtn"); if (!b) return;
  b.innerHTML = '<svg class="ic" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+THEME_ICONS[mode]+'</svg>';
  b.setAttribute("aria-label", "Theme: "+THEME_NAME[mode]+". Tap to change.");
  b.title = "Theme: "+THEME_NAME[mode];
}
function setTheme(mode){
  if (mode === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", mode);
  try { if (mode === "auto") localStorage.removeItem("ts-theme"); else localStorage.setItem("ts-theme", mode); } catch(err){}
  $$("[data-theme-set]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.themeSet === mode)));
  paintThemeBtn();
}
function themeToast(mode){ toast(mode === "auto" ? "Theme follows your phone." : mode === "dark" ? "Dark mode on." : "Light mode on."); }
try { const saved = localStorage.getItem("ts-theme"); if (saved==="dark" || saved==="light") document.documentElement.setAttribute("data-theme", saved); } catch(err){}
$("#themeBtn").addEventListener("click", () => { const next = THEME_NEXT[themeMode()]; setTheme(next); themeToast(next); });
document.addEventListener("click", e => {
  const b = e.target.closest("[data-theme-set]"); if (!b) return;
  setTheme(b.dataset.themeSet); themeToast(b.dataset.themeSet);
});
paintThemeBtn();
