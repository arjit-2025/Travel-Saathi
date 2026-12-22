/* Readable words: lists every piece of text that is too faint for what is behind it (contrast under 3 to 1), the way
   dark mode once hid the home page's place names (sand words on a cream card). tools/test.py runs it on every app
   screen (scenario readableText) and on the home page (check homeReadable), in light and dark mode.
   window.__readable(root) returns a list like ['h3 "ISBT Dehradun" 1.1 on rgb(255, 251, 245)'], empty when all is well. */
window.__readable = function (root) {
  // rgb(), rgba() and color(srgb r g b / a), which browsers report for color-mix()
  const parse = c => {
    c = String(c);
    let m = /^color\(srgb\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)(?:\s*\/\s*([\d.e+-]+))?\)/.exec(c);
    if (m) return {r: 255 * m[1], g: 255 * m[2], b: 255 * m[3], a: m[4] === undefined ? 1 : +m[4]};
    m = c.match(/[\d.]+/g);
    return m && m.length >= 3 ? {r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1} : null;
  };
  const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = c => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  const ratio = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  // The colours right behind an element: one for a plain background, every stop of a shaded one (the blush look's big
  // panels), so words must be clear on all of them. null when a picture or something see-through is there: skipped.
  const behind = el => {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const s = getComputedStyle(e), img = s.backgroundImage;
      if (img && img !== "none") {
        const stops = /url\(/.test(img) ? [] : (img.match(/(?:rgba?|color)\([^)]*\)/g) || []).map(parse);
        return stops.length && stops.every(c => c && c.a >= 0.85) ? stops : null;
      }
      const c = parse(s.backgroundColor);
      if (c && c.a >= 0.85) return [c];
    }
    return [parse(getComputedStyle(document.body).backgroundColor)];
  };
  // Skipped: hidden text, screen-reader-only text, drawings, and words that sit on a shape drawn with ::before
  // (the orange marker .hl, and the blue top of the home page's phone picture), which this check cannot see.
  const SKIP = "svg, script, style, noscript, option, .sr, [hidden], .hl, .ph-status, .ph-top, .ph-h";
  const out = [], seen = new Set();
  const walk = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement, words = walk.currentNode.textContent.trim();
    if (!words || !el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest(SKIP) || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden") continue;
    const fg = parse(getComputedStyle(el).color), bgs = behind(el);
    if (!fg || !bgs || !bgs[0]) continue;
    const bg = bgs.reduce((worst, c) => ratio(fg, c) < ratio(fg, worst) ? c : worst), r = ratio(fg, bg);
    if (r < 3) {
      const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).join(".") : "";
      out.push(el.tagName.toLowerCase() + cls + ' "' + words.slice(0, 28) + '" ' + r.toFixed(1) + " on rgb(" + [bg.r, bg.g, bg.b].map(Math.round).join(", ") + ")");
    }
  }
  return out;
};
