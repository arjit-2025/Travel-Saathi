/* ---------- Pay your share (v65) ----------
   After the ride, whoever paid for the cab says so, with the fare and their UPI ID. The others then see their amount, a QR code and the ID
   to copy, and say when they've paid: on the Fare plan tab, with one line above the messages, on My rides and on Home's ticket.
   As on ride day (238) all of it is ordinary messages in the app's own words, read again from the chat: it's what people said, never
   proof that money arrived. So it rings like any message, goes out later without signal, needs nothing in the database, and is deleted
   with the chat. Only from the planned time on: nobody can ask for money for a ride that hasn't begun.
   There's no button that opens a UPI app: since 1 April 2024 those refuse a link that pays a private person (NPCI circular
   UPI/2023-24/OC/76A), and an iPhone opens whichever app it likes. Scanning the code and copying the ID work in all of them (looked up on
   26 Dec 2026). */
const PAY = {
  paid:(total, each, upi) => "I paid "+rupees(total)+" for the cab"+(each == null ? ". Your share is in the fare plan" : ": "+rupees(each)+" each")+". My UPI ID: "+upi,
  notMe:"Correction: I didn’t pay for the cab.",
  share:n => "I’ve paid my share"+(n == null ? "" : ": "+rupees(n))+"\u00a0✅",   // the sign never stands on a line of its own
  notYet:"Correction: I haven’t paid my share yet."
};
const FARE_MAX = 100000, PAID_LINE = /^I paid ₹([\d,]+) for the cab(?:: ₹([\d,]+) each|\. Your share is in the fare plan)\. My UPI ID: ([a-z0-9._-]+@[a-z][a-z0-9]+)$/, SHARE_LINE = /^I’ve paid my share(?:: ₹([\d,]+))?\s✅$/;
function saysPaid(text){
  const t = String(text).trim(), paid = PAID_LINE.exec(t), share = SHARE_LINE.exec(t), n = x => x ? +x.replace(/,/g, "") : null;
  return paid ? {is:"paid", total:n(paid[1]), each:n(paid[2]), upi:paid[3]} : share ? {is:"share", n:n(share[1])} : t === PAY.notMe ? {is:"notMe"} : t === PAY.notYet ? {is:"notYet"} : null;
}
/* Who paid, and who says that they've paid their share. who: everybody who says they paid for the cab. by: that person when it's only one (two
   of them is a mistake, and nobody is asked for money until it's sorted out), then also total, each (null: the shares are in the fare
   plan), upi, and rows: the others with their share (null: not known), what they say they've paid since, what's left and whether that's
   still to come. me: my own row, unless I'm the one who paid.
   Anybody can write such a line by hand. An amount in big letters with a QR code looks official, so what this app never sends isn't shown:
   a fare above FARE_MAX, or shares that come to more than the fare. */
function payState(p){
  const said = {}, since = {}, gave = {};
  if (isMember(p) && poolStatus(p) === "departed") p.messages.concat(outNow(p)).forEach(m => {
    const id = m.from, s = m.type === "msg" && m.at > p.time - 10*MIN && p.members.indexOf(id) >= 0 && saysPaid(m.text); if (!s) return;
    if (s.is === "paid"){ if (s.total > FARE_MAX || s.each*(p.members.length - 1) > s.total) return; said[id] = Object.assign(s, {wait:m.wait || ""}); since[id] = since[id] || +m.at; }
    else if (s.is === "notMe") delete said[id];
    else if (s.is === "notYet") gave[id] = [];
    else (gave[id] = gave[id] || []).push({n:s.n, at:+m.at, wait:m.wait || ""});
  });
  const who = p.members.filter(m => said[m]), by = who.length === 1 ? who[0] : null, s = by && said[by]; if (!by) return {who:who, by:null, rows:[]};
  const plan = s.each == null && planNow(p) && p.plan.total === s.total ? p.plan.amounts : null;
  const rows = p.members.filter(m => m !== by && !isGone(m)).map(m => {
    const mine = (gave[m] || []).filter(x => x.at >= since[by]), last = mine[mine.length - 1], share = s.each != null ? s.each : plan ? plan[m] : null, paid = mine.reduce((n, x) => n + (x.n || 0), 0);
    const left = share != null && !(last && last.n == null) ? share - paid : last ? 0 : null;
    return {id:m, share:share, paid:paid, left:left, owes:left == null || left > 0, said:!!last, wait:last ? last.wait : ""};
  });
  return Object.assign({who:who, by:by, rows:rows, me:rows.find(r => r.id === "me") || null}, s);
}
/* The group's plan, when it still fits the people in the pool and adds up (the database doesn't look at that). */
function planNow(p){ return /^(agreed|proposed)$/.test(planState(p)) && p.members.reduce((n, m) => n + p.plan.amounts[m], 0) === p.plan.total ? p.plan : null; }
/* Somebody can say now that they paid: the ride has begun, the chat is open, and there's a co-rider to say it to. */
function canPay(p){ return isMember(p) && poolStatus(p) === "departed" && chatOpen(p) && p.members.some(m => m !== "me" && !isGone(m)); }

