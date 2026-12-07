/* ---------- Story image: 1080 x 1920, with a big QR code that opens the pool ---------- */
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
function loadImg(src){ return new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); }
function rrect(x, X, Y, w, h, r){ x.beginPath(); x.moveTo(X+r, Y); x.arcTo(X+w, Y, X+w, Y+h, r); x.arcTo(X+w, Y+h, X, Y+h, r); x.arcTo(X, Y+h, X, Y, r); x.arcTo(X, Y, X+w, Y, r); x.closePath(); }
/* Shrinks the text to fit, then cuts it with … if it still doesn't. Leaves x.font set. */
function fitText(x, t, maxW, size, min, font){
  for (let s = size; s >= min; s -= 2){ x.font = font.replace("#", s); if (x.measureText(t).width <= maxW) return t; }
  while (t.length > 1 && x.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}
async function makeStory(p){
  const SANS = '"Bricolage Grotesque",system-ui,sans-serif', MONO = '"B612 Mono",ui-monospace,monospace';
  try { await Promise.all([document.fonts.load('800 100px "Bricolage Grotesque"'), document.fonts.load('700 30px "B612 Mono"'), document.fonts.load('400 30px "B612 Mono"')]); } catch(e){}
  const [qr, aris] = await Promise.all([loadQr().catch(() => null), loadImg("aris-peace.webp")]);
  const C = {cobalt:"#1F4BFF", deep:"#1238E0", ink:"#0A1033", sand:"#F2E6D6", gold:"#F4B13B", lime:"#D4FF2A", pink:"#FF4FA3", clay:"#E0745E"};
  const W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), e = ends(p), f = free(p), link = poolLink(p), accent = p.women ? C.pink : C.lime;
  x.textBaseline = "alphabetic";

  // background: cobalt, two big blobs, dot grid, a dashed "road"
  x.fillStyle = C.cobalt; x.fillRect(0, 0, W, H);
  x.fillStyle = C.deep; x.beginPath(); x.arc(W + 40, 300, 430, 0, 7); x.fill(); x.beginPath(); x.arc(-140, 1560, 420, 0, 7); x.fill();
  x.fillStyle = "rgba(242,230,214,.12)";
  for (let yy = 24; yy < H; yy += 48) for (let xx = 24; xx < W; xx += 48){ x.beginPath(); x.arc(xx, yy, 3.5, 0, 7); x.fill(); }

  // sticker pill
  const pillY = 180, pillT = p.women ? "TRAVEL SAATHI · WOMEN ONLY" : "TRAVEL SAATHI · CAB POOL";
  x.font = "700 30px " + MONO; const pw = x.measureText(pillT).width + 64;
  x.fillStyle = C.ink; rrect(x, 78, pillY + 8, pw, 70, 35); x.fill();
  x.fillStyle = accent; rrect(x, 70, pillY, pw, 70, 35); x.fill(); x.lineWidth = 5; x.strokeStyle = C.ink; x.stroke();
  x.fillStyle = C.ink; x.fillText(pillT, 102, pillY + 46);

  // headline
  x.font = "800 112px " + SANS; x.fillStyle = C.sand; x.fillText("who’s riding", 66, 385);
  x.fillStyle = accent; x.fillText("with me?", 66, 495);

  // ticket
  const ty = 560, tw = 940, th = 560, tx = 70;
  x.fillStyle = C.gold; rrect(x, tx + 16, ty + 16, tw, th, 44); x.fill();
  x.fillStyle = C.ink; rrect(x, tx, ty, tw, th, 44); x.fill();
  x.font = "700 28px " + MONO; x.fillStyle = C.gold; x.fillText("CAB POOL PASS · UPES", tx + 48, ty + 70);
  const day = p.time.toLocaleDateString("en-IN", {weekday:"short", day:"numeric", month:"short"}).toUpperCase();
  x.textAlign = "right"; x.fillText(day, tx + tw - 48, ty + 70); x.textAlign = "left";
  // route rail
  const railX = tx + 66;
  x.strokeStyle = "rgba(242,230,214,.45)"; x.lineWidth = 6; x.setLineDash([14, 12]);
  x.beginPath(); x.moveTo(railX, ty + 178); x.lineTo(railX, ty + 318); x.stroke(); x.setLineDash([]);
  x.fillStyle = accent; x.beginPath(); x.arc(railX, ty + 160, 18, 0, 7); x.fill();
  x.fillStyle = C.clay; x.beginPath(); x.arc(railX, ty + 336, 18, 0, 7); x.fill();
  const nameX = tx + 112, nameW = tw - 112 - 48;
  x.font = "400 26px " + MONO; x.fillStyle = "rgba(242,230,214,.7)"; x.fillText("PICKUP", nameX, ty + 128); x.fillText("DROP-OFF", nameX, ty + 304);
  x.fillStyle = C.sand;
  let t1 = fitText(x, e[0].name, nameW, 70, 42, "800 #px " + SANS); x.fillText(t1, nameX, ty + 194);
  let t2 = fitText(x, e[1].name, nameW, 70, 42, "800 #px " + SANS); x.fillText(t2, nameX, ty + 370);
  // perforation with notches
  const py = ty + 420;
  x.strokeStyle = "rgba(242,230,214,.35)"; x.lineWidth = 4; x.setLineDash([18, 14]);
  x.beginPath(); x.moveTo(tx + 40, py); x.lineTo(tx + tw - 40, py); x.stroke(); x.setLineDash([]);
  x.fillStyle = C.cobalt; x.beginPath(); x.arc(tx, py, 26, 0, 7); x.fill(); x.beginPath(); x.arc(tx + tw, py, 26, 0, 7); x.fill();
  // time + seats
  x.font = "400 26px " + MONO; x.fillStyle = "rgba(242,230,214,.7)"; x.fillText("LEAVES", tx + 48, py + 52);
  x.font = "800 64px " + SANS; x.fillStyle = C.sand; x.fillText(fmt12(p.time), tx + 48, py + 116);
  const seatT = f <= 0 ? "FULL" : f + (f === 1 ? " SEAT LEFT" : " SEATS LEFT");
  x.font = "700 30px " + MONO; const sw = x.measureText(seatT).width + 52, sx = tx + tw - 48 - sw;
  x.fillStyle = accent; rrect(x, sx, py + 38, sw, 64, 32); x.fill();
  x.fillStyle = C.ink; x.fillText(seatT, sx + 26, py + 81);
  x.font = "400 24px " + MONO; x.fillStyle = "rgba(242,230,214,.7)"; x.textAlign = "right";
  x.fillText((CABS[p.cab] ? CABS[p.cab].name.toUpperCase() : "CAB") + (p.fare ? " · ≈" + rupees(p.fare) + " TOTAL" : " · SPLIT THE FARE"), tx + tw - 48, py + 128);
  x.textAlign = "left";

  // QR card
  const qy = 1210, qs = 560, qx = 70;
  x.fillStyle = C.ink; rrect(x, qx + 14, qy + 14, qs, qs, 40); x.fill();
  x.fillStyle = "#FFFFFF"; rrect(x, qx, qy, qs, qs, 40); x.fill(); x.lineWidth = 6; x.strokeStyle = C.ink; x.stroke();
  let qrOk = false;
  if (qr){
    try {
      const q = qr(0, "M"); q.addData(link); q.make();
      const n = q.getModuleCount(), cell = Math.floor((qs - 100) / n), size = cell * n, ox = qx + (qs - size) / 2, oy = qy + (qs - size) / 2;
      x.fillStyle = C.ink;
      for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(ox + k * cell, oy + r * cell, cell, cell);
      qrOk = true;
    } catch(err){}
  }
  if (!qrOk){
    x.fillStyle = C.ink; x.font = "800 44px " + SANS; x.fillText("Open:", qx + 40, qy + 120);
    x.font = "700 30px " + MONO; const words = link.replace(/^https?:\/\//, "").match(/.{1,26}/g) || [];
    words.forEach((w, i) => x.fillText(w, qx + 40, qy + 190 + i * 46));
  }
  // "scan to join" sticker, tilted
  x.save(); x.translate(qx + 40, qy - 58); x.rotate(-0.05);
  x.font = "800 40px " + SANS; const st = "scan to join ↓", stw = x.measureText(st).width + 52;
  x.fillStyle = C.ink; rrect(x, 6, 6, stw, 66, 33); x.fill();
  x.fillStyle = C.gold; rrect(x, 0, 0, stw, 66, 33); x.fill(); x.lineWidth = 4; x.strokeStyle = C.ink; x.stroke();
  x.fillStyle = C.ink; x.fillText(st, 26, 46); x.restore();

  // ARIS + speech bubble
  if (aris){
    const ah = 620, aw = aris.width * ah / aris.height, ax = W - 30 - aw, ay = 1910 - ah;
    x.fillStyle = C.sand; rrect(x, ax - 30, ay - 120, 300, 96, 48); x.fill(); x.lineWidth = 5; x.strokeStyle = C.ink; x.stroke();
    x.beginPath(); x.moveTo(ax + 120, ay - 26); x.lineTo(ax + 150, ay + 6); x.lineTo(ax + 168, ay - 26); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = C.sand; x.fillRect(ax + 116, ay - 30, 56, 8);
    x.fillStyle = C.ink; x.font = "800 50px " + SANS; x.textAlign = "center"; x.fillText("hop in!", ax + 120, ay - 56); x.textAlign = "left";
    x.drawImage(aris, ax, ay, aw, ah);
  }

  // footer
  x.font = "700 34px " + MONO; x.fillStyle = C.sand; x.fillText("travelsaathi.site", 70, 1850);
  x.font = "400 24px " + MONO; x.fillStyle = "rgba(242,230,214,.75)"; x.fillText("split the cab, not the vibe ✦ UPES students", 70, 1890);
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
    '<p class="hint" style="margin-top:0">'+(opts.fresh ? "Shared pools fill up much faster. " : "")+'Post the story on Instagram or WhatsApp status. Its big QR code opens this pool, and anyone can join after signing in.</p>'+
    '<div class="story-wrap"><div class="story-thumb" id="shThumb"><span>Making your story…</span></div>'+
    '<div class="share-btns">'+
      '<button class="btn btn-ig" type="button" id="shStory" disabled>'+IG_ICON+'Share to story</button>'+
      '<a class="btn btn-wa" href="'+esc(wa)+'" target="_blank" rel="noopener" id="shWa">'+WA_ICON+'Send on WhatsApp</a>'+
      '<button class="btn btn-ghost" type="button" id="shSave" disabled>'+ic("check",16)+'Save image</button>'+
      '<button class="btn btn-ghost" type="button" id="shCopy">'+ic("external",16)+'Copy link</button>'+
    '</div></div>'+
    (opts.fresh && pushState() === "off" ? '<div class="push-hint" id="shPushHint">'+ic("bell",16)+'<span>Get a pop-up on your phone when someone joins.</span><button class="btn btn-soft btn-sm" type="button" id="shPush">Turn on</button></div>' : ''),
    body => {
      const shp = $("#shPush", body); if (shp) shp.addEventListener("click", pushTurnOn);
      const thumb = $("#shThumb", body), story = $("#shStory", body), save = $("#shSave", body);
      const fileName = "travel-saathi-pool-" + fmtDay(p.time).replace(/[^A-Za-z0-9]+/g, "-").toLowerCase() + ".png";
      const saved = () => toast(isPhone() ? "Story image saved. Open Instagram, add to your story and pick it from your gallery." : "Story image saved. Send it to your phone and post it as your story.");
      makeStory(p).then(b => {
        if (!document.body.contains(thumb)) return;
        if (!b){ thumb.innerHTML = "<span>Couldn’t make the image. Use WhatsApp or Copy link.</span>"; return; }
        blob = b; thumbUrl = URL.createObjectURL(b);
        thumb.innerHTML = '<img alt="Story image for this pool, with a QR code that opens it">';
        thumb.firstChild.src = thumbUrl;
        story.disabled = false; save.disabled = false;
      }, () => { if (document.body.contains(thumb)) thumb.innerHTML = "<span>Couldn’t make the image. Use WhatsApp or Copy link.</span>"; });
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

