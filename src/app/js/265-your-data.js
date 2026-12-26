/* ---------- Your data (v62, database update 22) ----------
   At the top of Profile > Settings: "Download my data" and "Delete my account". The database collects the one (my_data) and does the
   other (delete_my_account). What goes, what stays for a while and why is on the page #delete (325). */
function dataCard(){
  if (!hasFeature("yourData")) return "";
  const rest = offline() ? ' aria-disabled="true"' : '';
  return '<div class="toggle-card pf-data"><b>Your data</b><p class="hint">What Travel Saathi keeps about you is yours to take along or to delete.</p>'+
    '<button class="btn btn-ghost btn-block" type="button" id="dataGet"'+rest+'>'+ic("inbox",17)+'Download my data</button>'+
    '<button class="btn btn-danger btn-block" type="button" id="dataDelete"'+rest+'>'+ic("x",17)+'Delete my account</button></div>';
}
$("#profileBody").addEventListener("click", e => {
  const b = e.target.closest("#dataGet,#dataDelete"); if (!b || !me) return;
  if (b.id === "dataGet") getData(b); else openDelete();
});

/* ---------- taking it along: one page that opens in any browser, also without a connection ---------- */
async function getData(btn){
  if (offline()){ toast("You can download it once you’re back online."); return; }
  const done = working(btn, "Collecting your data…"), who = me; let d;
  try { d = LIVE.on ? await liveMyData() : demoData(); } catch(e){ toast("Your data didn’t load. "+liveErr(e)); return; } finally { done(); }
  if (me === who) handOver(new Blob([dataPage(d)], {type:"text/html"}), "travel-saathi-my-data-"+isoDate(new Date())+".html");   // else signed out meanwhile
}
/* On an iPhone the student says where a file goes, and that takes a tap of its own; everywhere else it lands in the downloads. */
function handOver(blob, name){
  const saved = () => toast("Saved in your downloads. Your phone number is in it, so keep it to yourself.");
  let file = null; try { file = new File([blob], name, {type:"text/html"}); if (!isIOS() || !navigator.canShare({files:[file]})) file = null; } catch(e){ file = null; }
  if (!file || dialogBusy()){ saveBlob(blob, name); saved(); return; }
  openDialog(ic("inbox",22)+" Your data is ready", '<p style="margin:0">It’s one page that opens in any browser. Your phone number is in it, so keep it to yourself.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Not now</button><button class="btn btn-primary" type="button" id="dataSave">Save the file</button></div>',
    b => $("#dataSave", b).addEventListener("click", () => navigator.share({files:[file]}).then(closeDialog, err => { if (!err || err.name !== "AbortError"){ closeDialog(); saveBlob(blob, name); saved(); } })));
}
const DATA_CSS = "body{margin:0;background:#F2E6D6;color:#0A1033;font:16px/1.5 system-ui,sans-serif;color-scheme:light}main{max-width:720px;margin:0 auto;padding:24px 16px 48px}h1{font-size:1.7rem;line-height:1.2;margin:0 0 6px}"+
  "h2{font-size:1.15rem;margin:28px 0 8px}h2 small{font-weight:400;color:#4A5170}p{margin:0 0 10px}ul,dl{background:#FFFBF5;border:2px solid #0A1033;border-radius:14px;margin:0;padding:6px 16px;list-style:none}"+
  "li,dl div{padding:10px 0;border-bottom:1px solid #DDD1C0}li:last-child,dl div:last-child{border:0}li b,li span,dt,dd{display:block;margin:0;overflow-wrap:anywhere}li span,dt{color:#4A5170;font-size:.92rem}dd{font-weight:600}a{color:#1F4BFF}"+
  "@media (min-width:520px){dl div{display:grid;grid-template-columns:220px 1fr;gap:16px}}@media print{body{background:#fff}ul,dl{border-width:1px}li,dl div{break-inside:avoid}}";