/* ---------- what the app shows about it ---------- */
const upiShown = upi => esc(upi).replace("@", "<wbr>@");   // one too long for its line breaks before the @, not in a name
const payTap = (p, what, words, cls) => '<button class="'+cls+'" type="button" data-pay="'+what+'" data-id="'+p.id+'">'+words+'</button>';
function twoSay(s){
  const mine = s.who.indexOf("me") >= 0, names = (mine ? ["You"] : []).concat(s.who.filter(m => m !== "me").map(firstName));
  return esc(listed(names))+(names.length === 2 ? " both" : " all")+" say "+(mine ? "you" : "they")+" paid for the cab";
}
/* One line above the chat, and on the ride in My rides, until it's settled: what I pay, or whose share is still to come. "" when there's
   nothing to do for me. */
function payLine(p){
  const s = payState(p); if (!s.who.length) return "";
  const still = s.rows.filter(r => r.owes), names = still.map(r => firstName(r.id)); let title, small = "Fare plan", go = "See";
  if (!s.by) title = twoSay(s);
  else if (s.by === "me"){
    title = !still.length ? "Everyone says they’ve paid" : "No word yet from "+(names.length > 2 ? names.length+" of "+s.rows.length : esc(listed(names)));
    small = "You paid "+rupees(s.total)+" for the cab";
  } else if (s.me.owes){ title = esc(firstName(s.by))+" paid for the cab"; small = s.me.left ? "Your share is "+rupees(s.me.left) : "Pay your share"; go = "Pay"; }
  else return "";
  return '<div class="pay-line"><span><b>'+title+'</b><small>'+small+'</small></span><button class="btn btn-sm '+(go === "Pay" ? "btn-primary" : "btn-ghost")+'" type="button" data-act="split" data-id="'+p.id+'">'+go+'</button></div>';
}
/* On top of the fare plan while nobody has said that they paid. */
function payAsk(p){
  return !canPay(p) ? "" : '<section class="pay-card"><h3>Did you pay for the cab?</h3><p>Add the fare and your UPI ID. Everyone then sees their share and how to pay you.</p><div class="pay-acts">'+payTap(p, "ask", "I paid for the cab", "btn btn-primary")+'</div></section>';
}
/* The Fare plan tab from then on, in place of the numbers to fill in: two totals side by side would only confuse. */
function payView(p, s){
  const open = chatOpen(p), name = s.by && esc(firstName(s.by)), r = s.me, card = (html, cls) => '<section class="pay-card'+(cls || "")+'">'+html+'</section>', acts = html => html ? '<div class="pay-acts">'+html+'</div>' : "";
  const wait = w => w === "now" ? "Sending…" : "It goes out by itself once you’re online.";
  let top, undo = "";
  if (!s.by){
    const mine = s.who.indexOf("me") >= 0;
    top = card('<h3>'+twoSay(s)+'</h3><p>'+(mine ? "Only one of you can collect the money. If it wasn’t you, take it back." : "Don’t pay anyone until they’ve sorted it out. You can ask in the chat.")+'</p>'+
      acts((mine && open ? payTap(p, "notMe", "I didn’t pay", "btn btn-primary") : "")+'<button class="btn btn-ghost" type="button" data-btab="chat">Open chat</button>'));
  } else if (s.by === "me"){
    const still = s.rows.some(x => x.owes);
    top = card('<h3>You paid '+rupees(s.total)+' for the cab</h3><p>'+(s.wait ? wait(s.wait) : still ? 'Your co-riders see their share here, with your UPI ID <b>'+upiShown(s.upi)+'</b>' : "Everyone says they’ve paid. Your UPI app shows what has arrived.")+'</p>'+
      (still ? acts(payTap(p, "code", "Show my QR code", "btn btn-primary")+(open ? payTap(p, "ask", "Change", "btn btn-ghost") : "")) : ""), still ? "" : " ok");
    if (open) undo = (still ? "" : payTap(p, "ask", "Change the fare", "link-btn"))+payTap(p, "notMe", "I didn’t pay for the cab", "link-btn");
  } else if (r.owes){
    const n = r.left, where = TOUCH.matches ? "Copy the ID, paste it in your UPI app and send "+(n ? rupees(n) : "your share")+"." : "Scan the code with your UPI app"+(n ? ": the amount is already in it." : ".");
    top = card('<div class="pay-top"><button class="pay-code" type="button" data-pay="code" data-id="'+p.id+'" data-upi="'+esc(payLink(p, s, n))+'" aria-label="QR code to pay '+name+'. Show it bigger"></button>'+
      '<div><h3>You pay '+name+', who paid for the cab</h3><b class="pay-sum">'+(n ? rupees(n) : "Your share")+'</b></div><p class="pay-id">UPI ID <b data-upi-id>'+upiShown(s.upi)+'</b></p></div>'+
      (n == null ? '<p>The fare plan has changed since. Ask '+name+' in the chat how much it is.</p>' : r.paid ? '<p>Your share is now '+rupees(r.share)+', and you’ve paid '+rupees(r.paid)+'.</p>' : '')+
      acts(payTap(p, "copy", "Copy UPI ID", "btn btn-primary")+(open ? payTap(p, "done", "I’ve paid", "btn btn-ghost") : ""))+
      '<p>'+where+' Before you pay, check that the app shows '+name+'’s name.'+(open ? "" : " This ride’s chat is closed, so "+name+" sees it only in their UPI app.")+'</p>');
  } else {
    top = card(!r.share && !r.paid && r.share != null ? '<h3>You don’t pay anything</h3><p>'+name+' paid for the cab.</p>' : '<h3>You’ve paid '+name+(r.paid ? " "+rupees(r.paid) : "")+'</h3><p>'+(r.wait ? wait(r.wait) : name+" reads it in the chat."+(r.left < 0 ? " It’s "+rupees(-r.left)+" more than your share: ask "+name+" to send that back." : ""))+'</p>', " ok");
    if (open && r.said) undo = payTap(p, "notYet", "I haven’t paid yet", "link-btn");
  }
  const words = x => x.wait ? (x.wait === "now" ? "Sending…" : "Not sent yet") : x.share === 0 && !x.said ? "Nothing to pay" : !x.said ? (x.id === "me" ? "Not paid yet" : "No word yet") : (x.id === "me" ? "You’ve paid" : "Says they’ve paid")+(x.left ? " "+rupees(x.paid)+", "+rupees(Math.abs(x.left))+(x.left > 0 ? " to go" : " too much") : "");
  return '<div class="split"><h2>Fare plan</h2>'+top+
    (!s.by ? "" : '<h3 class="pay-h">Who has paid</h3><ul class="pay-list">'+s.rows.map(x => '<li'+(x.owes || x.wait ? '' : ' class="ok"')+'>'+avatar(x.id, "sm")+'<span><b>'+(x.id === "me" ? "You" : esc(nm(x.id)))+'</b><small>'+(x.owes || x.wait ? "" : ic("check",13))+words(x)+'</small></span>'+(x.share == null ? "" : '<b>'+rupees(x.share)+'</b>')+'</li>').join("")+'</ul>')+
    '<p class="hint">'+(s.by && s.by !== "me" ? name+" paid "+rupees(s.total)+" in all. " : "")+'This is what your group says in the chat. Travel Saathi never handles money and can’t see payments.</p>'+(undo ? '<p class="pay-undo">'+undo+'</p>' : '')+'</div>';
}

