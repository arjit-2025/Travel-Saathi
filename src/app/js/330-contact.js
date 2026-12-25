/* ---------- Copying: our email address, and the link on the install page ---------- */
/* The button says for a moment that it's done. Where a browser doesn't allow it, the words on the page (shown) get selected, to be copied by hand. */
function copyWords(b, words, shown){
  const name = b.dataset.name = b.dataset.name || b.textContent, flash = (text, ms) => { b.textContent = text; setTimeout(() => { b.textContent = name; }, ms); };
  const selectIt = () => {
    const s = window.getSelection && window.getSelection();
    if (shown && s){ const r = document.createRange(); r.selectNodeContents(shown); s.removeAllRanges(); s.addRange(r); }
    flash("Selected. Now copy it", 2600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(words).then(() => flash("Copied", 1800), selectIt);
  else selectIt();
}
document.addEventListener("click", e => { const b = e.target.closest("[data-copy-email]"); if (b) copyWords(b, b.dataset.copyEmail, $(".ct-mail", b.closest(".ct-main"))); });