function dataPage(d){
  const P = d.profile || {}, list = x => Array.isArray(x) ? x : [], way = x => esc(x.from+" → "+x.to), slots = Object.fromEntries(ALERT_SLOTS);
  const day = t => t.getDate()+" "+MONTHS[t.getMonth()]+" "+t.getFullYear(), at = iso => { const t = new Date(iso); return day(t)+", "+fmt12(t); }, on = v => v ? "On" : "Off";
  const rows = pairs => '<dl>'+pairs.filter(Boolean).map(x => '<div><dt>'+x[0]+'</dt><dd>'+esc(x[1])+'</dd></div>').join("")+'</dl>';
  const item = (head, lines) => '<li><b>'+head+'</b>'+lines.filter(Boolean).map(x => '<span>'+x+'</span>').join("")+'</li>';
  const part = (title, items, none) => '<h2>'+title+(items.length ? ' <small>('+items.length+')</small>' : '')+'</h2>'+(items.length ? '<ul>'+items.join("")+'</ul>' : '<p>'+none+'</p>');
  const kinds = {on_time:"On time", friendly:"Friendly", fair:"Fair with the fare", safe:"Felt safe"};   // until v65 one could say what for
  const thanked = x => item('For the ride on '+at(x.ride), [list(x.kinds).map(k => esc(kinds[k] || k)).join(", ")]);
  const pool = x => item(at(x.at)+' · '+way(x), [
    (x.host ? 'You started this pool'+(x.posted ? ' on '+at(x.posted) : '') : 'You joined on '+at(x.joined)+(x.left ? ' and left on '+at(x.left) : ''))+(x.cancelled ? '. It was cancelled.' : '.'),
    x.share == null ? '' : x.share ? 'Your number was shared with co-riders who shared theirs.' : 'Your number wasn’t shared.',
    x.host ? esc([CABS[x.cab] ? CABS[x.cab].name : "", x.seats ? x.seats+" seats" : "", x.fare ? rupees(x.fare)+" in total" : "", BAGS[x.bags] || "", x.women ? "women only" : "", list(x.stops).length ? "stops: "+x.stops.join(", ") : "", x.trip ? "train or flight "+x.trip : ""].filter(Boolean).join(", ")) : '',
    x.fromAddress && x.fromAddress !== x.from ? 'Pickup: '+esc(x.fromAddress) : '', x.toAddress && x.toAddress !== x.to ? 'Drop-off: '+esc(x.toAddress) : '', x.note ? 'Your note: “'+esc(x.note)+'”' : '']);
  return '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My Travel Saathi data</title><style>'+DATA_CSS+'</style><main>'+
    '<h1>My Travel Saathi data</h1><p>What Travel Saathi keeps about '+esc(P.name)+', as of '+at(d.at)+'. Your phone number is in it, so keep this file to yourself.</p>'+
    '<h2>Your profile</h2>'+rows([["Name", P.name], ["UPES email", P.email], ["Campus", PLACES[P.campus] ? PLACES[P.campus].en : P.campus], ["Gender", {woman:"Woman", man:"Man"}[P.gender] || "Prefer not to say"],
      ["Phone number", P.phone || "Not added"], ["Emergency contact", P.emergencyName ? P.emergencyName+(P.emergencyPhone ? ", "+P.emergencyPhone : "") : "Not added"], ["18 or older", P.adult ? "You confirmed it" : "Not confirmed"], ["Signed up", at(P.since)],
      list(d.genders).length && ["Gender changed (only the dates are kept)", d.genders.map(at).join("; ")], d.suspended && ["Suspended since", at(d.suspended)]])+
    '<h2>Your settings</h2>'+rows(SWITCHES.map((s, i) => [switchName(s), on([P.share, P.joins, P.alerts, P.reminders][i])]).concat([["Messages in my pools ring on my phone", on(P.chats)]]))+
    part("Pools you started or joined", list(d.pools).map(pool), "None at the moment. Pools are deleted "+timing("cleanupDays")+" days after the trip.")+
    part("Messages you wrote", list(d.messages).map(x => item('“'+esc(x.text)+'”', [at(x.at)+', in the chat for the ride to '+esc(x.to)+' on '+at(x.ride)])), "None at the moment. Chats are deleted together with their pool.")+
    part("Your share of fare plans", list(d.plans).map(x => item('Ride to '+esc(x.to)+' on '+at(x.ride), ['Total '+rupees(x.total || 0)+(x.share == null ? '' : ', your share '+rupees(x.share))+'.'+(x.mine ? ' You proposed it.' : x.agreed ? ' You agreed to it.' : '')])), "None at the moment.")+
    part("Ride history", list(d.rides).map(x => item(at(x.at)+' · '+way(x), [esc([CABS[x.cab] ? CABS[x.cab].name : "", x.riders === 1 ? "nobody joined" : x.riders+" riders", x.fare ? rupees(x.fare)+" in total" : "", x.host ? "you hosted" : "you joined"].filter(Boolean).join(", "))])), "No finished rides yet.")+
    part("Thanks you got", list(d.thanked).map(thanked), "None yet.")+part("Thanks you sent", list(d.thanks).map(thanked), "None.")+
    part("Alerts you set", list(d.alerts).map(x => item(way(x), [(x.day ? "For "+day(new Date(x.day+"T12:00")) : "For any day")+', '+esc((slots[x.slot] || slots.any).toLowerCase())+'. Until '+at(x.until)+'.'])), "None at the moment.")+
    part("Notifications you got", list(d.notices).map(x => item(esc(x.text), [at(x.at)])), "None at the moment.")+
    part("Students you’ve blocked", list(d.blocks).map(x => item(esc(x.name), ['Since '+at(x.since)])), "None.")+
    part("Reports you sent", list(d.reports).map(x => item(esc(x.reason), [x.details ? '“'+esc(x.details)+'”' : '', 'Sent on '+at(x.at)])), "None.")+
    part("Where you’re signed in", list(d.signs).map(x => item(esc(browserWords(x.browser)), ['Signed in on '+at(x.since)+(x.used ? ', last used on '+at(x.used) : ''), x.address ? 'Internet address '+esc(x.address) : ''])), "This list didn’t load. Email us if you need it.")+
    part("Where your phone notifications go", list(d.phones).map(x => item('Through '+esc(pushMaker(x.through)), ['Since '+at(x.since)])), "Phone notifications are off.")+
    '<h2>What isn’t in this file</h2><ul><li>What others wrote or sent: their messages, a report about you, or who has blocked you. That could put them at risk.</li><li>Which messages you’ve read, when your phone last rang for a chat, and the points on the map for the places above.</li>'+
      '<li>Suggestions you sent through our form, and emails we’ve sent you: they aren’t linked to your account.</li></ul>'+
    '<h2>Questions?</h2><p>Email us at <a href="mailto:slamshorts33@gmail.com">slamshorts33@gmail.com</a>. Our <a href="https://travelsaathi.site/app.html#privacy">privacy policy</a> says why we keep all this, and <a href="https://travelsaathi.site/app.html#delete">this page</a> how to delete your account.</p></main></html>';
}
/* "Chrome on Android" instead of the long line a browser calls itself. */
function browserWords(ua){
  const pick = list => (list.find(x => x[0].test(ua || "")) || [])[1] || "";
  const by = pick([[/Edg/, "Edge"], [/SamsungBrowser/, "Samsung Internet"], [/OPR\//, "Opera"], [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"]]);
  const on = pick([[/iPhone/, "an iPhone"], [/iPad/, "an iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/CrOS/, "a Chromebook"], [/Mac OS/, "a Mac"], [/Linux/, "Linux"]]);
  return by ? by+(on ? " on "+on : "") : String(ua || "").slice(0, 100) || "A browser";
}
function pushMaker(host){ return (/google|apple|mozilla|microsoft|windows/.exec(host || "") || []).map(w => ({google:"Google", apple:"Apple", mozilla:"Mozilla"}[w] || "Microsoft"))[0] || host || "your browser’s maker"; }
/* In the demo: the same page with the sample rides of this demo. */
function demoData(){
  const iso = t => new Date(t).toISOString(), now = Date.now(), all = pools.filter(isMember), E = p => ends(p).map(x => x.name), c = me.emergency || {};
  const each = fn => all.reduce((out, p) => out.concat(p.messages.filter(m => m.type === "msg" && m.from === "me").map(m => fn(p, m))), []);
  return {at:iso(now), signs:[{since:iso(now), used:iso(now), browser:navigator.userAgent}], phones:[], genders:[], reports:[], suspended:null,
    profile:{name:me.name, campus:me.campus, since:iso(now), email:me.email, gender:me.gender, phone:me.phone, adult:true, emergencyName:c.name, emergencyPhone:c.phone, share:me.shareDefault, joins:me.joins, alerts:me.alerts, reminders:me.reminders, chats:me.chats},
    pools:all.map(p => ({at:iso(p.time), from:E(p)[0], to:E(p)[1], host:p.host === "me", cancelled:p.cancelled, joined:iso(p.joinedAt || now), share:!!p.shareMe, posted:p.created && iso(p.created), cab:p.cab, seats:cap(p), fare:p.fare, bags:p.bags, note:p.host === "me" ? p.note : "", stops:p.stops, trip:p.code, women:p.women})),
    messages:each((p, m) => ({at:iso(m.at), to:E(p)[1], ride:iso(p.time), text:m.text})),
    plans:all.filter(p => p.plan && p.plan.amounts.me != null).map(p => ({ride:iso(p.time), to:E(p)[1], total:p.plan.total, share:p.plan.amounts.me, mine:p.plan.by === "me", agreed:p.plan.accepted.indexOf("me") >= 0})),
    rides:demoRides().map(r => ({at:iso(r.time), from:r.from.name, to:r.to.name, cab:r.cab, riders:r.riders, fare:r.fare, host:r.host})), thanked:[], thanks:[], alerts:[],
    notices:state.notifs.map(n => ({at:iso(n.at), text:n.text})), blocks:state.blocked.map(id => ({name:nm(id), since:iso(now)}))};
}

/* ---------- deleting it ---------- */
function openDelete(){
  if (offline()){ toast("You can delete your account once you’re back online."); return; }
  const not = why => openDialog("Delete your account", '<p style="margin:0">'+why+'</p><div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>OK</button></div>');
  if (LIVE.on && state.isAdmin){ not("Travel Saathi is run from this account, so it can’t be deleted here."); return; }
  // the database has the same rule: nobody disappears in the middle of a ride
  const ride = myPools().filter(underway).sort((a, b) => b.time - a.time)[0];
  if (ride){ not("You’re on a ride with others right now, and they may still need the chat or your number. You can delete your account from "+fmt12(new Date(+ride.time + RIDE_TIME))+"."); return; }
  const soon = myPools().filter(p => !isDeparted(p)), hosted = soon.filter(p => p.host === "me"), n = hosted.length, seats = soon.length - n, others = hosted.some(p => p.members.length > 1);
  const unknown = LIVE.blank || LIVE.waitMine;   // my own board isn't here yet, so it's said in general
  const goes = text => '<li>'+ic("x",17)+'<span>'+text+'</span></li>';
  const mine = openDialog("Delete your account?",
    '<p style="margin:0">This can’t be undone. You can sign up again later, but you start from zero.</p><ul class="goes">'+
      goes("Your profile, phone number and emergency contact go at once")+
      (unknown ? goes("Pools you host are cancelled, and their riders get a notice")+goes("Your seat in other pools becomes free") : "")+
      (n ? goes((n === 1 ? "The pool you host is cancelled" : "The "+n+" pools you host are cancelled")+(others ? ", and "+(n === 1 ? "its" : "their")+" riders get a notice" : "")) : "")+
      (seats ? goes(seats === 1 ? "Your seat in another pool becomes free" : "Your seats in "+seats+" other pools become free") : "")+
      goes("Your messages, ride history and thanks go too")+'</ul>'+
    '<p class="hint">Past rides stay with your co-riders, without your name. <a href="#delete" data-close>What else stays, and why</a></p>'+
    '<form id="delForm" novalidate><div class="field"><label class="flabel" for="delWord">Type DELETE to go on</label><input class="inp" id="delWord" maxlength="20" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done"></div>'+
      '<p class="error" role="alert" hidden></p><div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Keep my account</button><button class="btn btn-danger" type="submit">Delete it</button></div></form>',
    b => $("#delForm", b).addEventListener("submit", e => {
      e.preventDefault(); const word = $("#delWord", b), btn = $('button[type="submit"]', e.target);
      if (word.value.trim().toUpperCase() !== "DELETE"){ fieldError(word, "Type the word DELETE here first."); return; }
      if (LIVE.on) liveDelete(mine, btn); else signOut(ACCOUNT_GONE);
    }));
}
const ACCOUNT_GONE = "Your account is deleted. Safe travels!";