/* ---------- the QR code ---------- */
/* What it tells a UPI app: whom to pay, how much, and a note for the bank statement. */
function payLink(p, s, n){
  return "upi://pay?pa="+s.upi+"&pn="+encodeURIComponent(s.by === "me" ? me.name : nm(s.by))+(n ? "&am="+n+".00" : "")+"&cu=INR&tn="+encodeURIComponent("Cab share "+p.time.getDate()+" "+MONTHS[p.time.getMonth()]);
}
/* Fills every place for a code (data-upi) in el. It's made on this device; only the little library that draws it comes from outside (loadQr,
   150), and when that doesn't arrive the place goes: the ID beside it is enough. */
function fillCodes(el){
  $$("[data-upi]", el).forEach(box => {
    if (box.firstChild) return;
    const put = lib => safely(() => {
      const q = lib(0, "M"); q.addData(box.dataset.upi); q.make(); const n = q.getModuleCount(); let d = "";
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)){ let w = 1; while (x + w < n && q.isDark(y, x + w)) w++; d += "M"+x+" "+y+"h"+w+"v1h-"+w+"z"; x += w; }
      box.innerHTML = '<svg viewBox="-4 -4 '+(n + 8)+' '+(n + 8)+'" shape-rendering="crispEdges" aria-hidden="true"><path d="'+d+'"/></svg>'; box.hidden = false;
    });
    if (window.qrcode){ put(window.qrcode); return; }
    const gone = () => { if (!box.firstChild) box.hidden = true; };
    loadQr().then(put, gone); setTimeout(gone, 8000);
  });
}
/* The code by itself, as big as the screen lets it be. When the shares differ, whoever paid picks whose it is. */
function openCode(p){
  const s = payState(p), mine = s.by === "me", to = s.by ? (mine ? s.rows : [s.me]).filter(r => r.owes) : [], name = mine ? "you" : esc(firstName(s.by)); if (!to.length) return;
  const code = r => '<div class="pay-big" role="img" aria-label="QR code to pay '+name+(r.left ? " "+rupees(r.left) : "")+'" data-upi="'+esc(payLink(p, s, r.left))+'"></div><p class="pay-for">'+(r.left ? '<b>'+rupees(r.left)+'</b>' : '')+'<span>'+upiShown(s.upi)+'</span></p>';
  const tip = mine ? "Your co-riders scan it with their UPI app."+(to[0].left ? " The amount is already in it." : "") : !TOUCH.matches ? "Scan it with the UPI app on your phone." : "Scan it with another phone"+(to[0].left <= 2000 ? ", or take a screenshot and open that in your UPI app’s scanner." : ".");
  openDialog(mine ? "Your QR code" : "Scan to pay "+name, (new Set(to.map(r => r.left)).size > 1 ? '<div class="chips pay-whose" role="group" aria-label="Whose share">'+to.map((r, i) => '<button class="chip" type="button" aria-pressed="'+!i+'">'+esc(firstName(r.id))+'</button>').join("")+'</div>' : '')+
    '<div id="payCode">'+code(to[0])+'</div><p class="hint pay-tip">'+tip+'</p><div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>Done</button></div>', b => {
      fillCodes(b);
      $$(".pay-whose .chip", b).forEach((c, i, all) => c.addEventListener("click", () => { all.forEach(x => x.setAttribute("aria-pressed", String(x === c))); $("#payCode", b).innerHTML = code(to[i]); fillCodes(b); }));
    });
}

