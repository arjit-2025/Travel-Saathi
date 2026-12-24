/* ---------- Drawing without flicker (v56) ----------
   The board is asked for again every 45 seconds, and nothing on the screen may blink, jump or lose the keyboard for that. So a
   page writes only what changed: paint() for one piece, paintList() for cards and messages, paintTabs() for a row of tabs. */

/* Writes html into el, unless it's what this wrote there last. True when it wrote. */
function paint(el, html){
  if (el.painted === html && el.paintedFirst === el.firstChild) return false;
  const back = keyboardIn(el);
  el.innerHTML = html; el.painted = html; el.paintedFirst = el.firstChild;
  back(el); return true;
}
/* Saathi Wrapped and "Pool full!" cover the page like a box does: until they close, the keyboard and a screen reader stay out of
   what lies behind; afterwards the keyboard is back where it was. */
let wasAt = null;
function cover(el, on){
  if (on) wasAt = document.activeElement;
  Array.from(document.body.children).forEach(x => { if (x !== el && x.id !== "toasts" && x.tagName !== "DIALOG" && x.tagName !== "SCRIPT") x.inert = on; });
  if (!on && wasAt){ if (wasAt.isConnected) wasAt.focus({preventScroll:true}); wasAt = null; }
}
/* When the keyboard is on something inside el: a function that puts it on the same button, link or box after a redraw. */
function keyboardIn(el){
  const at = document.activeElement; if (!at || at === el || !el.contains(at)) return () => {};
  const look = at.cloneNode(false).outerHTML, typed = at.matches("textarea,input:not([type=checkbox])") ? at.value : null;
  return into => {
    const same = $$(at.tagName, into).find(x => x.cloneNode(false).outerHTML === look); if (!same) return;
    if (typed != null) same.value = typed;
    same.focus({preventScroll:true});
  };
}
/* A list: items = [{key, html}], each html one element. What has the same key and the same html stays untouched; a changed one
   is replaced where it stands ("still": without its entrance). Returns the elements that weren't there before. */
function paintList(el, items){
  const had = new Map(), used = new Set(), fresh = []; let last = null;
  Array.from(el.childNodes).forEach(n => { if (n.paintKey != null) had.set(n.paintKey, n); else n.remove(); });
  items = items.map(x => { let key = x.key; while (used.has(key)) key += "'"; used.add(key); return {key:key, html:x.html}; });
  had.forEach((n, key) => { if (!used.has(key)) n.remove(); });
  items.forEach(x => {
    const old = had.get(x.key); let n = old;
    if (!old || old.paintHtml !== x.html){
      const t = document.createElement("template"); t.innerHTML = x.html; n = t.content.firstElementChild;
      n.paintKey = x.key; n.paintHtml = x.html;
      if (old){ const back = keyboardIn(old); n.classList.add("still"); old.replaceWith(n); back(n); } else fresh.push(n);
    }
    const place = last ? last.nextSibling : el.firstChild;
    if (n !== place) el.insertBefore(n, place);
    last = n;
  });
  el.painted = null;
  return fresh;
}
/* New cards come in one after another; beyond the first dozen, which is more than a screen shows, they're simply there. */
function oneByOne(fresh){ fresh.forEach((n, i) => { if (i < 12) n.style.animationDelay = Math.min(i, 7)*40 + "ms"; else n.classList.add("still"); }); }
/* The pools on Home and Search, or what to say in their place. */
function paintPools(el, list, instead){
  const wait = waitForBoard();
  if (wait || !list.length){ paint(el, wait || '<div class="grid-all">'+instead+'</div>'); return; }
  oneByOne(paintList(el, list.map(p => ({key:p.id, html:poolCard(p)}))));
}
/* A row of tabs. list: [[id, html]], attr: the data attribute with the id ("rtab"), panel: the id of what the tabs fill. Only the
   chosen tab is in the Tab order; the arrow keys go to the others (below). */
function paintTabs(el, attr, list, now, panel){
  paint(el, list.map(t => '<button class="chip" role="tab" type="button" id="'+attr+'-'+t[0]+'" data-'+attr+'="'+t[0]+'" aria-controls="'+panel+'"></button>').join(""));
  list.forEach((t, i) => { const b = el.children[i], on = t[0] === now; paint(b, t[1]); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
  document.getElementById(panel).setAttribute("aria-labelledby", attr+"-"+now);
}
/* Tabs and the cab types (radio buttons): the arrow keys, Home and End pick the next, previous, first and last one. */
document.addEventListener("keydown", e => {
  const b = e.target.closest('[role="tab"],[role="radio"]'); if (!b || e.ctrlKey || e.altKey || e.metaKey) return;
  const all = $$('[role="'+b.getAttribute("role")+'"]', b.parentNode).filter(x => x.offsetParent), i = all.indexOf(b);
  const to = {ArrowRight:i + 1, ArrowDown:i + 1, ArrowLeft:i - 1, ArrowUp:i - 1, Home:0, End:all.length - 1}[e.key];
  if (to == null || !all.length) return;
  e.preventDefault();
  const n = all[(to + all.length) % all.length]; n.focus(); n.click();
});
/* Numbers that count up the first time they show in el (data-count, data-kg). The html has the final numbers already, so later
   changes are simply there. */
function countUpIn(el){
  if (el.counted || reduce) return;
  el.counted = true;
  $$("[data-count],[data-kg]", el).forEach(b => {
    const kilos = "kg" in b.dataset, to = +(kilos ? b.dataset.kg : b.dataset.count), start = performance.now(), ms = kilos ? 900 : 700;
    const step = t => { const k = Math.min(1, Math.max(0, (t - start) / ms)), v = to*(1 - Math.pow(1 - k, 3)); b.textContent = kilos ? kg(v) : Math.round(v); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
