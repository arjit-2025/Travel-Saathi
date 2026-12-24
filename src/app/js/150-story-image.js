/* ---------- Story images: 1080 x 1920, with a big QR code that opens the pool (new look v36) ---------- */
let qrLoading = null;
function loadQr(){
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!qrLoading) qrLoading = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
    s.integrity = "sha384-mZT2gIty7ZDdOGkxfP6joZcYdMW1Jvj9dRlfpTmaJAKKXTqzygtB22k7FLe+KZC1";
    s.crossOrigin = "anonymous"; s.referrerPolicy = "no-referrer";
    s.onload = () => window.qrcode ? res(window.qrcode) : rej(new Error("qr"));
    s.onerror = () => { qrLoading = null; rej(new Error("qr")); };
    document.head.appendChild(s);
  });
  return qrLoading;
}
/* What the pictures need from another site, but not for long: without the QR library they carry the address in words. */
function soon(job){ return Promise.race([job, waitFor(6000)]).catch(() => null); }
function loadImg(src){ return new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); }
function rrect(x, X, Y, w, h, r){ x.beginPath(); x.moveTo(X+r, Y); x.arcTo(X+w, Y, X+w, Y+h, r); x.arcTo(X+w, Y+h, X, Y+h, r); x.arcTo(X, Y+h, X, Y, r); x.arcTo(X, Y, X+w, Y, r); x.closePath(); }
/* Shrinks the text to fit, then cuts it with … if it still doesn't. Leaves x.font set. */
function fitText(x, t, maxW, size, min, font){
  for (let s = size; s >= min; s -= 2){ x.font = font.replace("#", s); if (x.measureText(t).width <= maxW) return t; }
  while (t.length > 1 && x.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}
/* The look of both story pictures (v46): the cobalt backdrop of the app's big panels with a faint map grid, cream cards outlined
   in navy with hard shadows, the orange logo and marker. */
const STORY = {brand:"#1F4BFF", orange:"#FF8133", cream:"#FFFBF5", ink:"#0A1033", ink2:"#2E3760", ink3:"#4A5378", line:"#E5DACB", gap:"#C9B9A4", green:"#0B7A3B", rose:"#9D174D", roseTint:"#FCE7F3"};
const STORY_FONT = '"Bricolage Grotesque",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
function storyFonts(){ return Promise.all(["800 120px", "700 60px", "500 32px"].map(f => document.fonts.load(f + ' "Bricolage Grotesque"'))).catch(() => null); }
function tracking(x, px){ if ("letterSpacing" in x) x.letterSpacing = px + "px"; }
function storyBackdrop(x, W, H){
  x.fillStyle = STORY.brand; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W, 0, 0, W, 0, 1100);
  glow.addColorStop(0, "rgba(255,255,255,.20)"); glow.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(255,255,255,.07)";
  for (let g = 72; g < W; g += 72) x.fillRect(g, 0, 2, H);
  for (let g = 72; g < H; g += 72) x.fillRect(0, g, W, 2);
}
/* The logo and name at the top, with an optional label on the right. */
function storyBrand(x, W, label){
  x.fillStyle = STORY.ink; rrect(x, 76, 134, 76, 76, 20); x.fill();
  x.fillStyle = STORY.orange; rrect(x, 70, 128, 76, 76, 20); x.fill(); x.lineWidth = 4; x.strokeStyle = STORY.ink; x.stroke();
  x.strokeStyle = STORY.ink; x.lineWidth = 7; x.lineCap = "round"; x.lineJoin = "round";
  x.beginPath(); x.moveTo(89, 166); x.lineTo(122, 166); x.moveTo(110, 152); x.lineTo(124, 166); x.lineTo(110, 180); x.stroke();
  x.fillStyle = "#FFFFFF"; x.font = "600 44px " + STORY_FONT; tracking(x, -1); x.fillText("Travel Saathi", 168, 182); tracking(x, 0);
  if (label){
    x.font = "600 32px " + STORY_FONT; const pw = x.measureText(label.text).width + 56;
    x.fillStyle = label.bg; rrect(x, W - 70 - pw, 134, pw, 64, 32); x.fill();
    x.fillStyle = label.fg; x.fillText(label.text, W - 70 - pw + 28, 177);
  }
}
function storyHeadline(x, a, b){
  x.font = "800 124px " + STORY_FONT; tracking(x, -5);
  x.fillStyle = "#FFFFFF"; x.fillText(a, 64, 392);
  const w = x.measureText(b).width;
  x.save(); x.translate(58, 516); x.rotate(-0.035); x.fillStyle = STORY.orange; rrect(x, -8, -104, w + 28, 128, 18); x.fill(); x.restore();
  x.fillStyle = STORY.ink; x.fillText(b, 64, 516); tracking(x, 0);
}
/* A cream card with a navy outline and a hard navy shadow, like the app's cards. */
function storyCard(x, X, Y, w, h, r){
  x.save(); x.fillStyle = STORY.ink; rrect(x, X + 16, Y + 16, w, h, r); x.fill();
  x.fillStyle = STORY.cream; rrect(x, X, Y, w, h, r); x.fill(); x.lineWidth = 6; x.strokeStyle = STORY.ink; x.stroke(); x.restore();
}
/* The QR code on a white card, with a label and an arrow above it. Without the QR library it writes the address instead. */
function storyQr(x, qr, link, X, Y, size, label){
  x.fillStyle = "#FFFFFF"; x.font = "600 46px " + STORY_FONT; tracking(x, -1); x.fillText(label, X, Y - 34);
  const ax = X + x.measureText(label).width + 36, ay = Y - 52; tracking(x, 0);
  x.strokeStyle = "#FFFFFF"; x.lineWidth = 6; x.lineCap = "round"; x.lineJoin = "round";
  x.beginPath(); x.moveTo(ax, ay - 17); x.lineTo(ax, ay + 17); x.moveTo(ax - 14, ay + 3); x.lineTo(ax, ay + 17); x.lineTo(ax + 14, ay + 3); x.stroke();
  storyCard(x, X, Y, size, size, 40);
  if (qr){
    try {
      const q = qr(0, "M"); q.addData(link); q.make();
      const n = q.getModuleCount(), cell = Math.floor((size - 80) / n), s = cell * n, ox = X + Math.round((size - s) / 2), oy = Y + Math.round((size - s) / 2);
      x.fillStyle = STORY.ink;
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(ox + k * cell, oy + r * cell, cell, cell);
      return;
    } catch(err){}
  }
  x.fillStyle = STORY.ink; x.font = "600 40px " + STORY_FONT; x.fillText("Open:", X + 40, Y + 110);
  x.font = "500 30px " + STORY_FONT;
  (link.replace(/^https?:\/\//, "").match(/.{1,22}/g) || []).forEach((w, i) => x.fillText(w, X + 40, Y + 170 + i * 44));
}
/* ARIS at the bottom right, saying something in a white bubble. */
function storyAris(x, aris, W, H, h, words){
  if (!aris) return;
  const aw = aris.width * h / aris.height, ax = W - 36 - aw, ay = H - 16 - h;
  if (words){
    x.font = "600 48px " + STORY_FONT; const bw = x.measureText(words).width + 64, bh = 92, bx = ax - bw + 70, by = ay - 40;
    storyCard(x, bx, by, bw, bh, 46);
    x.fillStyle = "#FFFFFF"; x.beginPath(); x.moveTo(bx + bw - 92, by + bh - 6); x.lineTo(bx + bw - 34, by + bh + 34); x.lineTo(bx + bw - 46, by + bh - 6); x.closePath(); x.fill();
    x.fillStyle = STORY.ink; x.fillText(words, bx + 32, by + 62);
  }
  x.drawImage(aris, ax, ay, aw, h);
}
function storyFooter(x){
  x.fillStyle = "#FFFFFF"; x.font = "600 40px " + STORY_FONT; tracking(x, -1); x.fillText("travelsaathi.site", 70, 1840); tracking(x, 0);
  x.fillStyle = "#FFFFFF"; x.font = "500 28px " + STORY_FONT; x.fillText("Cab pools for UPES students", 70, 1882);
}
async function makeStory(p){
  const [qr, aris] = await Promise.all([soon(loadQr()), loadImg("aris-peace.webp"), soon(storyFonts())]);
  const W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), e = ends(p), f = free(p), n = cap(p), F = STORY_FONT;
  x.textBaseline = "alphabetic";
  storyBackdrop(x, W, H);
  storyBrand(x, W, p.women ? {text:"Women only", bg:STORY.roseTint, fg:STORY.rose} : null);
  storyHeadline(x, "Who’s riding", "with me?");

  // the pool, as a white card: day and time, fare, route, seats
  const cx = 70, cy = 590, cw = 940, L = cx + 60, R = cx + cw - 60;
  storyCard(x, cx, cy, cw, 572, 48);
  const day = fullDay(p.time), hm = fmt12(p.time).split(" ");
  x.fillStyle = STORY.ink3; x.font = "500 34px " + F; x.fillText(day, L, cy + 96);
  x.fillStyle = STORY.ink; x.font = "600 108px " + F; tracking(x, -4); x.fillText(hm[0], L, cy + 206);
  const tw = x.measureText(hm[0]).width; tracking(x, 0);
  x.fillStyle = STORY.ink3; x.font = "600 40px " + F; x.fillText((hm[1] || "").toUpperCase(), L + tw + 14, cy + 206);
  x.textAlign = "right";
  if (p.fare){
    x.fillStyle = STORY.ink; x.font = "600 64px " + F; x.fillText(rupees(p.fare), R, cy + 150);
    x.fillStyle = STORY.ink3; x.font = "500 30px " + F; x.fillText("total · ≈ " + rupees(Math.round(p.fare / n)) + (free(p) ? " each if full" : " each"), R, cy + 198);
  } else {
    x.fillStyle = STORY.ink2; x.font = "500 32px " + F; x.fillText("Fare agreed", R, cy + 150); x.fillText("in the pool chat", R, cy + 194);
  }
  x.textAlign = "left";
  const r1 = cy + 320, r2 = cy + 420, nameX = L + 66, nameW = R - nameX;
  x.strokeStyle = STORY.brand; x.lineWidth = 8; x.beginPath(); x.arc(L + 18, r1 - 20, 14, 0, 7); x.stroke();
  x.fillStyle = STORY.line; x.fillRect(L + 15, r1 + 8, 6, r2 - r1 - 62);
  x.fillStyle = STORY.ink; rrect(x, L + 4, r2 - 34, 28, 28, 7); x.fill();
  x.fillText(fitText(x, e[0].name, nameW, 58, 38, "600 #px " + F), nameX, r1);
  x.fillText(fitText(x, e[1].name, nameW, 58, 38, "600 #px " + F), nameX, r2);
  x.fillStyle = STORY.line; x.fillRect(L, cy + 472, R - L, 3);
  const taken = Math.max(0, n - f), sy = cy + 524;
  for (let i = 0; i < n; i++){
    const sx = L + 26 + i * 44;
    x.beginPath(); x.arc(sx, sy, 26, 0, 7);
    if (i < taken){ x.fillStyle = STORY.brand; x.fill(); x.lineWidth = 5; x.strokeStyle = "#FFFFFF"; x.stroke(); }
    else { x.fillStyle = "#FFFFFF"; x.fill(); x.setLineDash([7, 6]); x.lineWidth = 3; x.strokeStyle = STORY.gap; x.stroke(); x.setLineDash([]); }
  }
  x.font = "600 36px " + F; x.fillStyle = f > 0 ? STORY.green : STORY.ink3;
  x.fillText(f <= 0 ? "Full" : f + (f === 1 ? " seat left" : " seats left"), L + (n - 1) * 44 + 76, sy + 13);
  x.textAlign = "right"; x.fillStyle = STORY.ink3; x.font = "500 32px " + F;
  x.fillText(CABS[p.cab] ? CABS[p.cab].name : "Cab", R, sy + 12); x.textAlign = "left";

  storyQr(x, qr, poolLink(p), 70, 1290, 440, "Scan to join");
  storyAris(x, aris, W, H, 660, "Hop in!");
  storyFooter(x);
  return new Promise(r => c.toBlob(r, "image/png"));
}
function saveBlob(blob, name){
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
const isPhone = () => window.matchMedia && matchMedia("(pointer:coarse)").matches;

function sharePool(p, opts){
  opts = opts || {};
  const link = poolLink(p), full = shareText(p) + link;
  const wa = "https://wa.me/?text=" + encodeURIComponent(full);
  let blob = null, thumbUrl = null;
  openDialog(opts.fresh ? "Your pool is live! Share it" : "Share this pool",
    '<p class="hint" style="margin-top:0">'+(opts.fresh ? "Shared pools fill up much faster. " : "")+'Post the story on Instagram or WhatsApp status. Its big QR code opens this pool, and '+(p.women ? "women students" : "students")+' can join after signing in.</p>'+
    '<div class="story-wrap"><div class="story-thumb" id="shThumb"><span>Making your story…</span></div>'+
    '<div class="share-btns">'+
      '<button class="btn btn-ig" type="button" id="shStory" disabled>'+IG_ICON+'Share to story</button>'+
      '<a class="btn btn-wa" href="'+esc(wa)+'" target="_blank" rel="noopener" id="shWa">'+WA_ICON+'Send on WhatsApp</a>'+
      '<button class="btn btn-ghost" type="button" id="shSave" disabled>'+ic("save",16)+'Save image</button>'+
      '<button class="btn btn-ghost" type="button" id="shCopy">'+ic("link",16)+'Copy link</button>'+
    '</div></div>'+
    (opts.fresh && pushState() === "off" ? '<div class="push-hint" id="shPushHint">'+ic("bell",16)+'<span>Get a pop-up on your phone when someone joins.</span><button class="btn btn-soft btn-sm" type="button" id="shPush">Turn on</button></div>' : ''),
    body => {
      const shp = $("#shPush", body); if (shp) shp.addEventListener("click", pushTurnOn);
      const thumb = $("#shThumb", body), story = $("#shStory", body), save = $("#shSave", body);
      const fileName = "travel-saathi-pool-" + fmtDay(p.time).replace(/[^A-Za-z0-9]+/g, "-").toLowerCase() + ".png";
      const saved = () => toast(isPhone() ? "Story image saved. Open Instagram, add to your story and pick it from your gallery." : "Story image saved. Send it to your phone and post it as your story.");
      const mine = dlgTicket;  // this box's ticket: a picture that is ready after the box was closed or replaced is dropped
      makeStory(p).then(b => {
        if (!dialogIs(mine)) return;
        if (!b){ thumb.innerHTML = "<span>Couldn’t make the image. Use WhatsApp or Copy link.</span>"; return; }
        blob = b; thumbUrl = URL.createObjectURL(b);
        thumb.innerHTML = '<img alt="Story image for this pool, with a QR code that opens it">';
        thumb.firstChild.src = thumbUrl;
        story.disabled = false; save.disabled = false;
      }, () => { if (dialogIs(mine)) thumb.innerHTML = "<span>Couldn’t make the image. Use WhatsApp or Copy link.</span>"; });
      story.addEventListener("click", () => {
        if (!blob) return;
        const file = new File([blob], fileName, {type:"image/png"});
        let canFiles = false;
        try { canFiles = !!(navigator.canShare && navigator.canShare({files:[file]})); } catch(err){}
        if (isPhone() && canFiles){
          navigator.share({files:[file], title:"Travel Saathi cab pool"}).catch(err => { if (!err || err.name !== "AbortError"){ saveBlob(blob, fileName); saved(); } });
        } else { saveBlob(blob, fileName); saved(); }
      });
      save.addEventListener("click", () => { if (blob){ saveBlob(blob, fileName); saved(); } });
      $("#shWa", body).addEventListener("click", () => setTimeout(closeDialog, 300));
      $("#shCopy", body).addEventListener("click", () => {
        const ok = () => toast("Copied. Paste it in any group.");
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(full).then(ok, () => toast(link));
        else toast(link);
      });
      $("#dlg").addEventListener("close", () => { if (thumbUrl) setTimeout(() => URL.revokeObjectURL(thumbUrl), 1000); }, {once:true});
    });
}