/* ---------- "I paid for the cab" ---------- */
const UPI_ID = /^[a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]+$/;
function upiWrong(x){
  return UPI_ID.test(x) ? "" : !x ? "Add your UPI ID, so that they can pay you." : /^[+\d\s-]{10,}$/.test(x) ? "That’s a phone number. A UPI ID has an @ in it, like name@okaxis." :
    /@.*\./.test(x) ? "That looks like an email address. A UPI ID has no dot after the @, like name@okaxis." : "A UPI ID looks like name@okaxis. Copy it from your UPI app.";
}
/* The UPI ID given last, on this device only: it goes on signing out (SESSION.finish) and with the account (forgetAccount). */
function upiKept(){ return LIVE.on && LIVE.uid && pushPrefGet("ts-upi-"+LIVE.uid) || ""; }
/* Who pays what of the fare. What's typed for somebody stands, and the others share the rest: equally, or in the way of the group's plan
   (weight). Whole rupees; what rounding leaves over is mine. null: it doesn't add up. */
function sharesOf(p, total, typed, weight){
  const out = Object.assign({}, typed), left = p.members.filter(m => typed[m] == null), rest = total - p.members.reduce((n, m) => n + (typed[m] || 0), 0); if (rest < 0 || !left.length && rest) return null;
  const sum = left.reduce((n, m) => n + weight(m), 0), part = m => sum ? weight(m)/sum : 1/left.length, me_ = left.indexOf("me") >= 0; let over = rest;
  left.filter(m => m !== "me").forEach((m, i, all) => { out[m] = !me_ && i === all.length - 1 ? over : Math.min(over, Math.round(rest*part(m))); over -= out[m]; });
  if (me_) out.me = over;
  return out;
}
/* The one amount that everybody but me pays, or null when it isn't the same for all. */
function sameForAll(p, shares){ const n = p.members.filter(m => m !== "me").map(m => shares[m]); return n.every(x => x === n[0]) ? n[0] : null; }
function openPaid(p){
  const s = payState(p), old = s.by === "me" ? s : null, plan = planNow(p), typed = {}, parts = plan ? p.members.map(m => plan.amounts[m]) : [];
  const way = plan && !(old && old.each != null) && Math.max(...parts) - Math.min(...parts) > 1 ? plan.amounts : null, weight = m => way ? way[m] : 1; let rows = !!way;
  const start = old ? old.total : plan ? plan.total : "", who = m => m === "me" ? "You" : esc(nm(m));
  const ticket = openDialog("I paid for the cab", '<form id="payForm" novalidate><div class="field"><label class="flabel" for="payTotal">What did it cost?</label><div class="money"><span>₹</span><input class="inp" type="number" inputmode="numeric" min="0" step="1" id="payTotal" value="'+start+'"></div>'+
      (start || !p.fare ? "" : '<p class="hint">'+(p.host === "me" ? "Your" : "The host’s")+' estimate was '+rupees(p.fare)+'.</p>')+'</div><div class="pay-each" id="payEach" role="status"></div><div id="payRows"></div>'+
      '<div class="field"><label class="flabel" for="payUpi">Your UPI ID</label><input class="inp" id="payUpi" inputmode="email" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="80" enterkeyhint="done" placeholder="name@okaxis" value="'+esc(old ? old.upi : upiKept())+'"><p class="hint" id="payTip"></p></div>'+
      '<p class="error" role="alert" hidden></p><div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">Tell the group</button></div></form>',
    b => {
      const fare = $("#payTotal", b), id = $("#payUpi", b), total = () => Math.round(+fare.value || 0), shares = () => sharesOf(p, total(), typed, weight);
      const draw = () => {
        const n = total(), out = n > 0 ? shares() : null;
        if (rows && !$("#payRows", b).firstChild) $("#payRows", b).innerHTML = p.members.map(m => '<div class="split-row"><div class="who">'+avatar(m,"sm")+'<div><b>'+who(m)+'</b></div></div><div class="money"><span>₹</span><input class="inp" type="number" inputmode="numeric" min="0" step="1" data-share="'+m+'" aria-label="Share of '+(m === "me" ? "you" : who(m))+'"></div></div>').join("");
        paint($("#payEach", b), !n ? "" : rows ? (out ? "Change an amount, and the others share the rest." : '<span class="no">That doesn’t add up to '+rupees(n)+'.</span>') : '<b>'+rupees(sameForAll(p, out))+' each</b>, for the '+p.members.length+' of you. <button class="link-btn" type="button" id="payUneven">Not the same for everyone?</button>');
        $$("[data-share]", b).forEach(x => { if (typed[x.dataset.share] == null && x !== document.activeElement) x.value = out ? out[x.dataset.share] : ""; });
        paint($("#payTip", b), /^\+?\d{10,12}@/.test(id.value.trim()) ? "Your phone number is in it, so your co-riders see that, too." : "You find it in your UPI app, under your profile. Copy it from there, so that every letter is right. Only your co-riders see it, in this pool’s chat.");
      };
      const form = $("#payForm", b);
      form.addEventListener("input", e => { const m = e.target.dataset.share; if (m){ if (e.target.value === "") delete typed[m]; else typed[m] = Math.max(0, Math.round(+e.target.value)); } draw(); });
      form.addEventListener("focusout", () => setTimeout(() => { if (form.isConnected) draw(); }));
      form.addEventListener("click", e => { if (e.target.id === "payUneven"){ rows = true; draw(); const x = $('[data-share]:not([data-share="me"])', b); x.focus(); x.select(); } });
      form.addEventListener("submit", async e => {
        e.preventDefault(); const n = total(), upi = id.value.trim().toLowerCase(), out = n > 0 && shares(), no = upiWrong(upi); $(".error[role]:not(.field-error)", form).hidden = true;
        if (n < 10 || n > FARE_MAX){ fieldError(fare, n < 10 ? "Enter what the cab cost." : "That’s too much for one cab."); return; }
        if (!out){ boxError(ticket, "The shares don’t add up to "+rupees(n)+"."); return; }
        if (no){ fieldError(id, no); return; }
        const each = sameForAll(p, out);
        if (each == null && !(plan && plan.total === n && p.members.every(m => plan.amounts[m] === out[m]))){
          const done = working($('button[type="submit"]', form), "Sending…"), why = await setPlan(p, n, out); done();
          if (why){ boxError(ticket, why); return; }
        }
        const now = findPool(p.id); if (!dialogIs(ticket) || !now) return;   // closed, or signed out, meanwhile
        if (LIVE.on) pushPrefSet("ts-upi-"+LIVE.uid, upi);
        closeDialog(); state.boardPool = p.id; state.boardTab = "split"; go("board"); sendMsg(now, PAY.paid(n, each, upi), "Your co-riders see what to pay.");
      });
      draw();
    });
}
/* Taking something back is a message to everybody, so the words are shown first. */
function takeBack(p, text){
  openDialog("Take it back?", '<p style="margin:0">Your co-riders then read this in the chat: “'+esc(text)+'”</p><div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" id="payBack">Take it back</button></div>',
    b => $("#payBack", b).addEventListener("click", () => { closeDialog(); const now = findPool(p.id); if (now) sendMsg(now, text, "Your co-riders know."); }));
}
let paidAt = 0;   // what comes up where "I've paid" was isn't meant by the second half of a double tap
document.addEventListener("click", e => {
  const b = e.target.closest("[data-pay]"), p = b && findPool(b.dataset.id), what = b && b.dataset.pay; if (!p || !isMember(p) || Date.now() - paidAt < 1200) return;
  if (what === "ask") openPaid(p);
  else if (what === "code") openCode(p);
  else if (what === "copy") copyWords(b, payState(p).upi, $("[data-upi-id]", b.closest(".pay-card")));
  else if (what === "done"){ const s = payState(p); if (s.me && s.me.owes){ paidAt = Date.now(); sendMsg(p, PAY.share(s.me.left), firstName(s.by)+" knows that you’ve paid."); } }
  else takeBack(p, PAY[what]);
});
