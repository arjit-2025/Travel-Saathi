/* ---------- Contact: copy email ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-copy-email]"); if (!b) return;
  const addr = b.dataset.copyEmail;
  const flash = (text, ms) => { b.textContent = text; setTimeout(() => { b.textContent = "Copy email"; }, ms); };
  const selectIt = () => {
    const m = b.closest(".ct-main").querySelector(".ct-mail"), s = window.getSelection && window.getSelection();
    if (m && s){ const r = document.createRange(); r.selectNodeContents(m); s.removeAllRanges(); s.addRange(r); }
    flash("Selected. Now copy it", 2600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(addr).then(() => flash("Copied", 1800), selectIt);
  else selectIt();
});

