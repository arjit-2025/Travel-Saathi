/* Travel Saathi app checks, run by tools/test.py in a demo-mode copy of site/app.html in headless Edge or Chrome.
   Each scenario gets T (the app's insides, see HOOK_FUNCTIONS in tools/test.py), R (put results here: true = good) and helpers.
   Name every result so that true means "works": a false value or a thrown error fails the scenario.
   Never count on the computer being fast or slow enough: hold things back and release them in order (see shareClosedEarly), wait
   with h.until(() => …), and before measuring a place or a size with h.still().
   Every check starts right after a full minute (CLOCK in tools/test.py), so none passes in the middle of one: "in 38 min" stays what it is.
   They run on a phone-sized page (390 x 844); one whose name ends in "Laptop" gets 1280 x 800, and in "Narrow" runs twice, at
   320 x 640 and 360 x 670.
   To add a check for a new feature: add a scenario here, then run  tools\.venv\Scripts\python tools\test.py <name> */
(function(){
  const S = window.__SCENARIOS__ = window.__SCENARIOS__ || {};

  /* ---------- helpers ---------- */
  const signIn = (T, gender) => T.finishSignIn({name:"Test Student", email:"test.student@stu.upes.ac.in", campus:"bidholi", gender:gender || "other", phone:"+91 90000 00000"});
  const popOpen = () => { const el = document.getElementById("arisPop"); return !!(el && !el.hidden); };
  /* An open pool the signed-in student is in, with every seat taken. */
  const fullPool = (T, skip) => {
    const p = T.pools.find(x => !x.cancelled && !T.isDeparted(x) && x !== skip);
    p.members = ["me"].concat(p.members.filter(m => m !== "me"));
    while (T.free(p) > 0) p.members.push("zz" + p.members.length);
    return p;
  };

  /* ---------- every page opens without errors ---------- */
  S.pages = async (T, R, h) => {
    signIn(T);
    for (const v of ["explore", "find", "start", "rides", "board", "profile", "privacy", "terms", "contact", "delete", "install"]){
      T.go(v); await h.wait(250);
      const sec = document.querySelector('[data-view="' + v + '"]');
      R[v + "Shown"] = !!sec && !sec.hidden && T.state.view === v && sec.textContent.trim().length > 20;
    }
  };

  /* ---------- ARIS "Pool full!" and other pop-ups (v34) ---------- */
  S.wrapWaits = async (T, R, h) => {
    signIn(T); T.go("profile"); await h.wait(300);
    const p = fullPool(T);
    T.openWrap(T.wrapStats(T.demoRides())); await h.wait(200);
    T.celebrateFull(p); await h.wait(500);
    R.noPopWhileWrap = !popOpen(); R.waiting = T.arisWaiting === p.id; R.busyWithWrap = T.dialogBusy();
    T.closeWrap(); await h.wait(700);
    R.popAfterWrap = popOpen(); R.popPool = T.arisPopPool === p.id; R.waitingCleared = T.arisWaiting === null;
  };
  S.dialogWaits = async (T, R, h) => {
    signIn(T);
    const p = fullPool(T);
    T.openDialog("Test box", "<p>Hello</p>");
    T.celebrateFull(p); await h.wait(500);
    R.noPopWhileBox = !popOpen(); R.waiting = T.arisWaiting === p.id;
    T.closeDialog(); await h.wait(800);
    R.popAfterBox = popOpen();
    T.closeArisPop(); await h.wait(100);
    R.freeAfterClose = !T.dialogBusy();
  };
  S.queueSecond = async (T, R, h) => {
    signIn(T);
    const p = fullPool(T), q = fullPool(T, p);
    T.celebrateFull(p); await h.wait(100);
    T.celebrateFull(q); await h.wait(200);
    R.first = T.arisPopPool === p.id; R.secondWaiting = T.arisWaiting === q.id;
    T.closeArisPop(); await h.wait(700);
    R.secondShown = T.arisPopPool === q.id && popOpen();
  };
  S.routeAris = async (T, R, h) => {
    signIn(T);
    const p = fullPool(T);
    T.celebrateFull(p); await h.wait(200);
    R.shown = popOpen();
    T.state.boardPool = p.id; T.go("board"); await h.wait(400);
    R.keptOnOwnBoard = popOpen();
    T.go("explore"); await h.wait(400);
    R.closedOnOtherPage = !popOpen();
  };
  S.perStudent = async (T, R, h) => {
    signIn(T);
    T.LIVE.uid = "student-a"; T.fullSeen = null; T.fullSeenUid = null;
    T.checkNewlyFull();
    R.initA = T.fullSeenUid === "student-a";
    const p = fullPool(T);
    T.LIVE.uid = "student-b";
    T.checkNewlyFull(); await h.wait(200);
    R.noPopForB = !popOpen(); R.initB = T.fullSeenUid === "student-b";
    const q = fullPool(T, p);
    T.checkNewlyFull(); await h.wait(200);
    R.popForNewFill = popOpen() && T.arisPopPool === q.id;
    T.LIVE.uid = null;
  };

  /* ---------- Saathi Wrapped (v33, v34) ---------- */
  S.backClosesWrap = async (T, R, h) => {
    signIn(T); T.go("profile"); await h.wait(400);
    T.openWrap(T.wrapStats(T.demoRides())); await h.wait(300);
    R.marked = !!(history.state && history.state.tsWrap);
    history.back(); await h.wait(700);
    R.wrapGone = !document.getElementById("wrapView") && T.wrapState === null;
    R.stillOnProfile = location.hash === "#profile" && T.state.view === "profile";
    R.scrollBack = document.body.style.overflow === "";
  };
  S.xClosesWrap = async (T, R, h) => {
    signIn(T); T.go("profile"); await h.wait(400);
    T.openWrap(T.wrapStats(T.demoRides())); await h.wait(300);
    document.querySelector("[data-wrap-close]").click(); await h.wait(700);
    R.wrapGone = !document.getElementById("wrapView") && T.wrapState === null;
    R.stepTakenBack = !(history.state && history.state.tsWrap);
    R.stillOnProfile = location.hash === "#profile" && T.state.view === "profile";
    T.openWrap(T.wrapStats(T.demoRides())); await h.wait(300);
    R.reopened = !!document.getElementById("wrapView") && !!(history.state && history.state.tsWrap);
    document.getElementById("wrapView").dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})); await h.wait(700);
    R.escapeCloses = !document.getElementById("wrapView") && !(history.state && history.state.tsWrap) && location.hash === "#profile";
  };
  S.wrapCards = async (T, R, h) => {
    signIn(T); T.go("profile"); await h.wait(400);
    const s = T.wrapStats(T.demoRides());
    R.statsMade = !!s && s.rides > 0;
    T.openWrap(s); await h.wait(300);
    for (let i = 0; i < 3; i++){ T.wrapGo(1); await h.wait(150); }
    R.lastCard = T.wrapState && T.wrapState.i === 3 && !!document.querySelector(".wrap-card.w3");
    // the picture loads fonts, ARIS and the QR helper from the internet: allow up to 12 seconds
    for (let i = 0; i < 80 && T.wrapState && !T.wrapState.url && !T.wrapState.failed; i++) await h.wait(150);
    R.imageReady = !!(T.wrapState && T.wrapState.url);
    T.closeWrap(); await h.wait(300);
  };

  /* ---------- ride history loading (v34) ---------- */
  S.rides = async (T, R, h) => {
    const realFeatures = T.LIVE.features, oldSb = T.LIVE.sb;
    T.LIVE.on = true; T.LIVE.uid = "student-r";
    T.LIVE.features = Object.assign({}, realFeatures || {}, {rides:true});
    let calls = 0;
    const ride = {departs:"2026-11-21T02:30:00Z", from_name:"Jolly Grant Airport", to_name:"Bidholi", from_lat:30.19, from_lng:78.18, to_lat:30.41, to_lng:77.97, cab:"sedan", riders:4, fare:1200, host:false};
    try {
      T.LIVE.sb = {rpc: () => { calls++; return new Promise(r => setTimeout(() => r({data:[ride]}), 300)); }};
      T.ridesCache = {uid:null, at:0, list:null, busy:null};
      const both = await Promise.all([T.loadMyRides(), T.loadMyRides()]);
      R.oneRequest = calls === 1; R.sameList = both[0] === both[1] && Array.isArray(both[0]) && both[0].length === 1;
      T.ridesCache.at = 0;
      T.LIVE.sb = {rpc: () => { calls++; return Promise.resolve({error:{message:"network"}}); }};
      const after = await T.loadMyRides();
      R.keptLastList = after === both[0]; R.retried = calls === 2; R.notBusy = T.ridesCache.busy === null;
      T.LIVE.sb = {rpc: () => { calls++; throw new Error("offline"); }};
      T.ridesCache.at = 0;
      R.survivesThrow = (await T.loadMyRides()) === both[0];
    } finally {
      T.LIVE.sb = oldSb; T.LIVE.on = false; T.LIVE.uid = null; T.LIVE.features = realFeatures;
    }
  };

  /* ---------- links from the home page's search open Find with the route picked (v35) ---------- */
  S.homeLinks = async (T, R, h) => {
    const key = p => p ? p.key : null;
    const tomorrow = new Date(Date.now() + 86400000);
    const iso = tomorrow.getFullYear() + "-" + String(tomorrow.getMonth() + 1).padStart(2, "0") + "-" + String(tomorrow.getDate()).padStart(2, "0");
    location.hash = "find-bidholi-isbt-tomorrow"; await h.wait(300);
    R.opensFind = T.state.view === "find";
    R.routePicked = key(T.state.find.from) === "bidholi" && key(T.state.find.to) === "isbt";
    R.dayPicked = T.state.find.date === iso;
    R.cleanAddress = location.hash === "#find";
    location.hash = "explore"; await h.wait(200);
    location.hash = "find-any-airport"; await h.wait(300);
    R.anyStart = T.state.view === "find" && T.state.find.from === null && key(T.state.find.to) === "airport" && T.state.find.date === "";
    location.hash = "find-isbt-isbt"; await h.wait(300);
    R.sameEndsIgnored = key(T.state.find.from) === "isbt" && T.state.find.to === null;
    location.hash = "find-mars-isbt"; await h.wait(300);
    R.unknownGoesHome = T.state.view === "explore";
  };

  /* ---------- the story pictures draw at full size (v36) ---------- */
  S.storyPictures = async (T, R, h) => {
    signIn(T);
    const size = blob => new Promise(res => {
      if (!blob) return res(null);
      const i = new Image(); i.onload = () => res(i.width + "x" + i.height); i.onerror = () => res(null); i.src = URL.createObjectURL(blob);
    });
    const open = T.pools.filter(x => !x.cancelled && !T.isDeparted(x));
    R.poolPicture = (await size(await T.makeStory(open.find(x => !x.women)))) === "1080x1920";
    const women = open.find(x => x.women);
    R.womenPoolPicture = !women || (await size(await T.makeStory(women))) === "1080x1920";
    R.wrappedPicture = (await size(await T.makeWrapImage(T.wrapStats(T.demoRides())))) === "1080x1920";
  };

  /* ---------- in-between states found on 13 Dec 2026 (v39) ---------- */
  /* A story picture that is ready after its share box was closed is dropped, not kept in memory, also when another share
     box is open by then. Finished pictures wait in "ready" until the check hands them over, so a fast and a slow computer
     go through the same order. (Before, the check closed the box after 50 ms and counted on the picture not being done
     yet: a quick computer can have it by then, and the check failed on GitHub although the app was right.) */
  S.shareClosedEarly = async (T, R, h) => {
    signIn(T); T.go("explore"); await h.wait(300);
    const make = URL.createObjectURL, draw = HTMLCanvasElement.prototype.toBlob, ready = []; let made = 0;
    URL.createObjectURL = function(x){ made++; return make.call(URL, x); };
    HTMLCanvasElement.prototype.toBlob = function(done, type){ draw.call(this, b => ready.push(() => done(b)), type); };
    const drawn = async n => { for (let i = 0; i < 100 && ready.length < n; i++) await h.wait(100); };
    const handOver = async i => { ready[i](); await h.wait(50); };
    try {
      const share = () => document.querySelector('#exploreGrid [data-act="share"]'), picture = () => document.querySelector("#shThumb img");
      R.shareButton = !!share(); if (!share()) return;
      share().click(); R.boxOpened = document.getElementById("dlg").open;
      await drawn(1); T.closeDialog(); await handOver(0);
      R.closedBoxPictureDropped = made === 0;
      share().click(); await drawn(2); T.closeDialog();   // closed early again, and another box is open...
      share().click(); await drawn(3); await handOver(1);   // ...when the closed one's picture arrives
      R.notInAnotherBox = made === 0 && !picture();
      await handOver(2);
      R.openBoxGetsPicture = made === 1 && !!picture();
      T.closeDialog();
    } finally { URL.createObjectURL = make; HTMLCanvasElement.prototype.toBlob = draw; }
  };
  /* A refresh writes only what changed: every other card stays the very same element, and the keyboard keeps its place. */
  S.keepsStill = async (T, R, h) => {
    signIn(T); T.go("find"); await h.wait(300);
    const cards = () => Array.from(document.querySelectorAll("#findGrid .pcard")), before = cards(), join = '#findGrid [data-act="join"]';
    R.enoughCards = before.length >= 5;
    T.redraw(); T.redraw();
    R.nothingRedrawn = cards().length === before.length && cards().every((c, i) => c === before[i]);
    const btn = Array.from(document.querySelectorAll(join))[1], p = T.findPool(btn.dataset.id), i = before.indexOf(btn.closest(".pcard"));
    btn.focus(); p.fare = 4321; T.redraw();
    const after = cards();
    R.onlyTheChangedOne = after.length === before.length && after.every((c, k) => (c === before[k]) === (k !== i));
    R.newWords = /4,321/.test(after[i].textContent) && after[i].classList.contains("still");
    R.keyboardStays = document.activeElement !== btn && document.activeElement === after[i].querySelector('[data-act="join"]');
    const other = T.pools.find(x => x !== p && after.some(c => c.dataset.card === x.id)), gone = after.find(c => c.dataset.card === other.id);
    other.cancelled = true; T.redraw();
    R.onlyOneGoes = !gone.isConnected && after.filter(c => c !== gone).every(c => c.isConnected) && document.activeElement.isConnected && document.activeElement !== document.body;
    // the page's own parts: the bell, the tab bar, the filters
    const parts = () => [document.querySelector("#bellBtn svg"), document.querySelector('.tabbar a[href="#find"]'), document.querySelector('#fCab [data-cab="suv"]')], was = parts();
    T.redraw(); R.partsStay = parts().every((x, k) => x && x === was[k]);
  };

  /* ---------- the calmer look (v40) ---------- */
  /* Home does one job: Hello and your name, your next ride, and up to 4 pools you can still join. */
  S.homeOneJob = async (T, R, h) => {
    signIn(T); T.go("explore"); await h.wait(300);
    R.helloName = document.getElementById("greet").textContent === "Hello, Test";
    R.noGoingHomeBoard = !document.getElementById("rush") && !document.getElementById("routes") && !document.getElementById("exploreChips");
    const join = document.querySelector('#exploreGrid [data-act="join"]');
    R.joinButton = !!join; if (!join) return;
    const id = join.dataset.id;
    join.click(); await h.wait(300);
    document.getElementById("confirmJoin").click(); await h.wait(600);
    T.go("explore"); await h.wait(300);
    const cards = [...document.querySelectorAll("#exploreGrid .pcard")].filter(c => c.offsetParent !== null);  // on a phone: up to 4 show
    R.atMostFour = cards.length > 0 && cards.length <= 4;
    R.ownPoolNotRepeated = !document.querySelector('[data-card="' + id + '"]') && !!document.querySelector("#homeSide .next-ride");
    R.seeAllPools = !!document.querySelector('.see-all[href="#find"]');
  };
  /* The bell (v50): a notice opens its page when tapped and is marked as read. */
  S.bellClick = async (T, R, h) => {
    signIn(T); T.go("explore"); await h.wait(300);
    T.state.notifs.unshift({text:"Test notice", at:new Date(), read:false, view:"rides", pool:null});
    document.getElementById("bellBtn").click(); await h.wait(150);
    const item = document.querySelector("#bellMenu [data-n]");
    R.noticeListed = !!item && item.textContent.indexOf("Test notice") >= 0;
    if (!item) return;
    item.click(); await h.wait(300);
    R.opensItsPage = T.state.view === "rides" && document.getElementById("bellMenu").hidden;
    R.markedRead = T.state.notifs[0].read === true;
  };
  /* The bell's list, Saathi Wrapped and "Pool full!" close with Escape. While one of the last two covers the page, the keyboard can't
     get behind it; afterwards it's back where it was. */
  S.overlayKeyboard = async (T, R, h) => {
    const el = s => document.querySelector(s), esc = x => x.dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true})), at = () => document.activeElement;
    signIn(T); T.go("explore"); el("#bellBtn").click(); const open = !el("#bellMenu").hidden; esc(document.body); R.bell = open && el("#bellMenu").hidden && at() === el("#bellBtn");
    T.go("profile"); await h.until(() => el("[data-wrap-open]")); const card = el("[data-wrap-open]"); card.focus(); card.click();
    R.wrappedAlone = at() === el("#wrapView") && el("main").inert && el("#tabNav").inert && !el("#toasts").inert && !el("#dlg").inert && !el("#wrapView").inert;
    esc(el("#wrapView")); R.wrappedBack = !el("#wrapView") && !el("main").inert && at() === card;
    await h.wait(400); T.celebrateFull(T.pools.find(p => !T.isDeparted(p))); await h.until(() => at().matches("[data-aris-go]"));
    R.arisAlone = at().matches("[data-aris-go]") && el("main").inert; esc(at()); R.arisBack = el("#arisPop").hidden && !el("main").inert && at() === card;
  };
  /* "See them" on Start a pool shows every pool on that train, whatever was picked on Search before. */
  S.sameTrain = async (T, R, h) => {
    signIn(T); const p = T.pools.find(x => x.code && !T.isDeparted(x) && x.cab !== "suv"); R.sample = !!p; if (!p) return;
    Object.assign(T.state.find, {cab:"suv", women:false}); T.go("start"); await h.wait(100);
    const i = document.querySelector("#sTrip"); i.value = p.code; i.dispatchEvent(new Event("input", {bubbles:true}));
    document.querySelector('[data-act="seeCode"]').click(); await h.wait(200);
    R.listed = T.state.view === "find" && !!document.querySelector('#findGrid [data-id="' + p.id + '"]');
  };
  /* The admin page in the demo (v51): the Profile card, the six parts, and its buttons working on made-up examples. */
  S.adminDemo = async (T, R, h) => {
    signIn(T); T.go("profile"); await h.wait(300);
    const card = document.querySelector(".adm-entry");
    R.cardInProfile = !!card; if (!card) return;
    card.click(); await h.wait(500);
    R.opensAdmin = T.state.view === "admin" && !document.getElementById("admOnly").hidden;
    R.sixParts = document.querySelectorAll("#admGlance .stat").length === 4 && document.querySelectorAll("#admReportList .adm-report").length === 2 &&
      document.querySelectorAll("#admHealthList li").length === 6 && document.querySelectorAll("#admChart .adm-chart div").length === 8 &&
      !!document.querySelector("#admPopular .adm-bar") && document.querySelectorAll("#admStudentRows .adm-person").length > 3;
    R.saysExamples = !!document.querySelector(".adm-sample");
    const pool = document.querySelector("#admPoolRows .adm-pool");
    R.poolWithHostAndRiders = !!pool && !!pool.querySelector(".adm-riders li.host") && /Hosted by/.test(pool.textContent);
    document.querySelector('[data-adm="ptab"][data-v="past"]').click(); await h.wait(300);
    R.pastPools = /Left with|Cancelled/.test(document.getElementById("admPoolRows").textContent) && !!document.querySelector(".adm-keep");
    const q = document.getElementById("admStudentQ"); q.value = "Kabir"; q.dispatchEvent(new Event("input", {bubbles:true})); await h.wait(500);
    const rows = document.querySelectorAll("#admStudentRows .adm-person");
    R.studentSearch = rows.length === 1 && /Kabir/.test(rows[0].textContent);
    document.querySelector('[data-adm="status"][data-v="reviewed"]').click(); await h.wait(400);
    R.markReviewed = document.querySelectorAll("#admReportList .adm-report").length === 1;
    document.querySelector('[data-adm="ptab"][data-v="up"]').click(); await h.wait(300);
    const rm = document.querySelector('#admPoolRows [data-adm="remove"]'), id = rm && rm.dataset.id;
    if (rm){ rm.click(); await h.wait(200); document.getElementById("admRemoveGo").click(); await h.wait(400); }
    R.removePool = !!id && T.findPool(id).cancelled === true && !document.querySelector('#admPoolRows [data-id="'+id+'"]');
    // suspending someone takes them out of every pool still to come, as the box says (v55)
    const ahead = who => T.pools.filter(p => !T.isDeparted(p) && p.members.includes(who)), was = ahead("u6").length;
    document.querySelector('#admStudentRows [data-adm="suspend"][data-user="u6"]').click(); await h.wait(200);
    document.getElementById("admSuspendGo").click(); await h.wait(400);
    R.suspendEmptiesPools = was > 0 && ahead("u6").length === 0;
  };
  /* Only the site owner (v51): visitors and other students get "This page is for the site owner", no Admin card, and the
     page never asks the database for admin data. Before update 15 the app doesn't even ask whether you're an admin. */
  S.adminOwnerOnly = async (T, R, h) => {
    T.go("admin"); await h.wait(300);
    R.visitorSeesOwnerOnly = /This page is for the site owner/.test(document.getElementById("adminBody").textContent) && document.getElementById("admOnly").hidden;
    const asked = [];
    const sb = {rpc(fn){ asked.push(fn); return Promise.resolve({data:fn === "is_admin" ? false : null, error:null}); },
                from(){ const q = {select(){ return q; }, eq(){ return q; }, in(){ return q; }, order(){ return q; }, limit(){ return q; }, maybeSingle(){ return q; },
                        then(f, r){ return Promise.resolve({data:[], error:null}).then(f, r); }}; return q; }};
    T.LIVE.on = true; T.LIVE.uid = "student-1"; T.LIVE.sb = sb;
    signIn(T); await T.liveAdminCheck();
    R.studentIsNotAdmin = asked.join() === "is_admin" && T.state.isAdmin === false;
    T.go("profile"); await h.wait(300);
    R.noCardForStudent = !document.querySelector(".adm-entry");
    T.go("admin"); await h.wait(400);
    R.studentSeesOwnerOnly = /This page is for the site owner/.test(document.getElementById("adminBody").textContent);
    R.noAdminCalls = !asked.some(fn => /^admin_/.test(fn));
    R.asked = asked.join(", ");
  };
  /* The live admin page (v51) with a pretend database: what it shows, that students' words are shown as text, and that
     each button calls the right database function. */
  S.adminLive = async (T, R, h) => {
    const now = Date.now(), iso = ms => new Date(now + ms).toISOString(), calls = [];
    const data = {
      is_admin:true,
      admin_overview:{students:120, studentsNew:7, poolsPosted:12, poolsOpen:3, shared:5, riders:14, reportsNew:1, oldestReport:iso(-7200000),
        weeks:[0,1,2,3,4,5,6,7].map(i => ({week:new Date(now - (7 - i)*7*86400000).toISOString().slice(0, 10), shared:i})),
        routesTotal:10, routes:[{from:"Bidholi campus", to:"ISBT Dehradun", pools:6}], busy:[{dow:5, hour:16, pools:4}],
        health:{emailsToday:3, emailsFailed:0, pushToday:2, pushFailed:0, devices:9, cleanupAt:iso(-3600000), unfinished:1, version:22}},
      admin_reports:[{id:7, created_at:iso(-7200000), status:"new", reason:"Didn’t show up", details:"<b>We</b> waited", note:null, about:"s-1",
        about_name:"Kabir <N>", about_suspended:false, reporter:"s-2", reporter_name:"Riya S.", pool:"p-1", from_name:"Bidholi campus", to_name:"ISBT Dehradun",
        departs_at:iso(-3600000), nth:2}],
      admin_pools:[{id:"p-1", departs_at:iso(86400000), created_at:iso(-86400000), from_name:"Bidholi campus", to_name:"ISBT Dehradun", seats:4,
        riders_count:2, women_only:false, cancelled:false, archived:false, host:"s-2", reports:0,
        riders:[{id:"s-2", name:"Riya S.", joined:iso(-86400000), host:true}, {id:"s-1", name:"Kabir N.", joined:iso(-3600000), host:false}]}],
      admin_students:[{id:"s-1", name:"Kabir N.", campus:"bidholi", created_at:iso(-20*86400000), pools:3, hosted:0, reports:2, blocked_by:1, gender_changes:2, gender_changed_at:"2026-12-12T08:00:00Z", suspended_since:null}],
      admin_email:"someone@stu.upes.ac.in"
    };
    T.LIVE.on = true; T.LIVE.uid = "owner-1"; T.LIVE.features = {version:21, admin:true, safety:true, moveEmails:true, chatPush:true};
    T.LIVE.sb = {rpc(fn, args){ calls.push([fn, args]); return Promise.resolve({data:fn in data ? data[fn] : null, error:null}); },
                 from(){ const q = {select(){ return q; }, eq(){ return q; }, in(){ return q; }, order(){ return q; }, limit(){ return q; }, maybeSingle(){ return q; },
                         then(f, r){ return Promise.resolve({data:[], error:null}).then(f, r); }}; return q; }};
    signIn(T); await T.liveAdminCheck();
    T.go("admin"); await h.wait(600);
    const body = document.getElementById("adminBody");
    R.numbers = document.querySelector("#admGlance .stat b").textContent === "120" && /1 open|3 open/.test(document.getElementById("admGlance").textContent);
    const rep = document.querySelector("#admReportList .adm-report");
    R.wordsShownAsText = !!rep && /Kabir <N>/.test(rep.textContent) && /<b>We<\/b> waited/.test(rep.textContent) && !rep.querySelector("blockquote b");
    R.repeatReport = !!rep && /2nd report in 30 days about Kabir/.test(rep.textContent);
    const riders = [...document.querySelectorAll("#admPoolRows .adm-riders li")].map(li => li.textContent);
    R.hostThenRiders = riders.length === 2 && /Riya S\..*host/.test(riders[0]) && /Kabir N\..*joined/.test(riders[1]);
    R.health = !document.querySelector("#admHealthList .adm-dot.warn, #admHealthList .adm-dot.bad") && document.querySelectorAll("#admHealthList .adm-dot.ok").length >= 5;
    R.oneLineSaysIt = /everything works/.test(document.getElementById("admOk").textContent);
// v57, and next to the report the way to write to both
    const mails = [...rep.querySelectorAll('[data-adm="email"]')]; R.bothEmails = mails.map(b => b.dataset.user).sort().join() === "s-1,s-2"; mails.find(b => b.dataset.user === "s-2").click(); await h.wait(100);
    R.writesToTheReporter = calls.some(c => c[0] === "admin_email" && c[1].p_user === "s-2"); T.closeDialog();
    rep.querySelector('[data-adm="status"][data-v="reviewed"]').click(); await h.wait(300);
    R.markReviewedCalls = calls.some(c => c[0] === "admin_set_report" && c[1].p_id === 7 && c[1].p_status === "reviewed" && c[1].p_note === null);
    document.querySelector('#admPoolRows [data-adm="remove"]').click(); await h.wait(200);
    document.getElementById("admRemoveWhy").value = "Fake pool"; document.getElementById("admRemoveGo").click(); await h.wait(300);
    R.removeCalls = calls.some(c => c[0] === "admin_remove_pool" && c[1].p_pool === "p-1" && c[1].p_reason === "Fake pool");
    R.genderChanges = /gender changed twice, last 12 Dec/.test(document.getElementById("admStudentRows").textContent);   // v55
    document.querySelector('#admStudentRows [data-adm="suspend"]').click(); await h.wait(200);
    R.suspendSaysWhatHappens = /upcoming pools are cancelled and they leave the ones they joined/.test(document.getElementById("dlgBody").textContent);
    document.getElementById("admSuspendGo").click(); await h.wait(300);
    R.suspendCalls = calls.some(c => c[0] === "admin_suspend" && c[1].p_user === "s-1" && c[1].p_on === true);
    R.noChatOrPhone = !calls.some(c => /message|phone|contact/i.test(c[0])) && !/\+91/.test(body.textContent);
    // update 20 is there, but not yet the function that goes with it
    const F = T.LIVE.features, remind = () => document.getElementById("prRemind").closest("label").textContent, without = async flag => { T.LIVE.features = Object.assign({}, F, {[flag]:false}); T.go("profile"); await h.wait(60); T.go("admin"); }, says = (top, row) => h.until(() => top.test(document.getElementById("admOk").textContent) && row.test(document.getElementById("admHealthList").textContent));
    T.go("profile"); await h.wait(60); R.movedToo = remind() === "Email me a reminder before my trips, and when one is cancelled or moved";
    await without("moveEmails"); R.oldEmailFunction = await says(/Needs a look: Emails$/, /newest send-emails\.ts/); T.go("profile"); T.redraw(); await h.wait(60);
    await without("chatPush"); R.oldPushFunction = await says(/Needs a look: Phone notifications$/, /newest send-push\.ts/);
  };
  /* The admin page and accounts that were deleted (update 22): the site owner still sees whom a report is about, or who of that ride has gone since, can write
     to them and suspend them for the case that they come back. A pool whose host has gone keeps its riders in the list. */
  S.adminGone = async (T, R, h) => {
    const iso = d => new Date(Date.now() + d * 86400000).toISOString(), calls = [], report = (id, more) => Object.assign({id:id, created_at:iso(-0.1), status:"new", reason:"Unsafe driving", details:null, note:null, about:null, about_name:null, about_gone:false, about_suspended:false, pool_gone:[], reporter:"s-2", reporter_name:"Riya S.", pool:"p-1", from_name:"Bidholi campus", to_name:"ISBT Dehradun", departs_at:iso(-0.2), nth:1}, more);
    const data = {is_admin:true, admin_email:"someone@stu.upes.ac.in", admin_students:[], admin_overview:{students:3, health:{version:22, cleanupAt:iso(-0.1)}},
      admin_reports:[report(1, {about:"g-1", about_name:"Dev <P>", about_gone:true, reporter:null, reporter_name:null}), report(2, {reason:"Overcharging (deleted account)", pool_gone:[{id:"g-1", name:"Dev P.", suspended:false}, {id:"g-2", name:"Ira M.", suspended:true}]})],
      admin_pools:[{id:"p-1", departs_at:iso(1), created_at:iso(-1), from_name:"Bidholi campus", to_name:"ISBT Dehradun", seats:4, riders_count:2, host:null, reports:0, riders:[{id:"g-1", name:"Dev P.", joined:iso(-1), host:true, gone:true}, {id:"s-1", name:"Kabir N.", joined:iso(-1), host:false}]},
        {id:"p-2", departs_at:iso(2), created_at:iso(-1), from_name:"ISBT Dehradun", to_name:"Bidholi campus", seats:4, riders_count:2, host:null, reports:0, riders:[{id:"s-1", name:"Kabir N.", joined:iso(-1), host:false}, {id:"s-2", name:"Riya S.", joined:iso(-1), host:false}]}]};
    T.LIVE.on = true; T.LIVE.uid = "owner-1"; T.LIVE.features = {version:22, admin:true, safety:true, yourData:true}; T.LIVE.sb = {rpc(fn, args){ calls.push([fn, args]); return Promise.resolve({data:fn in data ? data[fn] : null, error:null}); }};
    signIn(T); await T.liveAdminCheck(); T.go("admin"); const cards = () => all("#admReportList .adm-report"), words = e => e.textContent.replace(/\s+/g, " "); await h.until(() => cards().length === 2 && all("#admPoolRows .adm-pool").length === 2);
    const [about, nobody] = cards(); R.about = /About Dev <P> Account deleted/.test(words(about)) && !about.querySelector("p p"); R.reporterGone = /Reported by a student who has deleted their account/.test(words(about)) && about.querySelectorAll('[data-adm="email"]').length === 1;
    R.whoItCanBe = /About the pool/.test(words(nobody)) && /Deleted their account since: Dev P\. and Ira M\. Suspended/.test(words(nobody)); R.bothInReach = Array.from(nobody.querySelectorAll('[data-adm="suspend"]')).map(b => b.dataset.user + b.dataset.v).join() === "g-1on,g-2off" && Array.from(nobody.querySelectorAll('[data-adm="email"]')).map(b => b.dataset.user).join() === "s-2,g-1,g-2";
    const [host, none] = all("#admPoolRows .adm-pool").map(words); R.hostKnown = /Hosted by Dev P\./.test(host) && /Dev P\. host, account deleted/.test(host); R.hostNotGuessed = /Hosted by a deleted account/.test(none) && !/ host/.test(none.split("Hosted by")[1]);
    about.querySelector('[data-adm="suspend"]').click(); await h.until(() => one("#dlg").open); R.saysWhatItMeans = /has deleted that account\. If they sign up again with the same email, the new account is suspended from the start\./.test(one("#dlgBody").textContent); one("#admSuspendGo").click(); R.asksForIt = await h.until(() => calls.some(c => c[0] === "admin_suspend" && c[1].p_user === "g-1" && c[1].p_on === true)); R.says = await h.until(() => /stays suspended when they come back/.test(one("#toasts").textContent));
    R.fits = document.documentElement.scrollWidth <= innerWidth && !window.__readable(one("#adminBody")).length;
  };
  /* Search: Today and Tomorrow are chips; tapping one again goes back to any day. No route map, no Search button. */
  S.findDays = async (T, R, h) => {
    T.go("find"); await h.wait(300);
    const today = document.querySelector('.date-chips [data-d="0"]');
    today.click(); await h.wait(100);
    R.todayPicked = !!T.state.find.date && today.getAttribute("aria-pressed") === "true";
    today.click(); await h.wait(100);
    R.tapAgainClears = T.state.find.date === "" && today.getAttribute("aria-pressed") === "false";
    R.compact = !document.getElementById("routeViz") && !document.getElementById("fSearch");
  };
  /* The date box (v48): phones show an empty date box as blank, so the box shows our own words ("Pick a date", then
     "Sun, 20 Dec" with a ×), and the real date box lies invisible on top of it, so a tap anywhere opens the calendar. */
  S.findDateBox = async (T, R, h) => {
    T.go("find"); await h.wait(300);
    const pick = document.getElementById("fDatePick"), txt = document.getElementById("fDateTxt"),
          inp = document.getElementById("fDate"), clr = document.getElementById("fDateClear");
    const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const centre = el => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); };
    R.saysPickADate = txt.textContent === "Pick a date" && txt.offsetWidth > 0 && !pick.classList.contains("on") && clr.hidden;
    R.calendarIcon = !!pick.querySelector(":scope > svg.ic");
    const r = pick.getBoundingClientRect(), ri = inp.getBoundingClientRect();
    R.realBoxCoversIt = Math.abs(r.left - ri.left) < 2 && Math.abs(r.right - ri.right) < 2 && Math.abs(r.top - ri.top) < 2 &&
                        Math.abs(r.bottom - ri.bottom) < 2 && getComputedStyle(inp).opacity === "0";
    R.tapReachesIt = centre(pick) === inp;
    R.noPastDays = inp.min === iso(new Date());
    const day = new Date(Date.now() + 5 * 86400000);
    inp.value = iso(day); inp.dispatchEvent(new Event("change", {bubbles: true})); await h.wait(150);
    R.showsTheDay = T.state.find.date === iso(day) && pick.classList.contains("on") && !clr.hidden &&
                    txt.textContent === day.toLocaleDateString("en-IN", {weekday: "short", day: "numeric", month: "short"});
    const today = document.querySelector('.date-chips [data-d="0"]').getBoundingClientRect(), pr = pick.getBoundingClientRect();
    R.oneLineOnPhone = Math.abs(pr.top - today.top) < 2 && pr.right <= document.documentElement.clientWidth;
    R.crossOnTop = !!centre(clr) && centre(clr).closest("#fDateClear") === clr;
    clr.click(); await h.wait(150);
    R.crossClears = T.state.find.date === "" && inp.value === "" && txt.textContent === "Pick a date" && !pick.classList.contains("on") && clr.hidden;
    document.querySelector('.date-chips [data-d="1"]').click(); await h.wait(150);
    R.tomorrowOnItsChip = inp.value === T.state.find.date && T.state.find.date !== "" && txt.textContent === "Pick a date" && !pick.classList.contains("on");
  };
  /* Profile > Appearance picks Phone, Light or Dark directly. */
  S.themeInProfile = async (T, R, h) => {
    signIn(T); T.state.profileTab = "prefs"; T.go("profile"); await h.wait(300);
    const dark = document.querySelector('[data-theme-set="dark"]');
    R.inProfile = !!dark; if (!dark) return;
    dark.click(); await h.wait(100);
    R.darkOn = document.documentElement.getAttribute("data-theme") === "dark" && dark.getAttribute("aria-pressed") === "true";
    document.querySelector('[data-theme-set="auto"]').click(); await h.wait(100);
    R.backToPhone = !document.documentElement.hasAttribute("data-theme");
  };
  /* The top-bar button is back (v42): one tap cycles Phone → Light → Dark, and Profile shows the same choice. */
  S.themeButton = async (T, R, h) => {
    const b = document.getElementById("themeBtn");
    R.buttonInTopBar = !!b && !!b.closest(".topbar"); if (!b) return;
    signIn(T); T.state.profileTab = "prefs"; T.go("profile"); await h.wait(300);
    document.querySelector('[data-theme-set="auto"]').click(); await h.wait(100);
    b.click(); await h.wait(100);
    R.light = document.documentElement.getAttribute("data-theme") === "light" && document.querySelector('[data-theme-set="light"]').getAttribute("aria-pressed") === "true";
    b.click(); await h.wait(100);
    R.dark = document.documentElement.getAttribute("data-theme") === "dark" && /dark/.test(b.getAttribute("aria-label"));
    b.click(); await h.wait(100);
    R.backToPhone = !document.documentElement.hasAttribute("data-theme") && /phone/.test(b.getAttribute("aria-label"));
  };
  /* Signed out (v44, as the live site since update 14): pool cards show no host name, exact address or train or flight
     number, and searching by train number asks you to sign in. After signing in, all of it is back. */
  S.visitorDetails = async (T, R, h) => {
    const p = T.pools.find(x => x.code === "12017");
    R.demoPoolWithTrain = !!p; if (!p) return;
    const card = () => { const d = document.createElement("div"); d.innerHTML = T.poolCard(p); return d; };
    let c = card();
    R.noTrainSignedOut = !c.querySelector(".arrival");
    R.noHostNameSignedOut = c.querySelector(".host").textContent === "Hosted by a UPES student";
    R.noAddressSignedOut = Array.from(c.querySelectorAll(".rt-place")).every(el => el.title === el.textContent);
    T.go("find"); await h.wait(300);
    const fc = document.getElementById("fCode");
    fc.value = "1201"; fc.dispatchEvent(new Event("input", {bubbles:true})); await h.wait(150);
    R.trainSearchAsksToSignIn = !!document.querySelector('#findGrid [data-act="signin"]') && !document.querySelector("#findGrid .pcard");
    signIn(T); await h.wait(300);
    c = card();
    R.trainAfterSignIn = !!c.querySelector(".arrival");
    R.hostNameAfterSignIn = !!c.querySelector(".host b");
    R.trainSearchWorksAfterSignIn = !!document.querySelector('#findGrid [data-card="' + p.id + '"]') && !document.querySelector('#findGrid [data-act="signin"]');
  };
  /* Loading the live board signed out after update 14, with a pretend server: the app reads visitor_pools(), whose rows
     have no host, address, note or train number, and draws them. Visitors never try the pools table, even without the
     list of database updates (v50: the code for older databases is gone). */
  S.visitorLoad = async (T, R, h) => {
    const row = {id:"00000000-0000-4000-8000-000000000001", direction:"out", campus:"bidholi", hub:"isbt",
      departs_at:new Date(Date.now() + 3*3600000).toISOString(), cab:"sedan", seats:4, fare:600, bags:"one", stops:[],
      women_only:false, members_count:2, created_at:new Date().toISOString(),
      from_name:"UPES Bidholi", from_lat:30.42, from_lng:77.97, to_name:"ISBT Dehradun", to_lat:30.29, to_lng:78.0};
    const asked = [];
    const server = installed => ({
      rpc(fn){ asked.push(fn);
        if (fn === "db_features") return Promise.resolve({data:{version:14, visitorPools:true}, error:null});
        return Promise.resolve(fn === "visitor_pools" && installed() ? {data:[Object.assign({}, row)], error:null} : {data:null, error:{message:"not found"}, status:404}); },
      from(){ asked.push("table"); const q = {select(){ return q; }, eq(){ return q; }, gte(){ return q; },
        order(){ return Promise.resolve({data:null, error:{message:"permission denied for table pools", code:"42501"}, status:401}); }}; return q; }
    });
    T.LIVE.sb = server(() => true); T.LIVE.features = {version:14, visitorPools:true};
    await T.liveLoad();
    const p = T.findPool(row.id);
    R.readVisitorList = asked.join() === "visitor_pools";
    R.poolOnBoard = !!p;
    R.standInHost = !!p && p.host === "host-" + row.id && p.members.length === 2 && !p.code && !p.note && p.from.addr === "";
    const d = document.createElement("div"); if (p) d.innerHTML = T.poolCard(p);
    R.cardDrawn = !!d.querySelector(".host") && d.querySelector(".host").textContent === "Hosted by a UPES student";
    asked.length = 0; T.LIVE.features = null;
    await T.liveLoad();
    R.neverReadsTable = asked.join() === "visitor_pools" && !!T.findPool(row.id);
  };
  /* The bot check at sign-in (v45), with a pretend Cloudflare and a pretend server: it starts when the sign-in box
     opens, every code request carries a fresh token, a check that never finishes stops the request with a plain
     message, closing the box stops the check, and with no site key nothing changes. */
  S.botCheck = async (T, R, h) => {
    let n = 0, opts = null, resets = 0, removed = 0, mode = "pass";
    window.turnstile = {
      render(el, o){ opts = o; n++; if (mode === "pass") setTimeout(() => o.callback("tok-" + n), 20); return "w" + n; },
      reset(){ resets++; if (mode === "pass") setTimeout(() => opts.callback("tok-r" + resets), 20); },
      remove(){ removed++; }
    };
    const sent = [];
    T.LIVE.sb = {auth:{signInWithOtp:a => { sent.push(a); return Promise.resolve({data:{}, error:null}); }}};
    T.LIVE.on = true; T.TURNSTILE_SITE_KEY = "1x00000000000000000000BB";  // Cloudflare's public test key
    document.getElementById("signInTop").click(); await h.wait(150);
    R.checkStartsWithBox = document.getElementById("dlgSignin").open && n === 1 && opts.appearance === "interaction-only";
    await T.liveSendCode("test.student@stu.upes.ac.in");
    R.tokenSent = sent.length === 1 && sent[0].options.captchaToken === "tok-1" && sent[0].options.shouldCreateUser === true;
    R.freshCheckAfterUse = resets === 1;
    await h.wait(80);
    await T.liveSendCode("test.student@stu.upes.ac.in", document.getElementById("siCodeErr"));
    R.newTokenForNewCode = sent.length === 2 && sent[1].options.captchaToken === "tok-r1";
    await h.wait(80);
    mode = "stuck"; T.BOT.wait = 150; T.BOT.token = "";
    await T.liveSendCode("test.student@stu.upes.ac.in");
    const er = document.getElementById("siEmailErr");
    R.noRequestWithoutToken = sent.length === 2 && !er.hidden && /person/.test(er.textContent);
    R.buttonWordsBack = document.querySelector('#siEmailForm button[type="submit"]').textContent === "Send code";
    document.getElementById("dlgSignin").close(); await h.wait(50);
    R.stopsWhenBoxCloses = removed === 1 && T.BOT.id === null;
    T.TURNSTILE_SITE_KEY = "";
    await T.liveSendCode("test.student@stu.upes.ac.in");
    R.offWithoutKey = sent.length === 3 && !("captchaToken" in sent[2].options);
  };

  /* ---------- thanks after a ride (v52), with a heart (v66) ---------- */
  /* The page goes out of sight, as when the phone is put away, and comes back. */
  const putAway = () => [true, false].forEach(away => { Object.defineProperty(document, "hidden", {value:away, configurable:true}); document.dispatchEvent(new Event("visibilitychange")); });
  /* The demo: the finished ride in My rides > History has a heart beside every co-rider, the host too. One tap fills it, without a
     box, and a second one takes it back; what stays goes out once. Then a co-rider thanks you, too (the demo's made-up notice: a
     heart in the bell, opens Profile), and Profile counts it. The same hearts stand above that ride's chat, until everyone has one
     and the chat is opened again. Upcoming pools and rides over a week old have none; the join box shows how often a host was
     thanked, only to signed-in students. */
  S.thanksDemo = async (T, R, h) => {
    signIn(T); T.HEARTS.wait = 1e7;   // nothing goes out by itself: the check says when
    const past = T.pools.find(p => T.isMember(p) && T.isDeparted(p) && !p.cancelled), others = past.members.filter(m => m !== "me"), who = others.find(m => m !== past.host), key = past.id + ":" + who;
    const rides = "#ridesList .thx ", chat = "#sbThanks .thx ", heart = (where, m) => one(where + '[data-thank="' + m + '"]'), toasts = () => one("#toasts").textContent, mine = () => T.state.thanks.mine;
    const full = b => b.getAttribute("aria-pressed") === "true" && getComputedStyle(b.querySelector(".ic")).fill !== "none", empty = b => b.getAttribute("aria-pressed") === "false" && getComputedStyle(b.querySelector(".ic")).fill === "none";
    const open = async (v, there) => { T.go(v); await h.until(() => T.state.view === v && there()); await h.wait(20); };
    T.state.ridesTab = "history"; await open("rides", () => !!heart(rides, who)); one("#toasts").textContent = "";
    const card = one(rides), list = Array.from(card.querySelectorAll(".heart"));
    R.oneForEveryCoRider = list.map(b => b.dataset.thank).join() === others.join() && others.indexOf(past.host) >= 0 && list.every(empty);
    R.heartsNotWords = list.every(b => !/thank/i.test(b.textContent) && /^Thank \S/.test(b.getAttribute("aria-label")));
    heart(rides, who).focus(); heart(rides, who).click(); R.oneTapFillsIt = full(heart(rides, who)) && list.filter(full).length === 1 && !one("#dlg").open && !toasts() && !T.state.thanks.demoBack;
    heart(rides, who).click(); R.aDoubleTapIsOne = full(heart(rides, who));
    T.redraw(); R.keyboardStays = full(heart(rides, who)) && document.activeElement === heart(rides, who);
    for (const theme of ["light", "dark"]){
      document.documentElement.setAttribute("data-theme", theme); await h.wait(100); await h.still();   // colours fade over: measure after
      const faint = window.__readable(one(rides));
      R[theme + "Readable"] = faint.length === 0;
      if (faint.length) R[theme + "Faint"] = faint.slice(0, 4).join(" | ");
    }
    document.documentElement.removeAttribute("data-theme"); await h.still();
    mine()[key].at -= 1000; heart(rides, who).click(); R.aSecondTapTakesItBack = empty(heart(rides, who)) && !mine()[key]; putAway(); R.thenNothingGoes = !T.state.thanks.demoBack;
    heart(rides, who).click(); putAway(); R.goesOutOnce = T.state.thanks.demoBack && full(heart(rides, who));
    mine()[key].at -= 1000; heart(rides, who).click(); R.stays = full(heart(rides, who)) && toasts() === T.users[who].name.split(" ")[0] + " already has your thanks.";
    R.thankedBack = await h.until(() => T.state.notifs.some(n => n.kind === "thanks" && /^\S+ \S+ thanked you for the ride to [^:]+\.$/.test(n.text)), 9000);
    document.getElementById("bellBtn").click(); await h.wait(200);
    const item = document.querySelector("#bellMenu [data-n]");
    R.heartInBell = !!item && item.innerHTML.indexOf("M20.8 4.6") >= 0;
    if (item) item.click();
    R.opensProfile = await h.until(() => T.state.view === "profile" && !!one(".thx-me"));
    R.profileCounts = one(".thx-me .thx-big").textContent === "1" && one(".thx-me small").textContent === "Thanks from co-riders";
    T.state.boardPool = past.id; T.state.boardTab = "chat"; await open("board", () => !!heart(chat, who)); await h.font(); await h.still();
    R.aboveTheChat = one(chat).offsetHeight < 60 && all(chat + ".heart").length === others.length && all(chat + ".heart").filter(full).length === 1 && full(heart(chat, who));
    others.filter(m => m !== who).forEach(m => heart(chat, m).click()); T.redraw(); R.staysWhileYouAreThere = !!one(chat) && all(chat + ".heart").every(full);
    putAway(); T.redraw(); R.alsoOnceTheyAreOut = !!one(chat);
    await open("rides", () => !!one(rides)); R.allFullOnTheRide = others.every(m => full(one('#ridesList [data-pool="' + past.id + '"][data-thank="' + m + '"]'))); await open("board", () => !!one("#chatLog")); R.goneTheNextTime = !one(chat);
    const soon = T.pools.find(p => !T.isDeparted(p));
    R.noneBeforeLeaving = T.thanksStrip(Object.assign({}, soon, {members:["me"].concat(soon.members)})) === "";
    R.noneAfterAWeek = T.thanksStrip(Object.assign({}, past, {time:new Date(Date.now() - 8*86400000)})) === "";
    T.state.blocked.push(past.host);
    const strip = document.createElement("div"); strip.innerHTML = T.thanksStrip(past);
    R.blockedLeftOut = !strip.querySelector('[data-thank="' + past.host + '"]') && strip.querySelectorAll(".heart").length === others.length - 1;
    T.state.blocked.pop();
    const jp = T.pools.find(p => !T.isDeparted(p) && !T.isMember(p) && !p.women && T.free(p) > 0 && T.thanksLine(p.host)), dlg = document.getElementById("dlg");
    if (jp) T.joinPool(jp);
    await h.wait(300);
    R.joinBoxLine = !!jp && dlg.open && /Thanked \d+ times? by co-riders/.test(dlg.querySelector(".thx-host") ? dlg.querySelector(".thx-host").textContent : "");
    T.closeDialog();
    const keep = T.me; T.me = null;
    R.noneForVisitors = !!jp && T.thanksLine(jp.host) === "";
    T.me = keep;
  };
  /* On small phones: above the chat three co-riders fit in one line beside the words at 360 px, a full SUV takes two rows. A name
     that's too long is cut, never its heart. */
  S.thanksNarrow = async (T, R, h) => {
    signIn(T); const p = T.pools.find(x => T.isMember(x) && T.isDeparted(x) && !x.cancelled && x.members.length === 4), others = p.members.filter(m => m !== "me"), wide = innerWidth >= 360;
    T.users[others[0]].name = "Venkatanarasimharajuvaripetachandrashekhar R."; T.users[others[1]].name = "Chandrashekhar V.";
    const inside = where => { const box = one(where).getBoundingClientRect(); return all(where + " .heart").every(b => { const r = b.getBoundingClientRect(), i = b.querySelector(".ic").getBoundingClientRect(); return r.height >= 40 && r.width >= 40 && r.right <= box.right - 4 && i.width >= 19 && i.right <= r.right - 4; }); };
    T.state.ridesTab = "history"; T.go("rides"); await h.until(() => !!one("#ridesList .thx")); await h.font(); await h.still(); R.onTheRide = inside("#ridesList .thx") && one('#ridesList [data-thank="' + others[2] + '"] span:not(.avatar)').offsetWidth > 20;
    const high = async () => { T.state.boardPool = p.id; T.state.boardTab = "chat"; T.go("board"); T.redraw(); await h.until(() => T.state.view === "board" && !!one("#sbThanks .thx")); await h.still(); return one("#sbThanks .thx").offsetHeight; };
    const three = await high(); R.aboveTheChat = inside("#sbThanks .thx") && three < (wide ? 60 : 90);
    p.cab = "suv"; p.members = p.members.concat(Object.keys(T.users).filter(u => u !== "me" && p.members.indexOf(u) < 0).slice(0, 2)); const five = await high(); R.aFullSuv = all("#sbThanks .heart").length === 5 && inside("#sbThanks .thx") && five < 112;
    if (!R.aboveTheChat || !R.aFullSuv) R.high = three + ", " + five;
  };
  /* Thanks on the live site (v52), with a pretend database: the numbers load at most once a minute, unless a new thanks notice came
     in. Who has a heart already comes from the database, Profile and the join box show the numbers, thank_rider is called with whom
     and for which ride, a refusal comes back in its own words, and a thanks notice opens Profile. */
  S.thanksLive = async (T, R, h) => {
    const calls = [], thanksCalls = () => calls.filter(c => /thank/.test(c[0]));
    const data = {my_thanks:{count:3, kinds:{fair:2, on_time:1}, sent:[{pool:"p-9", to:"s-2"}]}, thanks_counts:{"s-2":5}};
    let refuse = false;
    const rpc = (fn, args) => { calls.push([fn, args]);
      if (refuse && fn === "thank_rider") return Promise.resolve({data:null, error:{code:"P0001", message:"Thanks can only be sent in the first 7 days after a ride."}});
      return Promise.resolve({data:fn in data ? data[fn] : null, error:null}); };
    T.LIVE.on = true; T.LIVE.uid = "student-1";
    T.LIVE.sb = {rpc:rpc};
    signIn(T);
    const past = T.pools.find(p => T.isMember(p) && T.isDeparted(p) && !p.cancelled);
    await T.liveThanksLoad(["s-2"], true);
    R.loads = thanksCalls().map(c => c[0]).join() === "my_thanks,thanks_counts" && JSON.stringify(thanksCalls()[1][1]) === JSON.stringify({p_users:["s-2"]});
    R.counted = T.state.thanks.count === 3 && T.state.thanks.counts["s-2"] === 5 && T.state.thanks.sent["p-9:s-2"] === true;
    await T.liveThanksLoad(["s-2"]);
    R.onceAMinute = thanksCalls().length === 2;
    T.go("profile"); await h.wait(300);
    const mine = document.querySelector(".thx-me");
    R.profileCard = !!mine && mine.querySelector(".thx-big").textContent === "3" && /Thanks from co-riders$/.test(mine.textContent);
    R.joinLine = /Thanked 5 times by co-riders/.test(T.thanksLine("s-2"));
    R.canThankNow = T.canThank(past);
    const ride = Object.assign({}, past, {id:"p-9", host:"s-2", members:["s-2", "me", "s-3"]});
    const d = document.createElement("div"); d.innerHTML = T.thanksStrip(ride);
    R.heartsFromDatabase = Array.from(d.querySelectorAll(".heart")).map(b => b.dataset.thank + " " + b.getAttribute("aria-pressed")).join() === "s-2 true,s-3 false";
    T.go("privacy"); await h.wait(200);
    R.policyMentions = /Thanks after a ride/.test(document.getElementById("privacyBody").textContent);
    calls.length = 0;
    R.sendCalls = (await T.liveThank(ride, "s-3")) === "" && calls.length === 1 && calls[0][0] === "thank_rider" &&
      JSON.stringify(calls[0][1]) === JSON.stringify({p_pool:"p-9", p_to:"s-3", p_kinds:[]});
    refuse = true;
    R.refusalInItsWords = (await T.liveThank(ride, "s-3")) === "Thanks can only be sent in the first 7 days after a ride.";
    // a thanks notice from the database: opens Profile, and brings the numbers straight away
    const notice = {id:41, kind:"thanks", body:"Riya S. thanked you for the ride to ISBT Dehradun: on time.", pool_id:null, read:false, created_at:new Date().toISOString()};
    const table = name => { const q = new Proxy({}, {get(_, k){
      return k === "then" ? (f, r) => Promise.resolve({data:name === "notifications" ? [notice] : [], error:null}).then(f, r) : () => q; }}); return q; };
    T.LIVE.sb = {rpc:rpc, from:table};
    T.state.thanks.at = Date.now() - 30000;   // loaded half a minute ago
    calls.length = 0;
    await T.liveLoad(); await h.wait(200);
    const n = T.state.notifs.find(x => x.id === 41);
    R.noticeOpensProfile = !!n && n.view === "profile" && n.kind === "thanks";
    R.newNoticeReloads = calls.some(c => c[0] === "my_thanks");
    // signing out forgets this student's thanks, so the next student on this phone starts fresh
    T.state.thanks.count = 3; T.state.thanks.sent = {"p-9:s-2":true}; T.state.thanks.counts = {"s-2":5}; T.state.isAdmin = true;
    T.LIVE.sb.auth = {signOut(){ return Promise.resolve({error:null}); }};
    await T.liveSignOut();
    R.signOutForgets = T.state.thanks.count === 0 && !Object.keys(T.state.thanks.sent).length && !Object.keys(T.state.thanks.counts).length && T.state.isAdmin === false;
  };
  /* The notifications menu on a phone (v52): it hangs under the whole top bar, inside the screen. Before, on a 390px
     phone it started about 32px off the left edge. */
  S.bellOnPhone = async (T, R, h) => {
    signIn(T); T.go("explore"); await h.wait(300);
    document.getElementById("bellBtn").click(); await h.wait(300);
    const m = document.getElementById("bellMenu").getBoundingClientRect(), bar = document.querySelector(".topbar").getBoundingClientRect();
    R.phoneSized = innerWidth <= 480;
    R.insideScreen = m.left >= 8 && m.right <= innerWidth - 8;
    R.underTopBar = m.top >= bar.bottom - 1;
    R.wide = m.width >= innerWidth - 30;
  };
  /* A profile that didn't load is never "no profile" (v53). Before, a student whose profile didn't load at start-up (a
     weak connection, a server hiccup) was asked to sign up again, and the database refused the second profile with
     "duplicate key value violates unique constraint "profiles_pkey"". With a pretend database: start-up tries three
     times, then says so (no sign-up box; the button says Sign in, not Finish sign-up); Sign in loads the profile; the
     sign-up form sent by a student who already has a profile signs them in with it (keeping the number they typed);
     a load that fails right after the code closes the box instead of asking to sign up. */
  S.profileNotLoaded = async (T, R, h) => {
    let ok = false, reads = 0, saved = null;
    const asked = [];
    const answer = ops => {
      if (ops[0] === "profiles"){ reads++; return ok ? {data:{name:"Riya S.", campus:"bidholi"}, error:null} : {data:null, error:{message:"TypeError: Failed to fetch"}}; }
      const up = ops.find(o => o[0] === "update");
      if (ops[0] === "profile_private" && up){ saved = up[1][0].phone; return {data:null, error:null}; }
      if (ops[0] === "profile_private") return {data:{email:"riya.s@stu.upes.ac.in", gender:"woman", phone:""}, error:null};
      return {data:[], error:null};
    };
    const chain = first => { const ops = [first]; const q = new Proxy({}, {get(_, k){
      return k === "then" ? (f, r) => Promise.resolve(answer(ops)).then(f, r) : (...a) => { ops.push([k, a]); return q; }; }}); return q; };
    const sb = {from:chain, channel:chain,
      rpc(fn){ asked.push(fn);
        if (fn === "db_features") return Promise.resolve({data:{version:17}, error:null});
        if (fn === "create_profile") return Promise.resolve({data:null, error:{code:"23505", message:'duplicate key value violates unique constraint "profiles_pkey"'}});
        return Promise.resolve({data:[], error:null}); },
      auth:{getSession(){ return Promise.resolve({data:{session:{user:{id:"s-1", email:"riya.s@stu.upes.ac.in"}}}, error:null}); },
            onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; }, signOut(){ return Promise.resolve({error:null}); }}};
    window.supabase = {createClient:() => sb};
    const dlg = document.getElementById("dlgSignin"), said = () => document.getElementById("toasts").textContent,
          topBtn = () => document.getElementById("signInTop");
    // start-up with a saved session, and the profile doesn't load
    await T.initLive();
    R.triedThreeTimes = reads === 3;
    R.noSignUpBox = !dlg.open && !T.me;
    R.buttonSaysSignIn = !!topBtn() && topBtn().textContent === "Sign in";
    R.toldWhy = /profile didn’t load/.test(said());
    // Sign in loads it again
    ok = true; topBtn().click(); await h.wait(500);
    R.signInLoadsIt = !!T.me && T.me.name === "Riya S." && T.me.gender === "woman" && !dlg.open && !asked.includes("create_profile");
    R.herLookWithIt = document.documentElement.getAttribute("data-look") === "blush";
    // the sign-up form, sent by a student who already has a profile
    T.me = null; T.requireSignIn(null); await h.wait(100);
    R.formShown = dlg.open && !document.getElementById("siProfileForm").hidden;
    document.getElementById("siName").value = "Riya Sharma";
    document.getElementById("siPhone").value = "98765 43210";
    document.getElementById("siAgree").checked = true;
    document.getElementById("siProfileForm").requestSubmit(); await h.wait(600);
    R.alreadyThereSignsIn = asked.includes("create_profile") && !!T.me && T.me.name === "Riya S." && !dlg.open;
    R.noDatabaseWords = !/duplicate key|profiles_pkey/.test(said() + document.getElementById("siNameErr").textContent);
    R.typedNumberKept = saved === "+91 98765 43210" && !!T.me && T.me.phone === saved;
    // a load that fails right after the code: the box closes, nothing asks to sign up
    T.me = null; ok = false; T.requireSignIn(null); await h.wait(100);
    await T.liveAfterAuth();
    R.failClosesBox = !dlg.open && !T.me && !!topBtn() && topBtn().textContent === "Sign in";
  };

  /* Readable everywhere (v46): no words too faint for what is behind them on any screen, in light or dark mode.
     window.__readable is tools/tests/readable.js. Both looks (v54), and on a laptop too, which shows a few things a
     phone doesn't: Home's Search button had white words on orange there from v46 to v53. */
  const everyScreen = async (T, R, h, look) => {
    for (const theme of ["light", "dark"]){
      document.documentElement.setAttribute("data-theme", theme); await h.wait(100); await h.still();   // colours fade over: measure after
      const found = [];
      for (const v of ["explore", "find", "start", "rides", "board", "profile", "delete", "install", "admin"]){
        T.go(v); await h.wait(v === "admin" ? 500 : 250); await h.still();
        window.__readable(document.body).forEach(x => found.push(v + ": " + x));
      }
      R[look + theme] = found.length === 0;
      if (found.length) R[look + theme + "Faint"] = found.slice(0, 8).join(" | ");
    }
    document.documentElement.removeAttribute("data-theme");
  };
  S.readableText = async (T, R, h) => { signIn(T); await everyScreen(T, R, h, ""); };
  S.readableBlush = async (T, R, h) => { signIn(T, "woman"); await everyScreen(T, R, h, ""); };
  S.readableLaptop = async (T, R, h) => {
    R.laptopSized = innerWidth === 1280;
    signIn(T); await everyScreen(T, R, h, "");
    signIn(T, "woman"); await everyScreen(T, R, h, "blush ");
  };

  /* The sand look (v46): a sand page with cream cards outlined in navy, cobalt panels on Home and Search, the orange
     logo and the marked word. Dark mode darkens only the page: cards keep their cream background and navy words.
     Search has no time-of-day row, and the line under "Available pools" only shows its warnings. */
  S.sandLook = async (T, R, h) => {
    const root = document.documentElement, css = (el, prop) => getComputedStyle(el)[prop];
    root.setAttribute("data-theme", "light");
    signIn(T);
    T.go("explore"); await h.wait(250);
    R.sandPage = css(document.body, "backgroundColor") === "rgb(242, 230, 214)";
    R.cobaltHome = css(document.querySelector(".home-main"), "backgroundColor") === "rgb(31, 75, 255)";
    R.orangeLogo = css(document.querySelector(".topbar .brand-mark"), "backgroundColor") === "rgb(255, 129, 51)";
    R.markedWord = !!document.querySelector("#exploreTitle .hl");
    const hangs = sel => Math.abs(document.querySelector(sel).getBoundingClientRect().top - document.getElementById("notes").getBoundingClientRect().bottom) < 1;
    scrollTo(0, 0); await h.still(); R.homeUnderTheBar = hangs(".home-main");
    T.go("find"); await h.wait(250);
    scrollTo(0, 0); await h.still(); R.searchUnderTheBar = hangs(".search-panel");
    R.cobaltSearch = css(document.querySelector('[data-view="find"] .search-panel'), "backgroundColor") === "rgb(31, 75, 255)";
    const card = document.querySelector("#findGrid .pcard");
    R.creamCards = css(card, "backgroundColor") === "rgb(255, 251, 245)";
    R.navyOutline = css(card, "borderTopColor") === "rgb(10, 16, 51)" && css(card, "borderTopWidth") === "2px";
    R.noTimeRow = !document.getElementById("fSlot");
    R.womenWithCabs = document.getElementById("fWomen").parentElement === document.getElementById("fCab").parentElement;
    const sub = document.getElementById("findSub");
    R.noRoutineLine = sub.hidden && sub.textContent === "";
    location.hash = "#find-isbt-any"; await h.wait(300);   // From = ISBT; then To = the same place
    T.state.find.to = T.state.find.from; T.go("find"); await h.wait(250);
    R.samePlaceWarns = !sub.hidden && /two different places/.test(sub.textContent);
    T.state.find.from = T.state.find.to = null; T.go("find"); await h.wait(250);
    R.lineGoneAgain = sub.hidden;
    root.setAttribute("data-theme", "dark"); await h.wait(60);
    const card2 = document.querySelector("#findGrid .pcard");
    R.darkPage = css(document.body, "backgroundColor") === "rgb(7, 11, 36)";
    R.darkCardsStayLight = css(card2, "backgroundColor") === "rgb(255, 251, 245)" && css(card2, "color") === "rgb(10, 16, 51)";
    R.darkPanelStaysCobalt = css(document.querySelector('[data-view="find"] .search-panel'), "backgroundColor") === "rgb(31, 75, 255)";
    root.removeAttribute("data-theme");
  };

  /* The blush look (v54): softer colours while the profile says Woman; everyone else, and visitors, keep the sand look.
     It follows a change of gender in Profile and ends with signing out. She can pick Classic, which the device remembers;
     the first time, a message says what the look is and offers Classic. The page opens in the look it had last time, and
     loading keeps it until the profile is there. */
  S.blushLook = async (T, R, h) => {
    const root = document.documentElement, $ = q => document.querySelector(q), css = (el, prop) => getComputedStyle(el)[prop];
    const on = () => root.getAttribute("data-look") === "blush", saved = () => localStorage.getItem("ts-look"),
          page = () => css(document.body, "backgroundColor"), bars = () => [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content).join(" "),
          pressed = v => $('[data-look-set="' + v + '"]').getAttribute("aria-pressed") === "true";
    const note = (point, good) => { R[point] = good; if (!good) R[point + "Saw"] = [root.getAttribute("data-look"), saved(), page(), bars(), $("#toasts").textContent].join(" | "); };   // what it saw instead
    const forget = () => { localStorage.removeItem("ts-look"); localStorage.removeItem("ts-look-told"); T.lookPick = ""; T.lookTold = false; };
    const prefs = async () => { T.state.profileTab = "prefs"; T.go("profile"); await h.wait(300); };
    const change = async g => { $("#pfEdit").click(); $("#pfGender").value = g; $("#pfForm").requestSubmit(); await h.wait(100); await h.still(); };   // colours fade over
    const SAND = "rgb(242, 230, 214)", USUAL_BARS = "#F2E6D6 #070B24";
    forget(); root.setAttribute("data-theme", "light"); await h.wait(100); await h.still();
    note("visitorsUsual", !T.me && !on() && page() === SAND && bars() === USUAL_BARS);
    for (const g of ["man", "other"]){
      signIn(T, g); await prefs();
      note(g + "Usual", !on() && saved() === null && page() === SAND && !$("[data-look-set]"));
    }
    // she changes her profile to Woman: the look comes at once, with its switch and its message
    await change("woman");
    note("followsProfile", on() && saved() === "blush" && page() === "rgb(252, 238, 242)" && bars() === "#FCEEF2 #1F0A17" && pressed("blush"));
    const offer = () => [...document.querySelectorAll("#toasts button")].find(b => b.textContent === "Use classic"); await h.until(offer, 9000);   // after "Signed in" and "Profile saved" have gone
    const classic = offer(); note("oneMessageAtATime", $("#toasts").children.length === 1);
    note("toldOnce", !!classic && /blush look/.test($("#toasts").textContent) && localStorage.getItem("ts-look-told") === "1");
    if (classic) classic.click(); await h.wait(100); await h.still();
    note("classicFromMessage", !on() && saved() === "classic" && page() === SAND && bars() === USUAL_BARS && pressed("classic"));
    // Classic stays after signing out and in again; the switch brings the look back; no second message
    $("#pfSignOut").click(); await h.wait(300);
    signIn(T, "woman"); await prefs();
    note("classicRemembered", !on() && saved() === "classic" && pressed("classic"));
    $('[data-look-set="blush"]').click(); await h.wait(2200);
    note("switchBack", on() && saved() === "blush" && pressed("blush") && !/Prefer the classic/.test($("#toasts").textContent));
    // dark mode: a plum page, and the cards keep their light colours and navy words
    T.go("find"); root.setAttribute("data-theme", "dark"); await h.wait(100); await h.still();
    const card = $("#findGrid .pcard");
    note("plumPage", page() === "rgb(31, 10, 23)");
    note("cardsStayLight", css(card, "backgroundColor") === "rgb(255, 251, 252)" && css(card, "color") === "rgb(10, 16, 51)");
    root.setAttribute("data-theme", "light");
    // the next visit opens in the look, and loading keeps it until the profile is there
    const opener = [...document.head.querySelectorAll("script")].find(s => /const OPENING/.test(s.textContent));   // 005-opening, in the page's head
    root.removeAttribute("data-look"); new Function(opener.textContent)();
    note("opensInIt", on() && root.classList.contains("booting"));
    const her = T.me; T.me = null; T.OPENING.saved = true; T.paintLook();
    note("loadingKeepsIt", on() && saved() === "blush" && bars() === "#FCEEF2 #1F0A17");
    T.me = her; T.OPENING.saved = false; root.classList.remove("booting"); T.paintLook();
    await prefs(); await change("man");
    note("endsWithProfile", !on() && saved() === null && !$("[data-look-set]"));
    await change("woman"); $("#pfSignOut").click(); await h.wait(100); await h.still();
    note("endsWithSignOut", !T.me && !on() && saved() === null && page() === SAND && bars() === USUAL_BARS);
    // the demo has an account for each look
    $("#signInTop").click(); await h.wait(150); $('[data-demo-as="woman"]').click(); await h.wait(300);
    note("demoWoman", on() && T.me.gender === "woman" && !$("#dlgSignin").open);
    root.removeAttribute("data-theme"); forget();
  };
  /* The blush look at start-up on the live site, with a pretend database: with a saved sign-in the page opens in the look
     it had last time and never flips while the profile loads; signed out since then, it goes back to the usual look. */
  S.blushStartUp = async (T, R, h) => {
    const root = document.documentElement, look = () => root.getAttribute("data-look");
    let session = {user:{id:"s-2", email:"riya.s@stu.upes.ac.in"}}, flips = 0;
    const answer = ops => ops[0] === "profiles" ? {data:{name:"Riya S.", campus:"bidholi"}, error:null}
      : ops[0] === "profile_private" ? {data:{email:"riya.s@stu.upes.ac.in", gender:"woman", phone:"+91 98765 43210"}, error:null} : {data:[], error:null};
    const chain = first => { const ops = [first]; const q = new Proxy({}, {get(_, k){
      return k === "then" ? (f, r) => h.wait(60).then(() => answer(ops)).then(f, r) : (...a) => { ops.push([k, a]); return q; }; }}); return q; };
    window.supabase = {createClient:() => ({from:chain, channel:chain,
      rpc(fn){ return Promise.resolve({data:fn === "db_features" ? {version:17} : [], error:null}); },
      auth:{getSession(){ return Promise.resolve({data:{session:session}, error:null}); }, signOut(){ return Promise.resolve({error:null}); },
            onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; }}})};
    const eye = new MutationObserver(list => { flips += list.length; });
    const open = async () => {
      localStorage.setItem("ts-look", "blush"); T.lookPick = "blush"; T.me = null; T.LIVE.uid = null;
      root.classList.add("booting"); root.setAttribute("data-look", "blush"); await h.wait(20); flips = 0;
      await T.initLive(); await h.wait(50);
    };
    eye.observe(root, {attributes:true, attributeFilter:["data-look"]});
    await open();
    R.keepsHerLook = !!T.me && T.LIVE.on && look() === "blush" && flips === 0 && localStorage.getItem("ts-look") === "blush";
    if (!R.keepsHerLook) R.saw = [!!T.me, T.LIVE.on, look(), flips, localStorage.getItem("ts-look")].join(" | ");
    session = null; await open();
    R.signedOutSinceThen = !T.me && look() === null && localStorage.getItem("ts-look") === null;
    eye.disconnect();
  };

  /* ---------- v55, the safety update (database update 18) ---------- */
  /* A pretend supabase-js whose sign-in works like the real one: the session lives in the storage the app hands over, and
     signing out removes it only once the server has answered. how.server: "fine", "error", or "silent" (never answers).
     how.newcomer: signed in, but without a profile yet. */
  const KEY = "sb-test-auth-token";
  const pretendClient = how => {
    const made = [], calls = [], listening = new Set(), rt = {accessTokenValue:null};
    const riya = {profiles:{name:"Riya S.", campus:"bidholi"}, profile_private:{email:"riya.s@stu.upes.ac.in", gender:"woman", phone:"+91 90000 00000"}};
    window.supabase = {createClient(url, key, opts){
      made.push(opts); const store = (opts && opts.auth && opts.auth.storage) || localStorage; let told = null;
      const table = name => { let one = false; const q = new Proxy({}, {get(_, k){
        return k === "then" ? (f, r) => Promise.resolve({data:one ? (!how.newcomer && riya[name]) || null : [], error:null}).then(f, r)
                            : () => { if (k === "maybeSingle" || k === "single") one = true; return q; }; }}); return q; };
      return {from:table, realtime:rt,
        channel(name){ const c = {name, on(){ return c; }, subscribe(){ listening.add(name); return c; }}; return c; }, removeChannel(c){ listening.delete(c.name); return Promise.resolve("ok"); },
        rpc(fn, args){ calls.push([fn, args]); return Promise.resolve({data:fn === "db_features" ? {version:18, safety:true} : [], error:null}); },
        auth:{
          getSession(){ const v = store.getItem(KEY); return Promise.resolve({data:{session:v ? JSON.parse(v) : null}, error:null}); },
          onAuthStateChange(fn){ told = fn; return {data:{subscription:{unsubscribe(){}}}}; },
          signOut(){
            if (store.getItem(KEY) && how.server === "error") return Promise.resolve({error:{status:503, message:"server trouble"}});
            if (store.getItem(KEY) && how.server === "silent") return new Promise(() => {});
            store.removeItem(KEY); if (told) told("SIGNED_OUT", null);
            return how.slow ? new Promise(r => { how.answer = () => r({error:null}); }) : Promise.resolve({error:null}); }}};
    }};
    return {made:made, calls:calls, listening:listening, rt:rt};
  };
  const savedSignIn = () => localStorage.setItem(KEY, JSON.stringify({access_token:"x", user:{id:"s-1", email:"riya.s@stu.upes.ac.in"}}));
  const top = () => document.getElementById("signInTop");

  /* "Signed out." is always true: with the connection gone or the server in trouble the app said so, but the next person on
     that computer was still signed in as the student. A sign-out cut short by closing the tab is finished at the next start. */
  S.signOutForCertain = async (T, R, h) => {
    const how = {server:"fine"}, fake = pretendClient(how), gone = () => localStorage.getItem(KEY) === null && localStorage.getItem("ts-leaving") === null;
    for (const server of ["fine", "error", "silent"]){
      how.server = server; savedSignIn(); await T.initLive();
      R[server + "SignedIn"] = !!T.me && T.me.name === "Riya S." && T.LIVE.uid === "s-1";
      const out = T.liveSignOut();
      R[server + "MarkedMeanwhile"] = localStorage.getItem("ts-leaving") === "1";
      await out; await h.wait(50);
      R[server + "NothingKept"] = gone() && !T.me && !T.LIVE.uid && !!top() && top().textContent === "Sign in";
      const store = fake.made[fake.made.length - 1].auth.storage;
      store.setItem(KEY, "back again");   // a late answer in the library can't save the sign-in again
      R[server + "StaysGone"] = gone() && store.getItem(KEY) === null;
    }
    R.saysSo = /Signed out\./.test(document.getElementById("toasts").textContent);
    // the tab was closed right after "Sign out"
    savedSignIn(); localStorage.setItem("ts-leaving", "1"); await T.initLive();
    R.cutShortIsFinished = gone() && !T.me && !T.LIVE.uid;
    // and signing in again works, and is kept
    savedSignIn(); await T.initLive();
    R.signsInAgain = !!T.me && localStorage.getItem(KEY) !== null;
    T.SESSION.setItem("sb-test-auth-token-user", "1");
    // nothing of her stays in the page either: not in the hidden screens, the pop-up box or the forms
    const hers = /Riya|riya\.s|90000|Hostel 7|Rose Lane|14229/, seen = () => [...document.querySelectorAll("header, main, dialog")].map(e => e.innerHTML).join("") + [...document.querySelectorAll("input, textarea")].map(e => e.value).join("|");
    T.go("profile"); await h.wait(150); T.go("start"); await h.wait(150);
    document.getElementById("siEmail").value = "riya.s@stu.upes.ac.in"; document.getElementById("siName").value = "Riya S."; document.getElementById("sNote").value = "Near Hostel 7";
    T.state.find.from = {key:"x", name:"12 Rose Lane", addr:"12 Rose Lane, Dehradun", lat:30.34, lng:78.05}; T.state.find.code = "14229"; T.syncPickers(); T.go("find"); await h.wait(150);
    R.lastSearchShown = /Rose Lane/.test(seen()) && /14229/.test(seen());
    T.state.notifs = [{text:"Your pool from Hostel 7 is full", at:new Date(), read:false}]; document.getElementById("bellBtn").click(); await h.wait(50);
    R.noticeShown = /Hostel 7 is full/.test(document.getElementById("bellMenu").textContent); document.body.click();   // closed, but still in the page
    T.openDialog("Contacts for this ride", "<p>+91 90000 00000</p>");
    R.hersWhileSignedIn = hers.test(seen());
    const asHer = [...fake.listening]; fake.rt.accessTokenValue = "x";   // the live connection keeps her sign-in, as the real one does
    await T.liveSignOut(); await h.wait(100);
    R.nothingLeftInPage = !hers.test(seen()) && !document.getElementById("dlg").open;
    R.stopsListening = asHer.length === 3 && !fake.listening.size && fake.rt.accessTokenValue === null;
    R.everyPieceGone = Object.keys(localStorage).every(k => !/^sb-/.test(k));
  };
  /* "Use another email" at sign-up ends that sign-in, but the pool typed before it stays: it's the same person. The library
     says "signed out" first and answers a moment later. */
  S.otherEmailKeepsPool = async (T, R, h) => {
    const how = {server:"fine", newcomer:true, slow:true}, note = document.getElementById("sNote"), si = document.getElementById("dlgSignin"); pretendClient(how);
    savedSignIn(); await T.initLive(); await h.wait(50);
    R.askedToSignUp = !T.me && T.LIVE.uid === "s-1" && si.open && !document.getElementById("siProfileForm").hidden;
    T.state.find.code = "14229"; note.value = "Two suitcases"; document.getElementById("siRestart").click(); await h.wait(100);
    how.answer(); await h.wait(100);
    R.signedOut = !T.LIVE.uid && localStorage.getItem(KEY) === null && !!top() && top().textContent === "Sign in";
    R.backAtTheEmail = si.open && !document.getElementById("siEmailForm").hidden;
    R.poolStays = note.value === "Two suitcases" && T.state.find.code === "14229";
    how.newcomer = how.slow = false; savedSignIn(); await T.initLive(); await T.liveSignOut();   // and signing out still clears it
    R.signOutClears = note.value === "" && T.state.find.code === "";
  };
  /* A link can't sign anyone in: every connection to the database is made with detectSessionInUrl off. (tools/check.py
     makes sure that makeClient() is the only place that connects.) */
  S.linksCantSignIn = async (T, R, h) => {
    const fake = pretendClient({server:"fine"});
    await T.initLive(); T.makeClient({persistSession:false});
    R.connected = T.LIVE.on === true && fake.made.length === 2;
    R.everyClient = fake.made.every(o => !!o && !!o.auth && o.auth.detectSessionInUrl === false);
  };
  /* Someone who joins, reads the chat and leaves can still be reported and blocked from the Safety centre. */
  S.whoLeft = async (T, R, h) => {
    signIn(T);
    const p = T.pools.find(x => T.isMember(x) && (x.left || []).length), dlg = document.getElementById("dlg");
    const names = () => [...document.querySelectorAll("#rpWho option")].map(o => o.textContent), block = id => document.querySelector('#sfBlock [data-block="' + id + '"]');
    T.openSafety(p); await h.wait(100);
    R.demoListsThem = names().includes("Kabir N. (left this pool)") && !!block("u6") && !!block("u8");
    block("u6").click(); await h.wait(100);
    R.demoBlocks = T.state.blocked.includes("u6") && !dlg.open;
    // leaving a pool closes its Safety centre too, so the box offers it first
    const mine = T.pools.find(x => !x.cancelled && !T.isDeparted(x) && T.free(x) > 0 && x.members.length > 1 && !x.women); mine.members.push("me");
    T.leavePool(mine); const first = document.getElementById("leaveReport");
    R.leaveBoxOffersIt = !!first; if (first){ first.click(); await h.wait(100); }
    R.opensSafety = dlg.open && /Safety centre/.test(document.getElementById("dlgTitle").textContent) && T.isMember(mine);
    // the live site, also when the list of features didn't load; names are text, never code
    const calls = []; let answer = null, reply = {data:[{user_id:"s-8", name:'<b>Mal</b> "K'}, {user_id:"u8", name:"Twice"}], error:null};
    T.LIVE.on = true; T.LIVE.uid = "s-1"; T.LIVE.features = null;
    T.LIVE.sb = {rpc(fn, a){ calls.push([fn, a]); return new Promise(r => { answer = () => r(reply); }); },
      from(t){ const q = new Proxy({}, {get(_, k){ return k === "then" ? (f, r) => Promise.resolve({data:[], error:null}).then(f, r) : (...a) => { if (k === "insert") calls.push([t, a[0]]); return q; }; }}); return q; }};
    T.openSafety(p);
    R.asks = calls.length === 1 && calls[0][0] === "riders_who_left" && calls[0][1].p_pool === p.id;
    answer(); await h.wait(100);
    R.nameIsText = names().includes('<b>Mal</b> "K (left this pool)') && !document.querySelector("#rpWho b, #sfBlock b") && !!block("s-8") && block("s-8").textContent === "Block <b>Mal</b>";
    R.nobodyTwice = !names().some(n => /Twice/.test(n));
    block("s-8").click(); await h.wait(150);
    R.blockCalls = calls.some(c => c[0] === "blocks" && c[1].blocked_id === "s-8");
    // the answer comes after the box was closed and another one opened: nothing is added to that one
    calls.length = 0; T.openSafety(p); const late = answer; T.closeDialog(); T.openSafety(p); late(); await h.wait(100);
    R.lateAnswerDropped = !names().some(n => /left this pool/.test(n));
    // the database can't answer: the box still works, just without them
    reply = {data:null, error:{code:"57014", message:"timeout"}}; T.openSafety(p); answer(); await h.wait(100);
    R.worksWithoutAnswer = dlg.open && names().length === p.members.length && !!block("u8");
  };
  /* Phone numbers show while the pool's chat is open, and never after that, whatever the database sends. */
  S.numbersHiddenAgain = async (T, R, h) => {
    signIn(T);
    const p = T.pools.find(x => T.isMember(x) && T.isDeparted(x) && !x.cancelled), text = () => document.getElementById("dlgBody").textContent, hours = n => new Date(Date.now() - n*3600000);
    p.shareMe = true; p.time = hours(2); T.openContacts(p);
    R.demoShowsNow = /\+91 93xxx/.test(text()) && !!document.getElementById("shareToggle");
    p.time = hours(7); T.openContacts(p);
    R.demoHidesLater = !/\+91/.test(text()) && /Hidden/.test(text()) && /only until 6 hours after the ride/.test(text()) && !document.getElementById("shareToggle");
    const rows = [{user_id:"s-2", name:"Nikhil A.", phone:"+91 98765 43210", shares:true}, {user_id:"s-3", name:"Rohan G.", phone:null, shares:false}];
    T.LIVE.on = true; T.LIVE.uid = "s-1"; T.LIVE.features = {version:18, safety:true};
    T.LIVE.sb = {rpc(){ return Promise.resolve({data:rows, error:null}); },
      from(){ const q = new Proxy({}, {get(_, k){ return k === "then" ? (f, r) => Promise.resolve({data:{share_phone:true}, error:null}).then(f, r) : () => q; }}); return q; }};
    p.time = hours(2); T.openContacts(p); await h.wait(150);
    R.liveShowsNow = /98765 43210/.test(text()) && /Waiting for them/.test(text()) && !!document.querySelector('#dlgBody a[href="tel:+919876543210"]');
    p.time = hours(7); T.openContacts(p); await h.wait(150);
    R.liveHidesLater = !/98765/.test(document.getElementById("dlgBody").innerHTML) && (text().match(/Hidden/g) || []).length === 2 && !document.getElementById("shareToggle");
  };
  /* Women-only pools aren't shown to visitors. The filter and a shared link say to sign in, and the link opens after that. */
  S.womenOnlyVisitors = async (T, R, h) => {
    const women = T.pools.filter(p => p.women && !p.cancelled && !T.isDeparted(p));
    const shown = () => women.some(p => !!document.querySelector('[data-card="' + p.id + '"]')) || document.querySelectorAll("main .pcard.women").length > 0;
    R.someExist = women.length > 0;
    T.go("explore"); await h.wait(200); R.notOnHome = !shown();
    T.go("find"); await h.wait(200); R.notInSearch = !shown() && document.querySelectorAll("#findGrid .pcard").length > 0;
    document.getElementById("fWomen").click(); await h.wait(100);
    R.filterSaysSignIn = /Sign in to see women-only pools/.test(document.getElementById("findGrid").textContent) && !!document.querySelector('#findGrid [data-act="signin"]');
    document.getElementById("fWomen").click();
    // the shared link
    const body = () => document.getElementById("dlgBody"), dlg = document.getElementById("dlg"), si = document.getElementById("dlgSignin");
    T.sharedPool = women[0].id; T.openSharedPool(); await h.wait(100);
    R.linkSaysSignIn = dlg.open && /If it’s a women-only pool, it shows once you sign in/.test(body().textContent) && !!body().querySelector('a[href="#find"]') && !body().querySelector(".pcard");
    document.getElementById("sharedIn").click(); await h.wait(100);
    R.opensSignIn = si.open && !dlg.open;
    signIn(T, "woman"); await h.wait(500);
    R.thenOpensThePool = dlg.open && !!body().querySelector(".pcard");
    T.closeDialog(); T.go("find"); await h.wait(200);
    R.womenSeeThem = women.every(p => T.pools.includes(p)) && document.querySelectorAll("#findGrid .pcard").length >= women.length;
    // a link to a pool that isn't there, for someone signed in
    T.sharedPool = "00000000-0000-4000-8000-000000000000"; T.openSharedPool(); await h.wait(100);
    R.goneSaysSo = dlg.open && /isn’t open any more/.test(document.getElementById("dlgTitle").textContent) && !!body().querySelector('a[href="#find"]');
  };

  /* ---------- easier to read, tap and type (v56) ---------- */
  const one = s => document.querySelector(s), all = s => Array.from(document.querySelectorAll(s));
  /* On the screen: not hidden, and with a size. Where: its place on the page, null when it isn't there. */
  const onScreen = e => { if (!e || e.closest("[hidden]")) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden"; };
  const where = s => { const e = all(s).find(onScreen); return e ? e.getBoundingClientRect().top + scrollY : null; };
  const called = e => (e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + String(e.className).split(" ")[0]) + " “" + (e.innerText || e.getAttribute("aria-label") || e.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 24) + "”";
  const joined = T => { const p = T.pools.find(x => !x.cancelled && !T.isDeparted(x) && !x.women && T.free(x) > 1 && !x.members.includes("me")); p.members.push("me"); T.state.boardPool = p.id; return p; };
  const press = (e, key) => e.dispatchEvent(new KeyboardEvent("keydown", {key:key, bubbles:true, cancelable:true}));
  const PAGES = ["explore", "find", "start", "rides", "board", "profile", "privacy", "terms", "install", "contact", "delete"];
  const screenWide = () => document.documentElement.clientWidth;   // not innerWidth: a phone zooms out when a page is too wide, and innerWidth grows with it

  /* No page is wider than a narrow phone, and nothing in the top bar overlaps. On the pool cards the seats, the price and the day
     are whole, inside the card. */
  S.pagesNarrow = async (T, R, h) => {
    const wide = [], cut = [];
    const topBar = who => { const a = one(".topbar .brand").getBoundingClientRect(), z = one(".top-end").getBoundingClientRect(); if (a.right > z.left + 1 || z.right > screenWide() - 8) cut.push("top bar, " + who + ": the name ends at " + Math.round(a.right) + ", the buttons are at " + Math.round(z.left) + " to " + Math.round(z.right)); };
    for (const who of ["visitor", "student"]){
      if (who === "student"){ signIn(T, "woman"); joined(T); }
      topBar(who);
      for (const v of PAGES){
        T.go(v); await h.wait(120);
        const w = document.documentElement.scrollWidth; if (w > screenWide()) wide.push(v + ", " + who + ": " + w + " px");
        all(".doc-table-wrap").filter(onScreen).forEach(e => { if (e.scrollWidth > e.clientWidth + 1) wide.push(v + ": its table is " + e.scrollWidth + " px in " + e.clientWidth); });
        all(".pc-seats, .pc-price, .pc-rel, .pc-foot .btn").filter(onScreen).forEach(e => {
          const card = e.closest(".pcard, .ride, .next-ride");
          if (e.scrollWidth > e.clientWidth + 1 || card && e.getBoundingClientRect().right > card.getBoundingClientRect().right - 8) cut.push(v + ", " + who + ": " + called(e));
        });
      }
    }
    T.signOut(); T.LIVE.on = true; T.LIVE.uid = "s-1"; T.redraw(); R.signUpButton = /Sign up/.test(one("#signInTop").textContent); topBar("half signed up"); T.LIVE.on = false; T.LIVE.uid = null;
    R.nonePageWider = !wide.length; R.cardsWhole = !cut.length; R.looked = all(".pc-seats").length > 5;
    if (wide.length || cut.length) R.where = wide.concat(cut).slice(0, 8).join("; ");
  };
  /* Everything to tap is at least 40 by 40 pixels on a phone; links in the middle of a sentence don't count. The sizes are all in
     172-touch.css. */
  S.tapTargets = async (T, R, h) => {
    const small = {}; let seen = 0;
    const look = async place => {
      one("#docNote").hidden = false; await h.wait(100); await h.still();
      const box = all("dialog[open]").pop() || document.body;
      box.querySelectorAll("a[href], button, input, select, textarea, summary").forEach(e => {
        if (!onScreen(e) || e.disabled || getComputedStyle(e).display === "inline") return;
        const r = (/checkbox|radio/.test(e.type) && e.closest("label") || e).getBoundingClientRect(); seen++;
        if (r.width < 39.5 || r.height < 39.5) small[called(e)] = place + " " + Math.round(r.width) + "x" + Math.round(r.height);
      });
    };
    for (const v of PAGES){ T.go(v); await look(v + ", visitor"); }
    T.requireSignIn(null); await look("sign-in box"); one("#dlgSignin").close();
    signIn(T, "woman"); const p = joined(T);
    for (const v of PAGES.concat("admin")){ T.go(v); await look(v); }
    T.go("find"); T.state.find.date = "2030-01-01"; T.renderView(); await look("search with a date"); T.state.find.date = "";
    T.go("start"); one("#sStop").value = "Prem Nagar"; one("#sStopAdd").click(); await look("start with a stop"); R.stopAdded = !!one("#sStops [data-stop]");
    T.go("board"); for (const tab of ["split", "trip"]){ one('[data-btab="' + tab + '"]').click(); await look("chat, " + tab); }
    const host = p.host, was = p.time; T.moveHere(p, new Date(+was + 45 * 60000)); p.okAt.me = was; T.state.boardTab = "chat"; T.redraw(); await look("chat, another time"); R.asked = T.askedMe(p); T.go("rides"); await look("rides, another time"); p.okAt.me = p.time;
    p.host = "me"; T.openMove(p); await look("time box"); one("#mvOther").click(); await look("time box, another day"); R.timebox = one("#dlg").open; T.closeDialog(); T.go("rides"); await look("rides, as the host"); p.host = host;
    T.go("rides"); one('[data-rtab="history"]').click(); await look("rides, history");
    T.go("profile"); one("#pfEdit").click(); await look("profile, form"); one('[data-ptab="history"]').click(); await look("profile, history");
    for (const [name, open] of [["join box", () => T.joinPool(T.pools.find(x => !T.isDeparted(x) && T.free(x) && !T.isMember(x)))], ["share box", () => T.sharePool(p)], ["alerts box", () => T.openNotify()],
      ["contacts box", () => T.openContacts(p)], ["safety box", () => T.openSafety(p)], ["leave box", () => T.leavePool(p)]]){ open(); await look(name); R[name.replace(" ", "")] = one("#dlg").open; T.closeDialog(); }
    one("#bellBtn").click(); await look("notifications");
    R.lookedAtMany = seen > 250; R.allBigEnough = !Object.keys(small).length;
    if (!R.allBigEnough) R.small = Object.keys(small).slice(0, 12).map(k => k + " in " + small[k]).join("; ");
  };
  /* In one column the pools come first and the invitation to start one after them. A ride of your own comes before everything. */
  S.homeOrder = async (T, R, h) => {
    T.go("explore"); await h.wait(150);
    const pool = "#exploreGrid .pcard", last = () => { const c = all(pool).filter(onScreen).pop(); return c.getBoundingClientRect().top + scrollY; };
    R.poolsOnFirstScreen = where(pool) != null && where(pool) < innerHeight - 200 && where("#homeSide .start-promo") == null;
    R.invitationAfter = where("#homeEnd .start-promo") > last();
    signIn(T); T.go("explore"); await h.wait(100); R.sameForStudents = where("#homeSide > *") == null && where("#homeEnd .start-promo") > last();
    joined(T); T.redraw(); await h.wait(100);
    R.rideFirst = where("#homeSide .next-ride") != null && where("#homeSide .next-ride") < where(pool) && where("#homeEnd .start-promo") == null;
    T.pools.forEach(p => { p.cancelled = true; }); T.redraw(); await h.wait(100);
    R.oneButtonWithoutPools = where(pool) == null && all('[data-view="explore"] a[href="#start"]').filter(onScreen).length === 1;
  };
  S.homeOrderLaptop = async (T, R, h) => {
    T.go("explore"); await h.wait(150);
    R.invitationBeside = where("#homeSide .start-promo") != null && where("#homeSide .start-promo") < where("#exploreGrid .pcard") && where("#homeEnd .start-promo") == null;
    signIn(T); joined(T); T.redraw(); await h.wait(100); R.rideBeside = where("#homeSide .next-ride") != null && where("#homeEnd .start-promo") == null;
  };
  /* Search shows a whole pool without scrolling, on a laptop a whole row; a visitor's Home on a phone too. (The demo's own line isn't on the live site.) */
  const wholePool = async (T, R, h) => {
    all("#notes > *").forEach(n => { n.hidden = true; });
    const end = () => onScreen(one(".tabbar")) ? one(".tabbar").getBoundingClientRect().top : innerHeight, seen = [];
    const whole = async (page, grid) => { T.go(page); scrollTo(0, 0); await h.still(); const r = one(grid + " .pcard").getBoundingClientRect(); seen.push(page + ": " + Math.round(r.bottom) + " of " + Math.round(end())); return r.top > 0 && r.bottom <= end(); };
    if (innerWidth < 600) R.onHome = await whole("explore", "#exploreGrid");
    signIn(T); R.onSearch = await whole("find", "#findGrid"); R.where = "the first pool ends at, " + seen.join(", ");
  };
  S.searchFirstScreen = wholePool;
  S.searchFirstScreenLaptop = wholePool;
  /* The bell belongs to students. The menu and the tab bar keep their links, so the keyboard keeps its place. */
  S.menuStays = async (T, R, h) => {
    const bell = () => onScreen(one("#bellBtn"));
    R.noBellForVisitors = !bell(); signIn(T); await h.wait(50); R.bellForStudents = bell();
    T.go("explore"); await h.wait(100);
    const links = () => all("#topNav a, #tabNav a"), before = links(), find = before.find(a => a.hash === "#find" && onScreen(a)), now = () => links().filter(a => a.getAttribute("aria-current") === "page").map(a => a.hash);
    find.focus(); T.redraw(); T.redraw(); R.keyboardStays = document.activeElement === find;
    R.oneIsCurrent = now().length === 2 && now().every(x => x === "#explore");
    T.go("find"); await h.wait(100); R.currentMoves = now().length === 2 && now().every(x => x === "#find");
    R.sameLinks = before.length >= 9 && links().every((a, i) => a === before[i]);
    T.go("rides"); await h.wait(50); T.signOut(); await h.wait(100); R.goneAgain = !bell();
  };
  /* The whole chat fits between the top bar and the tab bar, message box included: nobody has to scroll the page to write. */
  S.chatNarrow = async (T, R, h) => {
    signIn(T); all("[data-demo]").forEach(e => { e.hidden = true; });   // the line about sample data isn't on the live site
    const p = joined(T); for (let i = 0; i < 30; i++) p.messages.push({type:"msg", from:p.host, text:"Message " + i, at:new Date(Date.now() - (30 - i)*60000)});
    T.go("board"); await h.still();
    const y = s => one(s).getBoundingClientRect(), bar = y(".tabbar").top, last = all("#chatLog .msg").pop().getBoundingClientRect();
    R.atTheTop = scrollY === 0;
    R.messageBoxInSight = y("#composer").bottom <= bar; if (innerHeight >= 660) R.readsAFewMessages = y("#chatLog").height >= 200;
    R.newestInSight = last.top >= y("#chatLog").top && last.bottom <= y("#chatLog").bottom + 1;
    one("#docNote").hidden = false; await h.still(); R.alsoWithNewTerms = y("#composer").bottom <= bar; one("#docNote").hidden = true;
    R.titleForScreenReaders = one("#boardTitle").textContent === "Pool chat" && getComputedStyle(one("#boardTitle")).display !== "none";
    one('[data-btab="trip"]').click(); await h.wait(50); R.tripIsATab = /Trip details/.test(one("#boardTabBody").textContent) && !onScreen(one("#sbTrip"));
    p.members = p.members.filter(m => m !== "me"); T.pools.forEach(x => { if (T.isMember(x)) x.cancelled = true; }); T.renderView(); await h.wait(50);
    R.titleWithoutAPool = !!where("#boardTitle") && one("#boardTitle").getBoundingClientRect().width > 60;
  };
  /* It also fits with lines under the top bar (lost connection, new terms), and a toast never covers what one writes with. */
  const chatRoom = async (T, R, h) => {
    signIn(T); joined(T); T.go("board"); await h.still();
    const y = s => one(s).getBoundingClientRect(), end = () => onScreen(one(".tabbar")) ? y(".tabbar").top : innerHeight, fits = () => scrollY === 0 && y("#composer").bottom <= end();
    const above = () => { const t = all(".toast").pop().getBoundingClientRect(); return t.height > 30 && t.top > 0 && t.bottom <= y(".quick").top; };
    all("[data-demo]").forEach(e => { e.hidden = true; }); await h.still(); R.alone = fits(); const room = y(".chat-panel").height;
    one("#docNote").hidden = false; await h.still(); R.withNewTerms = fits() && y(".chat-panel").height < room;
    one("#netNote").hidden = false; one("#netNote p").textContent = "No connection. You see what your phone saved yesterday at 11:58 pm."; await h.still(); R.withBoth = fits();
    one("#docNote").hidden = one("#netNote").hidden = true; await h.still(); R.roomComesBack = y(".chat-panel").height === room;
    T.toast("You joined the pool. Say hi to your co-riders."); await h.still(); R.toastAbove = above();
    T.go("explore"); await h.still(); T.toast("Elsewhere it’s at the bottom."); await h.still();
    R.atTheBottom = end() - all(".toast").pop().getBoundingClientRect().bottom < 40;
    T.go("board"); await h.still(); R.movesAlong = above();   // said a moment before the chat opened, as when joining
  };
  S.chatRoom = chatRoom;
  S.chatRoomLaptop = chatRoom;

  /* ---------- a very full board, as before a long weekend (v56): what isn't near the screen waits, and nothing is missing ---------- */
  const fullBoard = async (T, R, h) => {
    const some = T.pools.filter(p => !T.isDeparted(p) && !p.women).slice(0, 4), seen = c => c.querySelector(".pc-when").checkVisibility({contentVisibilityAuto:true});
    for (let i = 0; i < 200; i++) T.pools.push(Object.assign({}, some[i % 4], {id:"full" + i, time:new Date(Date.now() + (i + 1)*45*60000), messages:[], plan:null}));
    T.go("find"); await h.still();
    const cards = () => Array.from(document.querySelectorAll("#findGrid .pcard")), all = cards(), far = all[all.length - 9], page = document.documentElement, long = page.scrollHeight;
    R.allThere = all.length > 200; R.nearIsDrawn = seen(all[0]); R.farWaits = !seen(far);
    R.onlyTheFirstComeIn = all.filter(c => getComputedStyle(c).animationName !== "none").length === 12;
    all[0].style.transform = "translate(-2px, -2px)"; await h.still(); R.canLift = / -2, -2\)$/.test(getComputedStyle(all[0]).transform); all[0].style.transform = "";
    const real = Date.prototype.toLocaleDateString; let asked = 0;   // slow on a phone: a refresh must not ask for every card
    Date.prototype.toLocaleDateString = function(){ asked++; return real.apply(this, arguments); };
    T.redraw(); Date.prototype.toLocaleDateString = real;
    R.wordsOnce = asked === 0; R.nothingRedrawn = cards().every((c, i) => c === all[i]);
    for (let y = 0; y < long; y += 1500){ scrollTo({top:y, behavior:"instant"}); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }
    R.sameLength = Math.abs(page.scrollHeight - long) < .06*long;
    far.scrollIntoView({block:"center", behavior:"instant"}); await h.still();
    R.farIsDrawn = seen(far) && far.getBoundingClientRect().height > 200;
    far.querySelector(".pc-act button, .pc-foot button").click(); await h.wait(400);
    R.farWorks = T.dialogBusy();
  };
  S.fullBoard = fullBoard;
  S.fullBoardLaptop = fullBoard;
  /* Tabs work with the arrow keys, Home and End, and only the chosen one is in the Tab order. The cab types do, too. */
  S.arrowKeys = async (T, R, h) => {
    signIn(T); joined(T);
    for (const [view, attr] of [["rides", "rtab"], ["board", "btab"], ["profile", "ptab"]]){
      T.go(view); await h.wait(100);
      const tabs = () => all('[data-view="' + view + '"] [role="tab"]').filter(onScreen), chosen = () => tabs().filter(t => t.getAttribute("aria-selected") === "true"), at = () => tabs().indexOf(document.activeElement);
      const right = i => at() === i && chosen().length === 1 && chosen()[0] === document.activeElement && tabs().every((t, k) => t.tabIndex === (k === i ? 0 : -1)) && one("#" + tabs()[i].getAttribute("aria-controls")).getAttribute("aria-labelledby") === tabs()[i].id;
      const n = tabs().length; tabs()[0].focus();
      press(document.activeElement, "ArrowRight"); const a = right(1);
      press(document.activeElement, "End"); const b = right(n - 1);
      press(document.activeElement, "ArrowRight"); const c = right(0);
      press(document.activeElement, "ArrowLeft"); const d = right(n - 1);
      press(document.activeElement, "Home"); R[view] = n >= 2 && a && b && c && d && right(0);
    }
    T.go("start"); await h.wait(100);
    const cabs = () => all('#sCab [role="radio"]'), on = () => cabs().findIndex(c => c.getAttribute("aria-checked") === "true"), was = on();
    cabs()[was].focus(); press(document.activeElement, "ArrowRight");
    R.cabs = cabs().length === 3 && on() === (was + 1) % 3 && document.activeElement === cabs()[on()];
  };
  /* The emergency contact saved in Profile has a call button in the Safety centre, as Profile and the home page promise. */
  S.emergencyContact = async (T, R, h) => {
    signIn(T); const p = joined(T), calls = () => { T.openSafety(p); const c = all("#dlgBody .sos-calls a").map(a => a.getAttribute("href") + " " + a.textContent.trim()); return c; };
    const first = calls(); R.publicNumbers = first.length === 2 && /^tel:112 /.test(first[0]) && /^tel:181 Call 181 Women/.test(first[1]);
    one("#sosAdd").click(); await h.wait(400); R.leadsToTheForm = T.state.view === "profile" && !one("#dlg").open && document.activeElement === one("#sosName");
    const add = (n, ph) => { one("#sosName").value = n; one("#sosPhone").value = ph; one("#sosForm").requestSubmit(); };
    add("Mom", "12345"); await h.wait(50); R.wrongNumberStays = !T.me.emergency && one("#sosPhone").value === "12345" && document.activeElement === one("#sosPhone");
    add("Mom <b>", "98765 43210"); await h.wait(50);
    R.saved = T.me.emergency.name === "Mom <b>" && T.me.emergency.phone === "+91 98765 43210" && !one("#sosForm") && !!one('#pfSos a[href="tel:+919876543210"]');
    const then = calls(); R.thirdButton = then.length === 3 && then[2] === "tel:+919876543210 Call Mom <b> Your emergency contact" && !one("#sosAdd"); T.closeDialog();
    one("#sosRemove").click(); await h.wait(50); R.removed = !T.me.emergency && !!one("#sosForm") && calls().length === 2; T.closeDialog();
    add("Home", "0135 277 0137"); await h.wait(50); R.landline = T.me.emergency.phone === "01352770137" && calls()[2] === "tel:01352770137 Call Home Your emergency contact";
  };
  /* A message can be read while a box is open: it lies on top of the box, not behind it. */
  /* A pop-up box on a small phone: one outline all the way round, only its words scroll, and nothing sticks out at the side. */
  const boxShape = async (T, R, h) => {
    signIn(T); const box = document.querySelector("#dlg"), p = T.pools.find(x => !T.isDeparted(x) && T.free(x) && !x.women); if (!T.isMember(p)) p.members.push("me");
    for (const [name, open] of [["safety", () => T.openSafety(p)], ["contacts", () => T.openContacts(p)], ["alerts", () => T.openNotify()], ["share", () => T.sharePool(p)]]){
      open(); await h.still(); const css = getComputedStyle(box), r = box.getBoundingClientRect(), words = document.querySelector("#dlgBody");
      R[name] = css.borderTopWidth === "2px" && css.boxShadow !== "none" && getComputedStyle(box.firstElementChild).borderTopWidth === "0px" && box.scrollHeight === box.clientHeight &&
        r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= screenWide() && words.scrollWidth <= words.clientWidth;
      T.closeDialog();
    }
    T.openContacts(p); const row = document.querySelector(".contact-row"), name = row.querySelector(".who b"); row.querySelector(".lock").lastChild.textContent = "Share yours to see theirs"; await h.still();   // the longest words there
    const inside = () => [...row.querySelectorAll("*")].every(x => x.getBoundingClientRect().right <= row.getBoundingClientRect().right - 8);
    R.nameOnOneLine = name.offsetHeight < 26 && inside();
    name.textContent = "Venkatanarasimharajuvaripeta Subrahmanyam"; await h.still(); R.longNameStaysInside = inside() && name.getBoundingClientRect().right <= row.querySelector(".lock").getBoundingClientRect().left;
  };
  /* A name may have 30 letters and a place 120, in one word too: they break, and nothing runs out of its card or makes the page wider. */
  const longWords = async (T, R, h) => {
    signIn(T); const mine = T.pools.filter(x => !T.isDeparted(x) && !T.isMember(x) && T.free(x) && !x.women).slice(0, 2); mine.forEach(p => p.members.push("me"));
    Object.values(T.users).forEach((u, i) => { u.name = "Venkatanarasimharajuvaripeta" + "ABCDEFGHIJ"[i % 10]; }); T.me.name = "Venkatanarasimharajuvaripetaxy";
    T.pools.forEach(p => { p.from = Object.assign({}, p.from, {name:"Dr. Syama Prasad Mookerjee Advanced Medical Sciences Hospital Main Gate"}); p.to = Object.assign({}, p.to, {name:"Venkatanarasimharajuvaripetajunctionrailwaystation"}); });
    // words further right than the nearest box with an edge or a colour, unless they end in "…" or can be scrolled to
    const outside = () => {
      const all = document.createTreeWalker(document.querySelector("dialog[open]") || document.body, NodeFilter.SHOW_TEXT), bad = []; let n;
      while ((n = all.nextNode())){
        const at = n.parentElement; if (!n.textContent.trim() || !at.offsetParent || at.closest("script,style,select,svg,.sr,.sr-only,.lbl,.stack,.page-title")) continue;
        const r = document.createRange(); r.selectNodeContents(n); const right = Math.max(0, ...[...r.getClientRects()].map(q => q.right));
        for (let e = at; e && e !== document.body; e = e.parentElement){
          const c = getComputedStyle(e), cuts = c.overflowX !== "visible"; if (cuts && (c.textOverflow === "ellipsis" || /auto|scroll/.test(c.overflowX))) break;
          if ((cuts || parseFloat(c.borderRightWidth) || c.backgroundColor !== "rgba(0, 0, 0, 0)") && right > e.getBoundingClientRect().right + 1){ bad.push(n.textContent.trim().slice(0, 24) + " in ." + e.className); break; }
          if (cuts) break;
        }
      }
      const w = document.documentElement.scrollWidth; return w > screenWide() ? bad.concat("the page is " + w + " wide") : bad;
    };
    const look = async name => { await h.still(); const bad = outside(); R[name] = !bad.length; if (bad.length) R.where = (R.where || []).concat(name + ": " + bad.slice(0, 3).join(", ")); };
    for (const v of ["explore", "find", "start", "rides", "board", "profile", "admin"]){ T.go(v); await h.until(() => T.state.view === v); T.redraw(); await look(v); }
    T.go("board"); await h.until(() => T.state.view === "board"); for (const tab of ["trip", "split"]){ T.state.boardTab = tab; T.redraw(); await look(tab); } T.state.boardTab = "chat";
    T.go("rides"); await h.until(() => T.state.view === "rides"); T.state.ridesTab = "history"; T.redraw(); await look("history");
    T.toast(T.users[mine[0].host].name + " joined your pool to Venkatanarasimharajuvaripetajunctionrailwaystation.", {label:"Open chat", fn:() => 1}); await look("note");
    for (const [name, open] of [["join", () => T.joinPool(T.pools.find(x => !T.isDeparted(x) && !T.isMember(x) && T.free(x) && !x.women))], ["contacts", () => T.openContacts(mine[0])], ["safety", () => T.openSafety(mine[0])], ["leave", () => T.leavePool(mine[0])]]){ open(); await look(name); T.closeDialog(); }
  };
  S.wordsNarrow = longWords;
  S.wordsLaptop = longWords;
  /* The fare plan on small phones: every name whole, "Host" and "Agreed" under it, and no button that proposes the same plan again. */
  S.planNarrow = async (T, R, h) => {
    signIn(T); const p = T.pools.find(x => !T.isDeparted(x) && !x.women && x.members.length === 3 && T.free(x)); p.members.push("me"); const all = p.members.slice(), others = all.filter(m => m !== "me");
    p.plan = {total:800, amounts:Object.fromEntries(all.map(m => [m, 200])), by:others[0], accepted:others.slice()};
    T.state.boardPool = p.id; T.state.boardTab = "split"; T.go("board"); T.redraw(); await h.still();
    const rows = () => [...document.querySelectorAll(".split-row")], seen = x => !!x && x.offsetParent !== null, whole = x => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= x.closest(".split-row").querySelector(".money").getBoundingClientRect().left;
    R.namesWhole = rows().length === 4 && rows().every(r => whole(r.querySelector(".who > div")) && r.querySelector(".who b").offsetHeight < 26);
    R.agreedShown = rows().filter(r => seen(r.querySelector(".agreed-tag"))).length === 3 && rows().filter(r => seen(r.querySelector(".sp-host"))).length === 1 && rows().every(r => r.offsetHeight < 72);
    const post = document.querySelector("#spPost"), type = (v, who) => { const i = document.querySelector('[data-amt="' + (who || "me") + '"]'); i.value = v; i.dispatchEvent(new Event("input", {bubbles:true})); };
    R.nothingToPropose = !seen(post) && !!document.querySelector("#spAgree"); type("150"); R.changedCanBeProposed = seen(post) && !document.querySelector("#spAgree") && /850|add up/i.test(document.querySelector("#spStatus").textContent);
    type("200.5"); type("199.5", others[0]); R.halfRupees = /add up to ₹801, but the total is ₹800/.test(document.querySelector("#spStatus").textContent); type("200", others[0]);
    type("200"); R.sameAgain = !seen(post) && !!document.querySelector("#spAgree"); document.querySelector("#spAgree").click(); await h.wait(60);
    R.allAgreed = /Everyone agreed/.test(document.querySelector("#spNote").textContent) && !seen(document.querySelector("#spPost"));
  };
  S.boxNarrow = boxShape;
  S.boxLaptop = boxShape;
  /* The QR library's address doesn't answer: the story picture comes all the same, with the link in words. */
  S.storyPatience = async (T, R, h) => {
    const real = window.setTimeout, add = document.head.appendChild; let asked = 0; delete window.qrcode;
    document.head.appendChild = function(x){ if (/qrcode/.test(x.src || "")){ asked++; return x; } return add.call(this, x); };
    window.setTimeout = (f, t, ...a) => real(f, t === 6000 ? 300 : t, ...a);
    const p = T.pools.find(x => !T.isDeparted(x)); let got = null; T.makeStory(p).then(b => { got = b; });
    R.comesAnyway = await h.until(() => got && got.size > 1000, 5000) && asked === 1 && !window.qrcode;
    window.setTimeout = real; document.head.appendChild = add;
  };
  /* A women-only pool isn't open to everyone who scans its code (N10); and the same words never stand there twice. */
  S.shareWomenOnly = async (T, R, h) => {
    signIn(T, "woman"); const says = p => { T.sharePool(p); const t = one("#dlgBody").textContent; T.closeDialog(); return t; };
    R.womenOnly = /and women students can join after signing in/.test(says(T.pools.find(p => p.women && !T.isDeparted(p)))); R.theOthers = /and students can join after signing in/.test(says(T.pools.find(p => !p.women && !T.isDeparted(p))));
    T.toast("The same words."); T.toast("The same words."); R.onlyOnce = all("#toasts .toast").filter(t => t.textContent === "The same words.").length === 1;
  };
  S.toastOverBox = async (T, R, h) => {
    const readable = async () => { await h.still(); const t = one("#toasts .toast"); if (!t) return false; const r = t.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2); return t.contains(hit) && r.bottom <= innerHeight; };
    signIn(T); T.openDialog("Test box", "<p>" + "Hello. ".repeat(900) + "</p>"); T.toast("Can you read this?"); R.overTheBox = await readable();
    T.closeDialog(); await h.wait(50); R.stillThere = await readable();
    T.signOut(); T.requireSignIn(null); T.toast("And this?"); R.overSignIn = await readable(); one("#dlgSignin").close();
  };
  /* ---------- found by picking v56 apart (v57) ---------- */
  const wrongAt = s => { const e = one(s + "-error"); return e && onScreen(e) && document.activeElement === one(s) ? e.textContent : ""; }, type = (s, v) => { one(s).value = v; one(s).dispatchEvent(new Event("input", {bubbles:true})); };
  const pick = async (h, s, n) => { one(s).focus(); one(s).dispatchEvent(new Event("focus")); await h.until(() => one(s + '-list [data-i="' + n + '"]')); one(s + '-list [data-i="' + n + '"]').click(); await h.wait(30); };
  /* What's missing on Start a pool stands at its field, which gets the cursor, and a visitor hears it before being asked to sign in.
     A day or time that nobody picked is never posted: for the way back both start empty. */
  S.startFields = async (T, R, h) => {
    const post = () => one("#startForm").requestSubmit(), day = n => { const d = new Date(Date.now() + n * 86400000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    T.go("start"); await h.wait(100); post(); R.pickup = /Pick where you start/.test(wrongAt("#sFrom")) && !one("#dlgSignin").open;
    await pick(h, "#sFrom", 0); R.goesOnceChosen = !one("#sFrom-error"); post(); R.dropOff = /Pick where you’re going/.test(wrongAt("#sTo"));
    await pick(h, "#sTo", 0); post(); R.samePlace = /same place/.test(wrongAt("#sTo")); await pick(h, "#sTo", 2);
    const good = one("#sDate").value; one("#sDate").value = day(-1); post(); R.dayHasPassed = /has passed/.test(wrongAt("#sDate")); one("#sDate").value = good; one("#sDate").dispatchEvent(new Event("change", {bubbles:true})); R.goesOnceChanged = !one("#sDate-error");
    post(); R.thenSignIn = one("#dlgSignin").open && /your pool goes on the board/.test(one("#siSay").textContent); one("#dlgSignin").close(); await h.wait(50);
    signIn(T); T.go("start"); const p = joined(T); Object.assign(p, {from:Object.assign({}, T.startForm.from), to:Object.assign({}, T.startForm.to)}); T.go("rides"); await h.wait(100);
    one('#ridesList [data-act="return"][data-id="' + p.id + '"]').click(); await h.wait(100);
    R.wayBack = one("#sFrom").value === p.to.name && one("#sTo").value === p.from.name; R.nothingMadeUp = !one("#sDate").value && !one("#sTime").value && all("#startForm .field.ask").length === 2;
    post(); R.asksTheDay = /Pick the day/.test(wrongAt("#sDate")); type("#sDate", day(3)); post(); R.asksTheTime = /Pick the time/.test(wrongAt("#sTime")); const n = T.pools.length; type("#sTime", "10:30"); post(); await h.wait(100);
    R.thenPosted = T.pools.length === n + 1 && T.pools[n].time.getHours() === 10;
  };
  /* "Start this pool" on an empty search takes the search along: both places and the day. The time is still theirs to pick. */
  S.startFromSearch = async (T, R, h) => {
    signIn(T); const places = T.pools.map(p => p.to).concat(T.pools.map(p => p.from)), at = k => places.find(p => p.key === k), d = new Date(Date.now() + 40 * 86400000), day = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    Object.assign(T.state.find, {from:at("isbt"), to:at("airport"), date:day}); T.go("find"); await h.wait(100); const start = one('#findGrid [data-act="startFromFind"]'); R.nothingThere = !!start; if (!start) return;
    start.click(); await h.wait(150); R.placesTaken = T.state.view === "start" && one("#sFrom").value === at("isbt").name && one("#sTo").value === at("airport").name;
    R.dayTaken = one("#sDate").value === day; R.timeAsked = !one("#sTime").value && all("#startForm .field.ask").length === 1; one("#startForm").requestSubmit(); R.saysSo = /Pick the time/.test(wrongAt("#sTime"));
  };
  /* The sign-in box: the ending of the address needn't be typed, six digits are checked without a tap, and what's wrong stands at its field. */
  S.signInFields = async (T, R, h) => {
    const ending = () => onScreen(one(".ending span")), email = () => one("#siEmailForm").requestSubmit(), done = () => one("#siProfileForm").requestSubmit();
    T.requireSignIn(null); await h.wait(80); R.endingShows = ending(); email(); R.empty = /before @stu/.test(wrongAt("#siEmail"));
    type("#siEmail", "someone@gmail.com"); R.goesWhenTyping = !one("#siEmail-error") && !ending(); email(); R.otherAddress = /UPES student email/.test(wrongAt("#siEmail"));
    type("#siEmail", "riya.s"); email(); await h.wait(80); R.endingAdded = one("#siEmail").value === "riya.s@stu.upes.ac.in" && !one("#siCodeForm").hidden && /riya\.s@stu\.upes\.ac\.in/.test(one("#siCodeHint").textContent);
    type("#siCode", "12 34 5"); await h.wait(300); R.waitsForSix = one("#siCode").value === "12345" && !one("#siCodeForm").hidden; one("#siCodeForm").requestSubmit(); R.tooShort = /6 digits/.test(wrongAt("#siCode"));
    type("#siCode", "123456"); R.checkedByItself = await h.until(() => !one("#siProfileForm").hidden); await h.wait(80);
    type("#siName", ""); done(); R.name = /Add the name/.test(wrongAt("#siName")); type("#siName", "Riya S."); done(); R.phone = /mobile number/.test(wrongAt("#siPhone")); type("#siPhone", "90000 00000"); done(); R.agree = /Tick this/.test(wrongAt("#siAgree"));
    one("#siAgree").click(); R.goesWhenTicked = !one("#siAgree-error"); done(); R.signedIn = !!T.me && !one("#dlgSignin").open;
  };
  /* The last step fits a common phone without scrolling: "Finish" used to be cut off. */
  S.signUpNarrow = async (T, R, h) => {
    const font = await h.font();   // with the phone's own font, which stands in until ours is here, the box is a little taller
    T.requireSignIn(null); type("#siEmail", "a.very.long.name.112233@stu.upes.ac.in"); one("#siEmailForm").requestSubmit(); type("#siCode", "123456"); await h.until(() => !one("#siProfileForm").hidden);
    one("#siWho").textContent = "Signing up as a.very.long.name.112233@stu.upes.ac.in."; await h.still(); const box = one("#dlgSignin .dlg-body"), end = one("#siProfileForm button[type=submit]").getBoundingClientRect();
    if (!font) R.font = "didn't come"; else if (screenWide() >= 360) R.fits = box.scrollHeight <= box.clientHeight + 1 && end.bottom <= innerHeight; R.noWider = box.scrollWidth <= box.clientWidth + 1;
    const g = one("#siGender"), c = document.createElement("canvas").getContext("2d"), s = getComputedStyle(g); c.font = s.fontWeight + " " + s.fontSize + " " + s.fontFamily; const room = g.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), need = c.measureText("Prefer not to say").width;
    R.choiceReadable = need <= room + 1; if (!R.choiceReadable || R.fits === false) R.sizes = [box.scrollHeight, box.clientHeight, Math.round(need), Math.round(room)].join(" ");
  };
  /* The offer to post the way back belongs to the chat it came up in: it never covers another page or stands in a box. */
  S.wayBackOffer = async (T, R, h) => {
    const offer = () => all("#chatLog .return-line").length;   // a line among the messages since v57: as a toast it covered the message box
    signIn(T); const list = T.pools.filter(x => !T.isDeparted(x) && !x.women && T.free(x) > 1 && !T.isMember(x) && x.from.key === "bidholi"), join = async p => { T.joinPool(p); one("#confirmJoin").click(); await h.wait(100); }; R.sample = list.length > 1; if (!R.sample) return;
    await join(list[0]); R.comesUp = await h.until(() => offer() === 1) && T.state.view === "board" && !/Coming back/.test(one("#toasts").textContent);
    await join(list[1]); R.onlyTheNewest = offer() === 1; one("#chatLog .return-line button").click(); await h.until(() => T.state.view === "start"); await h.wait(60);
    R.fillsInTheWay = one("#sFrom").value === list[1].to.name && one("#sTo").value === list[1].from.name && !one("#sDate").value;
  };
  /* A pool that leaves within an hour and a half says how soon, and its riders are told to book, full or not. The price is what each
     pays with every seat taken, and says so until they are. */
  S.leavesSoon = async (T, R, h) => {
    signIn(T); const p = T.pools.find(x => !T.isDeparted(x) && !x.women && T.free(x) > 1 && !T.isMember(x) && x.members.length > 1 && x.fare); R.sample = !!p; if (!p) return;
    p.time = new Date(Date.now() + 25 * 60000 - 5000); T.go("find"); await h.wait(100); const card = () => one('#findGrid [data-card="' + p.id + '"]').textContent;
    R.saysHowSoon = /in 25 min/.test(card()); R.ifFull = /each if full/.test(card());
    p.members.push("me"); T.go("rides"); await h.wait(100); const mine = one('#ridesList [data-act="board"][data-id="' + p.id + '"]').closest(".ride"); R.timeToBook = /You leave in 25 min: time to book the cab/.test(mine.textContent);
    T.go("explore"); await h.wait(100); R.numbersOneTapAway = /Leaves in 25 min/.test(one("#homeSide").textContent) && !!one('#homeSide [data-act="contacts"]');
    while (T.free(p) > 0) p.members.push("zz" + p.members.length); T.go("find"); await h.wait(100); T.go("rides"); await h.wait(100); R.full = /Pool complete/.test(one("#ridesList").textContent) && /each(?! if full)/.test(T.poolCard(p));
  };
  /* Every page has its own name in the browser's tab, after the number of unread notices. */
  S.tabNames = async (T, R, h) => {
    const names = []; for (const v of PAGES.concat("admin")){ T.go(v); await h.wait(60); names.push(document.title); }
    R.allDifferent = new Set(names).size === names.length && names.every(n => n.includes("Travel Saathi"));
    signIn(T); T.state.notifs.length = 0; T.go("rides"); await h.wait(60); R.saysThePage = document.title === "My rides | Travel Saathi";
    T.state.notifs.unshift({text:"Aman joined your pool.", at:new Date(), read:false, view:"board", pool:null}); T.redraw(); R.countsUnread = document.title === "(1) My rides | Travel Saathi";
    one("#bellBtn").click(); one("#bellMenu [data-n]").click(); await h.wait(100); R.goesWhenRead = document.title === "Pool chat | Travel Saathi";
    T.go("explore"); await h.wait(60); R.homeAsBefore = document.title === names[0];
    if (!R.allDifferent || !R.goesWhenRead) R.saw = names.concat(document.title).join(" / ");
  };

  /* ---------- what the draft got wrong (v57) ---------- */
  const isoOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), dlgText = () => one("#dlg").open ? one("#dlgBody").innerText.replace(/\s+/g, " ") : "";
  const others = T => T.pools.filter(x => !x.cancelled && !T.isDeparted(x) && !x.women && T.free(x) > 1 && !T.isMember(x) && x.host !== "me");
  /* The box to join tells everything the host wrote, warns when it leaves soon or clashes with another ride, and its button is always on the screen. */
  S.joinFacts = async (T, R, h) => {
    signIn(T); const [p, q, r] = others(T); Object.assign(p, {time:new Date(Date.now() + 25 * 60000 - 3000), note:"Two bags max <b>please</b>", stops:["Prem Nagar", "Ballupur Chowk"], arrival:"Arriving on 12056"});
    const warns = () => all("#dlgBody .join-warn").map(x => x.textContent); T.joinPool(p); const facts = one("#dlgBody .join-facts").innerText;
    R.tellsEverything = [T.users[p.host].name.split(" ")[0], "Prem Nagar, Ballupur Chowk", "12056", "Two bags max <b>please</b>", "seats free"].every(w => facts.includes(w)) && /in total|agree on it/.test(facts) && !one("#dlgBody .join-facts b");
    R.leavesSoon = warns().length === 1 && /It leaves in 25 min\. Can you be at/.test(warns()[0]);
    T.closeDialog(); q.members.push("me"); q.time = new Date(+p.time + 3600000); T.joinPool(p); R.alreadyInOne = warns().length === 2 && warns()[1].includes("already in a pool to " + q.to.name);
    T.closeDialog(); p.time = new Date(Date.now() + 40 * 3600000); T.joinPool(p); R.quietOtherwise = !warns().length;
    one("#joinShare").click(); one("#confirmJoin").click(); await h.wait(60); R.numberIfAsked = p.shareMe === true; T.closeDialog(); r.time = new Date(Date.now() + 60 * 3600000); T.joinPool(r); one("#confirmJoin").click(); await h.wait(60); R.elseNot = r.shareMe === false;
  };
  /* The button says for which day the pool is posted, and a stop that was typed but not added counts. */
  S.publishSaysDay = async (T, R, h) => {
    signIn(T); T.go("start"); await h.wait(60); await pick(h, "#sFrom", 0); await pick(h, "#sTo", 2); type("#sDate", isoOf(new Date(Date.now() + 86400000))); type("#sTime", "04:30");
    R.saysWhen = one('#startForm [type="submit"]').textContent.trim() === "Publish for tomorrow, 4:30 am"; one("#sStop").value = "Prem Nagar"; const n = T.pools.length;
    one("#sShare").click(); one("#startForm").requestSubmit(); await h.wait(80); const p = T.pools[n]; R.typedStopCounts = !!p && p.stops.join() === "Prem Nagar"; R.numberShared = !!p && p.shareMe === true;
  };
  /* The women-only button hides every other pool: Home and Search say so, with the way back. */
  S.womenModeSaysSo = async (T, R, h) => {
    signIn(T, "woman"); T.go("explore"); await h.wait(60); R.quietAtFirst = one("#homeMode").hidden; one("#womenBtn").click(); await h.wait(60);
    const says = s => !one(s).hidden && /Only women-only pools are showing/.test(one(s).textContent); R.onHome = says("#homeMode"); T.go("find"); await h.wait(60); R.inSearch = says("#findMode");
    T.pools.forEach(p => { if (p.women) p.cancelled = true; }); T.redraw(); await h.wait(60); R.emptyCountsTheOthers = /No women-only pools right now/.test(one("#findGrid").textContent) && /But \d+ other pools? (is|are) open/.test(one("#findGrid").textContent);
    one('#findGrid [data-act="allPools"]').click(); await h.wait(60); R.oneTapBack = one("#findMode").hidden && all("#findGrid .pcard").length > 0;
  };
  /* Only women students see women-only pools, whatever an older database still sends. */
  S.womenOnlyForWomen = async (T, R, h) => {
    const w = T.pools.find(p => p.women && !p.cancelled && !T.isDeparted(p)); R.sample = !!w; signIn(T, "man"); const seen = () => !!one('[data-card="' + w.id + '"]') || all("main .pcard.women").length > 0;
    T.go("explore"); await h.wait(60); R.notOnHome = !seen(); T.go("find"); await h.wait(60); R.notInSearch = !seen() && all("#findGrid .pcard").length > 0;
    T.openPool(w.id, "A pool"); R.linkTellsNothing = /isn’t open any more/.test(one("#dlgTitle").textContent) && !dlgText().includes(T.users[w.host].name.split(" ")[0]) && !one("#dlg .pcard.women"); T.closeDialog();
    signIn(T, "woman"); T.go("find"); await h.wait(60); R.womenDo = !!one('#findGrid [data-card="' + w.id + '"]');
  };
  /* The host cancels: the riders keep the pool, why, and what to do now, until they hide it. */
  S.cancelledPool = async (T, R, h) => {
    signIn(T); const [p, like, mine] = others(T); T.pools.forEach(x => { if (x !== p) x.members = x.members.filter(m => m !== "me"); });
    p.members.push("me"); p.time = new Date(Date.now() + 26 * 3600000); Object.assign(like, {from:Object.assign({}, p.from), to:Object.assign({}, p.to), time:new Date(+p.time)}); T.pools.forEach(x => { if (x !== p && x !== like) x.time = new Date(+p.time + 72 * 3600000); });
    p.messages.push({type:"msg", from:p.host, text:"I have to cancel: my <b>train</b> isn’t running", at:new Date()}); p.cancelled = true; mine.host = "me"; mine.members = ["me", "u1"]; mine.cancelled = true;
    const card = () => { const c = all(".ride.gone").filter(e => e.offsetParent); return c.length === 1 ? c[0] : null; }, tap = async a => { card().querySelector('[data-act="' + a + '"]').click(); await h.wait(80); };
    T.go("explore"); await h.wait(80); R.onHome = !!card(); T.go("rides"); await h.wait(80); R.inMyRides = !!card() && /This pool was cancelled/.test(card().textContent);   // one only: not the one I cancelled myself
    R.saysWhy = card().textContent.includes("“my <b>train</b> isn’t running”") && card().querySelectorAll(".gone-why b").length === 1; R.otherPools = /See 1 pool that day/.test(card().textContent);
    await tap("findLike"); R.searchFilledIn = T.state.view === "find" && one("#fFrom").value === p.from.name && one("#fTo").value === p.to.name && T.state.find.date === isoOf(p.time) && !!one('#findGrid [data-card="' + like.id + '"]');
    T.go("rides"); await h.wait(80); await tap("board"); R.chatToRead = T.state.view === "board" && /my <b>train<\/b> isn’t running/.test(one("#chatLog").textContent) && !one("#chatInput");
    p.time = new Date(Date.now() + 50 * 60000); p.stops = ["Prem Nagar"]; T.go("rides"); await h.wait(80); await tap("startLike");   // the same time today, not the two hours from now that an empty form starts with
    R.startsAgain = T.state.view === "start" && one("#sDate").value === isoOf(p.time) && one("#sTime").value === String(p.time.getHours()).padStart(2, "0") + ":" + String(p.time.getMinutes()).padStart(2, "0") && T.startForm.stops.join() === "Prem Nagar";
    T.go("rides"); await h.wait(80); const note = {kind:"cancelled", pool:p.id, text:"This pool was cancelled.", at:new Date(), read:false}; T.state.notifs.push(note); await tap("hidePool"); T.redraw(); R.noticeToo = note.read; R.hides = !card() && localStorage.getItem("ts-hidden").includes(p.id); T.go("explore"); await h.wait(80); R.staysHidden = !card();
  };
  /* Fare plan and Trip are part of the page: nothing scrolls inside them. */
  S.joinBoxNarrow = async (T, R, h) => {   // on a small phone the box is longer than the screen: its button stays in reach
    signIn(T); const [p, q] = others(T), soon = Date.now() + 25 * 60000; Object.assign(p, {time:new Date(soon), note:"Two bags max please, and I’d like to stop for five minutes at the chemist in Prem Nagar", stops:["Prem Nagar", "Ballupur Chowk"], arrival:"Arriving on 12056"}); q.members.push("me"); q.time = new Date(soon + 3600000);
    T.joinPool(p); await h.wait(60); await h.still(); const b = one("#confirmJoin"), at = b.getBoundingClientRect(), box = one("#dlgBody"); R.longerThanTheScreen = box.scrollHeight > box.clientHeight + 40;
    R.buttonOnTheScreen = at.bottom <= innerHeight && b.contains(document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)); if (!R.buttonOnTheScreen) R.saw = Math.round(at.bottom) + " of " + innerHeight;
    box.scrollTop = 9999; await h.wait(60); const last = all("#dlgBody > :not(.dlg-foot)").pop().getBoundingClientRect(); R.nothingBehindIt = last.bottom <= one("#dlgBody .dlg-foot").getBoundingClientRect().top + 1;
  };
  S.chatTabsFit = async (T, R, h) => {
    signIn(T); joined(T); const inside = () => all('[data-view="board"] *').filter(e => e.offsetParent && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map(e => e.id || e.className).join();
    for (const t of ["split", "trip"]){ T.state.boardTab = t; T.go("board"); T.redraw(); await h.wait(60); await h.still(); const panel = one(".chat-panel"); R[t] = !inside() && panel.scrollHeight <= panel.clientHeight + 1 && document.documentElement.scrollHeight > innerHeight; if (!R[t]) R[t + "Saw"] = inside() + " " + document.documentElement.scrollHeight; }
  };
  /* Phones set to large letters (150%): every page still fits the screen. */
  S.largeTextNarrow = async (T, R, h) => {
    signIn(T); joined(T); const wide = [], bigger = () => { const e = all("body *").filter(x => !x.closest("svg") && !x.dataset.big), size = e.map(x => parseFloat(getComputedStyle(x).fontSize)); e.forEach((x, i) => { x.dataset.big = 1; x.style.fontSize = size[i] * 1.5 + "px"; }); };
    for (const v of ["explore", "find", "start", "rides", "board", "profile"]){ T.go(v); await h.wait(80); bigger(); await h.wait(30); const w = Math.max(document.documentElement.scrollWidth, ...all(".topbar *").filter(x => x.offsetParent && !x.closest(".brand")).map(x => Math.ceil(x.getBoundingClientRect().right))); if (w > screenWide()) wide.push(v + " " + w); }
    const f = one("#fFrom").parentNode.getBoundingClientRect(); T.go("find"); await h.wait(60); const l = one('label[for="fFrom"]').getBoundingClientRect(), i = one("#fFrom").getBoundingClientRect(); R.labelBesideField = l.right <= i.left + 1;
    R.fits = !wide.length; if (wide.length) R.saw = wide.join();
  };
  /* Every page has one name, in the menu on laptops and in the tab bar on phones. */
  S.oneNameLaptop = async (T, R, h) => { const tabs = all("#tabNav a").map(a => (a.getAttribute("aria-label") || a.querySelector("span").textContent) + a.hash).join(); R.same = all("#topNav a").map(a => a.querySelector(".lbl").textContent + a.hash).join() === tabs; if (!R.same) R.saw = tabs; };
  /* The map on Start is a still picture under a finger until "Move the pin" is tapped; a move says what it changed and can be taken back. */
  S.mapStill = async (T, R, h) => {
    const layer = () => ({on(){ return this; }, addTo(){ return this; }, remove(){}}), hand = on => ({on:on, enable(){ this.on = true; }, disable(){ this.on = false; }}), maps = [], pins = [];
    window.L = {map(){ const m = Object.assign(layer(), {setView(){ return m; }, fitBounds(){}, invalidateSize(){}, dragging:hand(true), touchZoom:hand(true), doubleClickZoom:hand(true)}); maps.push(m); return m; }, tileLayer:layer, divIcon:x => x,
      marker(at, o){ const k = Object.assign(layer(), {at:{lat:at[0], lng:at[1]}, dragging:hand(o.draggable), does:{}, on(e, f){ this.does[e] = f; return this; }, getLatLng(){ return this.at; }, setLatLng(p){ this.at = {lat:p[0], lng:p[1]}; }}); pins.push(k); return k; }};
    window.fetch = () => Promise.resolve(new Response(JSON.stringify({features:[{geometry:{coordinates:[77.97, 30.42]}, properties:{name:"Forest Road", city:"Dehradun", countrycode:"IN"}}]})));
    Object.defineProperty(T.TOUCH, "matches", {value:true, configurable:true}); T.MAPS.status = "on"; signIn(T); T.go("start"); await h.wait(60); await pick(h, "#sFrom", 0); const was = Object.assign({}, T.startForm.from), says = () => one("#sMapTools").innerText.replace(/\s+/g, " "), button = () => one('#sMapTools [data-map="open"]');
    R.sample = await h.until(() => pins.length === 1 && !one("#sMapBox").hidden); const free = () => [maps[0].dragging.on, maps[0].touchZoom.on, pins[0].dragging.on].join();
    R.still = free() === "false,false,false" && button().textContent === "Move the pin"; await h.wait(60); one("#sMapBox").scrollIntoView({block:"center"}); await h.wait(60); button().click(); R.opens = free() === "true,true,true" && button().textContent === "Done";
    pins[0].at = {lat:was.lat + 0.0045, lng:was.lng}; pins[0].does.dragend(); R.saysWhat = await h.until(() => /Pickup moved 500 m, and is now called “Forest Road”/.test(says())) && one("#sFrom").value === "Forest Road";
    one('#sMapTools [data-map="from"]').click(); await h.wait(60); R.backAgain = one("#sFrom").value === was.name && T.startForm.from.lat === was.lat && !/moved/.test(says()); button().click(); R.stillAgain = free() === "false,false,false";
    Object.defineProperty(T.TOUCH, "matches", {value:false, configurable:true}); T.renderView(); await h.wait(60); R.freeWithAMouse = free() === "true,true,true" && !button();
  };
  /* Our own places stay in the list while the search is asked, villages are found in every spelling, and far away only comes last. */
  S.addressList = async (T, R, h) => {
    const asked = []; let give = null; const place = (name, lat, lng, more) => ({geometry:{coordinates:[lng, lat]}, properties:Object.assign({name:name, countrycode:"IN", osm_key:"highway"}, more)});
    window.fetch = u => { asked.push(String(u)); return give ? Promise.resolve(new Response(JSON.stringify({features:give(/bbox/.test(u))}))) : new Promise(() => {}); };
    T.MAPS.status = "on"; signIn(T); T.go("start"); await h.wait(60); const box = one("#sFrom"), list = () => all("#sFrom-list li").map(l => (l.querySelector("b") || l).textContent), typed = async (w, ready) => { box.focus(); type("#sFrom", ""); await h.until(() => list()[0] === "Common places"); type("#sFrom", w); return h.until(ready); };
    R.ownStay = await typed("bidholi", () => asked.length === 1 && list().length > 1) && list()[0] === "Bidholi campus" && list().pop() === "Searching more places…"; R.nearFirst = /bbox=77\.5,29\.7,78\.7,30\.8/.test(asked[0]);
    give = near => near ? [place("Paundha", 30.378, 77.978, {osm_key:"place"}), place("Paundha Road", 30.379, 77.977)] : [place("Pondha", 18.5, 73.9, {osm_key:"place", state:"Maharashtra"})]; const missed = [], far = () => list().includes("Search all of India");
    for (const w of ["pondha", "Poundha", "paunda", "ponda"]) if (!(await typed(w, far)) || list()[0] !== "Pondha") missed.push(w + ": " + list()[0]); R.everySpelling = !missed.length; if (missed.length) R.saw = missed.join();
    R.onlyOnce = !list().includes("Paundha") && list().includes("Paundha Road"); all("#sFrom-list [data-i]").pop().click(); R.farLast = await h.until(() => /^Pondha/.test(list()[1] || "") && !far()) && !/bbox/.test(asked[asked.length - 1]);
    give = near => near ? [] : [place("Zirakpur", 30.64, 76.82)]; R.farByItself = await typed("zirak", () => list()[0] === "Zirakpur");
  };
  /* You share your number and someone else doesn't: one tap asks for it in the chat. */
  S.askNumber = async (T, R, h) => {
    signIn(T); const p = joined(T); p.shareMe = true; p.members.forEach(m => { if (m !== "me") T.users[m] = Object.assign({}, T.users[m], {share:true}); }); T.openContacts(p); R.notWhenAllShare = !one("#askNumber"); T.closeDialog();
    T.users[p.host].share = false; p.shareMe = false; T.openContacts(p); R.notBeforeYou = !one("#askNumber"); T.closeDialog(); p.shareMe = true; T.openContacts(p); R.offers = /Waiting for them/.test(dlgText()) && !!one("#askNumber");
    one("#askNumber").click(); await h.wait(80); const last = p.messages.filter(m => m.type === "msg" && m.from === "me").pop(); R.asksInTheChat = T.state.view === "board" && T.state.boardPool === p.id && !one("#dlg").open && !!last && /share your number/.test(last.text) && one("#chatLog").textContent.includes(last.text);
  };

  /* ---------- another time for a pool, and messages that ring (v58) ---------- */
  const on = (days, hh, mm) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hh, mm, 0, 0); return d; }, toasts = () => one("#toasts").textContent;
  /* Dev's pool with Rohan: the student's own (then Riya is in it too), or one that they ride along in. */
  const devs = (T, host, time) => { const p = T.pools.find(x => x.devs || x.host === "u3" && !x.cancelled), who = host === "me" ? ["me", "u13", "u2"] : ["u3", "u13", "me"];
    Object.assign(p, {devs:true, host:host, members:who, time:time, messages:[], moves:[], okAt:{}}); who.forEach(m => { p.okAt[m] = time; }); T.state.boardPool = p.id; T.state.boardTab = "chat"; return p; };
  /* The host's box: puts a time in it (and a day), taps the button, and gives back what stands at the field. */
  const moveBox = {go:() => one('#moveForm button[type="submit"]'), at:d => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"),
    set(v, day){ if (day != null){ if (one("#mvDayBox").hidden) one("#mvOther").click(); type("#mvDay", day); } type("#mvTime", v); },
    no(v, day){ this.set(v, day); this.go().click(); const e = one("#moveForm .field-error"); return e ? e.textContent : ""; }};
  const lastInChat = () => one("#chatLog").lastElementChild;
  /* The host moves the pool: the box says who hears of it and what the tap does, and afterwards who hasn't answered yet. */
  S.moveHost = async (T, R, h) => {
    const held = [], real = window.setTimeout; window.setTimeout = (f, t, ...a) => t === 3000 || t === 5500 ? held.push(f) : real(f, t, ...a);   // the riders' answers, one after another when the check says so
    signIn(T); const p = devs(T, "me", on(1, 16, 30)), ride = () => all("#ridesList .ride").find(r => r.querySelector('[data-act="move"]')), open = async () => { ride().querySelector('[data-act="move"]').click(); await h.wait(40); };
    T.go("rides"); await h.wait(60); await open(); R.saysNow = one("#dlgTitle").textContent === "Change the time" && /Kandoli campus to Dehradun railway station, tomorrow\. Now at 4:30 pm\./.test(dlgText()); R.whoHears = /Rohan and Riya hear about it at once: on the phone, by email and in the chat\./.test(dlgText());
    R.sameTime = /That’s the time it has now/.test(moveBox.no("16:30")); R.noTime = moveBox.no("") === "Pick the new time.";
    moveBox.set("17:15"); R.buttonSaysIt = moveBox.go().textContent === "Move to 5:15 pm" && !one("#moveForm .field-error"); one("#moveForm [data-close]").click(); await h.wait(40); R.keeps = +p.time === +on(1, 16, 30) && !p.moves.length;
    await open(); moveBox.set("17:15"); moveBox.go().click(); await h.wait(60); R.moved = +p.time === +on(1, 17, 15) && !one("#dlg").open && /Moved to 5:15 pm\. Rohan and Riya are told\./.test(toasts());
    R.whoIsMissing = /New time: no answer yet from Rohan and Riya\./.test(ride().textContent); held.shift()(); R.oneLeft = /New time: no answer yet from Riya\./.test(ride().textContent);
    T.go("board"); await h.wait(60); R.inTheChat = /You moved the pool from 4:30 pm to 5:15 pm\./.test(one("#chatLog").textContent) && /no answer yet from Riya/.test(lastInChat().textContent);
    held.shift()(); await h.wait(30); R.allSaidYes = !all("[data-moved]").some(onScreen) && T.state.notifs.some(n => /^Everyone in your pool .+ is fine with the new time\.$/.test(n.text));
    await h.until(() => !one("#toasts .toast"), 100); T.state.boardTab = "trip"; T.redraw(); await h.wait(40); one('#boardBody [data-act="move"], [data-view="board"] [data-act="move"]').click(); await h.wait(40); R.alsoInTheChat = one("#dlg").open && /Now at 5:15 pm/.test(dlgText());
  };
  /* What the box refuses, in the words of the database: nobody may miss the cab. */
  S.moveRules = async (T, R, h) => {
    signIn(T); const now = Date.now(), min = n => new Date(now + n * 60000), p = devs(T, "me", min(90)); T.openMove(p); R.laterOnly = /It leaves in less than 2 hours, so it can only move later\./.test(dlgText());
    R.notEarlier = /it can only move later\. Nobody should miss the cab/.test(moveBox.no(moveBox.at(min(60)))); R.laterIsFine = moveBox.no(moveBox.at(min(100))) === "" && !one("#dlg").open && moveBox.at(p.time) === moveBox.at(min(100));
    devs(T, "me", min(300)); T.openMove(p); R.noticeNeeded = moveBox.no(moveBox.at(min(60))) === "An earlier time needs 2 hours’ notice, so that nobody misses the cab.";
    p.members = ["me"]; T.openMove(p); R.nobodyToTell = /Nobody has joined yet, so nobody has to be told\./.test(dlgText()) && !one("#moveForm .join-warn"); R.passed = moveBox.no(moveBox.at(min(-30))) === "That time has passed. Pick a later one."; R.aloneAnyTime = moveBox.no(moveBox.at(min(60))) === "" && !one("#dlg").open;
    /* just over midnight the day follows by itself, and any other day is one tap away */
    devs(T, "me", on(1, 23, 50)); T.openMove(p); moveBox.set("00:35"); R.nextDay = /^Move to \w{3}, \d+ \w+, 12:35 am$/.test(moveBox.go().textContent); moveBox.go().click(); R.overMidnight = +p.time === +on(2, 0, 35); T.go("board"); await h.wait(50); R.bothDays = /You moved the pool from \w{3}, \d+ \w+, 11:50 pm to \w{3}, \d+ \w+, 12:35 am\./.test(one("#chatLog").textContent);
    devs(T, "me", on(1, 16, 30)); T.openMove(p); one("#mvOther").click(); R.dayIsThere = one("#mvDay").value === isoOf(on(1, 16, 30)) && document.activeElement === one("#mvDay") && !onScreen(one("#mvOther")); R.noDay = moveBox.no("16:30", "") === "Pick the day.";
    moveBox.set("16:30", isoOf(on(5, 0, 0))); R.anotherDay = /^Move to \w{3}, \d+ \w+, 4:30 pm$/.test(moveBox.go().textContent); moveBox.go().click(); R.movedDays = +p.time === +on(5, 16, 30);
    /* three times, then it's over */
    p.moves = [1, 2].map(i => ({at:min(-i), was:on(1, 16, 30)})); T.leavePool(p); one('#dlgBody [data-act="move"]').click(); await h.wait(40); R.onceMore = one("#dlgTitle").textContent === "Change the time" && /It can move once more\./.test(dlgText());
    p.moves.push({at:min(-3), was:on(1, 16, 30)}); T.openMove(p); R.thatsTheLimit = /has moved 3 times already, and that’s the limit/.test(dlgText()) && !one("#mvTime"); one('#dlgBody [data-act="leave"]').click(); await h.wait(40); R.cancelInstead = one("#dlgTitle").textContent === "Cancel this pool?" && !one('#dlgBody [data-act="move"]');
  };
  /* A rider is asked below the last message, on the ride and on Home, and the question goes with the answer. */
  S.movedRider = async (T, R, h) => {
    signIn(T); const p = devs(T, "u3", on(1, 16, 30)); T.moveHere(p, on(1, 17, 15)); T.go("explore"); await h.wait(60); const ticket = () => one("#homeSide .next-ride"), asked = () => [ticket, () => one("#ridesList .ride .moved"), () => one("#chatLog .moved")].map(f => f());
    R.onHome = /Tomorrow, 5:15 pm\s*Dev moved it from 4:30 pm\. Does that still work\?/.test(ticket().textContent) && ticket().querySelector("[data-board]").textContent === "Answer"; ticket().querySelector("[data-board]").click(); await h.wait(60); await h.still();
    const card = lastInChat().getBoundingClientRect(), log = one("#chatLog").getBoundingClientRect(); R.lastInTheChat = T.state.view === "board" && lastInChat().matches(".moved") && card.bottom <= log.bottom && card.top >= log.top; R.asks = /^Dev moved this pool to 5:15 pmIt was 4:30 pm, tomorrow\. Does that still work for you\?/.test(lastInChat().textContent);
    T.go("rides"); await h.wait(60); const ride = one("#ridesList .ride .moved").closest(".ride"), leave = () => ride.querySelectorAll('[data-act="leave"]').length; R.oneWayOut = leave() === 1 && ride.querySelectorAll(".btn-primary").length === 1; ride.querySelector('.moved [data-act="leave"]').click(); await h.wait(40); R.leaves = one("#dlgTitle").textContent === "Leave this pool?"; T.closeDialog();
    ride.querySelector('.moved [data-act="timeOk"]').click(); await h.wait(60); R.saysThanks = /Good\. Dev sees that it works for you\./.test(toasts()); R.goesOnTheRide = !one("#ridesList .moved") && leave() === 1; T.go("board"); await h.wait(60); R.goesInTheChat = !one("#chatLog .moved") && /Dev moved the pool from 4:30 pm to 5:15 pm\./.test(one("#chatLog").textContent);
    T.go("explore"); await h.wait(60); R.goesOnHome = !/moved it/.test(ticket().textContent) && ticket().querySelector("[data-board]").textContent === "Open chat";
    T.moveHere(p, on(1, 18, 0)); R.asksAgain = T.askedMe(p); T.moveHere(p, on(1, 17, 15)); R.notWhenBack = !T.askedMe(p); T.moveHere(p, on(1, 18, 0)); p.time = new Date(Date.now() - 60000); R.notOnceItLeft = !T.askedMe(p);
  };
  /* Where the phone is small or the browser's bars leave little height, the whole question still stands in the chat, and so does what the
     rider writes about it. */
  S.movedNarrow = async (T, R, h) => {
    signIn(T); all(".demo-note").forEach(n => { n.style.display = "none"; }); const p = devs(T, "u3", on(1, 16, 30)); T.moveHere(p, on(1, 17, 15)); T.go("board"); await h.wait(60); await h.still();
    const box = e => e.getBoundingClientRect(), inside = e => box(e).top >= box(one("#chatLog")).top - 1 && box(e).bottom <= box(one("#chatLog")).bottom + 1, btns = () => [...lastInChat().querySelectorAll(".btn")];
    R.wholeQuestion = lastInChat().matches(".moved") && inside(lastInChat()); R.sideBySide = btns().length === 2 && box(btns()[0]).top === box(btns()[1]).top && btns().every(b => box(b).height >= 40 && b.scrollWidth <= b.clientWidth);
    type("#chatInput", "5:15 is too late for me"); one("#composer").requestSubmit(); await h.wait(60); await h.still(); const mine = all("#chatLog .msg.me .bubble").pop(); R.ownWords = mine.textContent === "5:15 is too late for me" && inside(mine) && inside(lastInChat());
    T.toast("That didn’t work. Try again."); await h.still(); R.wordsAboveTheBox = box(all("#toasts .toast").pop()).bottom <= box(one("#chatFoot")).top;
    lastInChat().querySelector('[data-act="timeOk"]').click(); await h.wait(60); await h.still(); R.repliesAreBack = !one("#chatLog .moved") && onScreen(one(".quick"));
  };
  /* The question, the host's line and the host's box can be read in both looks, by day and in the dark. */
  S.readableMoved = async (T, R, h) => {
    for (const who of ["man", "woman"]) for (const theme of ["light", "dark"]){
      signIn(T, who); document.documentElement.setAttribute("data-theme", theme); T.go("explore"); await h.wait(100); await h.still();   // colours fade over: measure after
      const found = [], see = async where => { await h.wait(60); await h.still(); window.__readable(document.body).forEach(x => found.push(where + ": " + x)); };
      const p = devs(T, "u3", on(1, 16, 30)); T.moveHere(p, on(1, 17, 15)); for (const v of ["board", "rides", "explore"]){ T.go(v); await see(v + ", rider"); }
      devs(T, "me", on(1, 16, 30)); T.moveHere(p, on(1, 17, 15)); for (const v of ["board", "rides"]){ T.go(v); await see(v + ", host"); }
      T.openMove(p); one("#mvOther").click(); await see("the box"); moveBox.no("17:15"); await see("the box with a mistake"); T.closeDialog();
      R[who + theme] = !found.length; if (found.length) R[who + theme + "Faint"] = found.slice(0, 6).join(" | ");
    }
    document.documentElement.removeAttribute("data-theme");
  };
  /* In the demo the host of the first pool someone joins moves it once, so that the question can be seen and answered. */
  S.demoMoves = async (T, R, h) => {
    signIn(T); const p = devs(T, "u3", on(1, 16, 30)); T.go("find"); await h.wait(60); T.simulateMove(p, 30); R.saysSo = await h.until(() => /Dev P\.? moved your pool to 5:15 pm\./.test(one("#news").textContent)); R.inTheBell = T.state.notifs.some(n => /^Dev P\.? moved the pool Kandoli campus → Dehradun railway station to 5:15 pm \(\w{3}, \d+ \w+\)\. It was 4:30 pm\. Does that still work for you\?$/.test(n.text));
    one("#news button").click(); await h.wait(60); R.leadsThere = T.state.view === "board" && T.state.boardPool === p.id && !!one("#chatLog .moved"); T.simulateMove(p, 10); await h.wait(80); R.onlyOnce = p.moves.length === 1;
    /* what is settled isn't new any more: opened from the line, answered, and after leaving everything about that pool */
    const list = T.state.notifs, news = kind => { const n = {kind:kind, pool:p.id, text:"Dev did something.", at:new Date(), read:false}; list.push(n); return n; }; R.openedIsRead = list.length > 0 && list.every(n => n.read);
    const asked = news("moved"), plan = news("plan"), other = Object.assign(news("moved"), {pool:"another"}); one('#chatLog [data-act="timeOk"]').click(); R.answeredIsRead = asked.read && !plan.read && !other.read && /, 2 unread/.test(one("#bellBtn").getAttribute("aria-label"));
    T.leavePool(p); one("#confirmLeave").click(); R.leftIsRead = plan.read && !other.read && /, 1 unread/.test(one("#bellBtn").getAttribute("aria-label"));
  };
  /* Messages on the phone have one switch, right under the phone notifications, and it's on from the start. */
  S.chatSwitch = async (T, R, h) => {
    signIn(T); T.go("profile"); await h.wait(80); const names = all("#pfTab .toggle-card").filter(onScreen).map(c => c.querySelector("b").textContent), i = names.indexOf("Messages in my pools"), box = () => one("#prChats");
    R.itsPlace = names[i - 1] === "Phone notifications" && names[i + 1] === "Email me when someone joins my pool"; R.onAtFirst = box().checked && T.me.chats === true; box().click(); R.off = T.me.chats === false && /Your phone stays quiet about messages/.test(toasts()); T.redraw(); R.staysOff = !box().checked;
    box().click(); R.onAgain = T.me.chats === true && /Your phone tells you when a co-rider writes/.test(toasts()); R.asTheEmailsCallIt = names.includes("Email me a reminder before my trips, and when one is cancelled or moved"); one("#pushTest").click(); R.testInTheDemo = /This is the demo/.test(toasts());
  };
  /* ---------- ride day (v59) ---------- */
  const HERE = "I’m at the pickup point 📍", LATE = "Running 5 min late ⏳", CAB = "Cab’s here 🚕";
  /* Dev's pool with Riya, Rohan and the student, leaving in so many minutes. said: [who, what, how many minutes ago] */
  const rideSoon = (T, mins, said) => { const p = devs(T, "u3", new Date(Date.now() + mins * 60000 - 5000)); p.members = ["u3", "u2", "u13", "me"];
    p.messages = (said || []).map(s => ({type:"msg", from:s[0], text:s[1], at:new Date(Date.now() - s[2] * 60000)})); return p; };
  const crewWords = root => all(root + " .crew-now li").map(li => li.querySelector("b").textContent + ": " + li.querySelector("small").textContent).join(", ");
  /* The demo's co-riders answer after 3 seconds and type for 1.4: here one after another, when the check says so. */
  const heldTimers = () => { const held = [], real = window.setTimeout; window.setTimeout = (f, t, ...a) => t === 3000 || t === 1400 ? held.push(f) : real(f, t, ...a); return () => { const f = held.shift(); if (f) f(); return !!f; }; };
  /* From an hour before, Home's ticket says who's at the pickup: what people said in the chat, the newest thing counts. */
  S.rideDay = async (T, R, h) => {
    const next = heldTimers(); signIn(T); const ticket = () => one("#homeSide .next-ride"), act = n => ticket().querySelector('[data-act="' + n + '"]'), crew = () => crewWords("#homeSide"), mine = p => p.messages.filter(m => m.from === "me").map(m => m.text).join("|");
    const see = async (mins, said, more) => { const p = rideSoon(T, mins, said); if (more) more(p); T.go("explore"); T.redraw(); await h.wait(20); return p; };
    let p = await see(25, [["u3", HERE, 9], ["u2", LATE, 3]]); R.whoIsThere = crew() === "Dev: At the pickup, Riya: 5 min late, Rohan: No word yet, You: Not there yet"; R.howLong = /^Your next rideLeaves in 25 min/.test(ticket().textContent);
    R.dots = all("#homeSide .cn-face").map(f => f.className.split(" ")[1]).join() === "here,late,none,none"; R.numbersStay = !!act("contacts") && !!ticket().querySelector('[data-board="' + p.id + '"]');
    const is = t => (T.saysWhere(t) || {}).is || "", min = t => (T.saysWhere(t) || {}).min;
    R.typedByHand = ["I'm here", "here!", "i am at the pickup", "Im at the pick up point."].every(t => is(t) === "here") && ["The cab is here", "cab has arrived"].every(t => is(t) === "cab") && min("Sorry, running 10 minutes late") === 10 && min("5 mins late") === 5 && min("running late") === 0;
    R.onlyAsAFact = ["I’m at the pickup point in 5 min", "Cab’s here?", "I’m here?", "Who’s here", "not here yet", "Is the cab here", "Don’t be late", "late", "Reached home"].every(t => !is(t));
    await see(25, [["u2", LATE, 9], ["u2", HERE, 2], ["u13", HERE, 9], ["u13", "Running 10 min late ⏳", 1]]); R.newestCounts = /Riya: At the pickup, Rohan: 10 min late/.test(crew());
    await see(62); R.notEarlier = !crew() && !!ticket().querySelector(".nr-foot"); await see(59); R.fromAnHourBefore = !!crew(); await see(25, [["u3", HERE, 130]]); R.notOldWords = /Dev: No word yet/.test(crew()); await see(25, [], q => { q.members = ["me"]; q.host = "me"; }); R.notAlone = !crew();
    /* one tap says it, and the second half of a double tap doesn't say more */
    p = await see(25, [["u3", HERE, 9]]); act("imHere").click(); if (act("cabHere")) act("cabHere").click(); await h.wait(30); R.oneTap = mine(p) === HERE && /You: At the pickup/.test(crew()) && /Your co-riders know that you’re here\./.test(toasts()); R.thenTheCab = !act("imHere") && !!act("cabHere");
    next(); next(); await h.wait(20); R.demoRiaArrives = /Riya: At the pickup, Rohan: No word yet/.test(crew()); await h.wait(1250); act("cabHere").click(); await h.wait(30); R.cabToo = mine(p) === HERE + "|" + CAB && ticket().querySelector(".nr-tag").textContent === "Cab’s here" && !act("cabHere") && !act("imHere") && !!act("contacts");
    p = await see(25, [["u2", CAB, 1]]); R.cabIsWaiting = /Riya says the cab is here\./.test(ticket().textContent) && !!act("imHere") && /Riya: At the pickup/.test(crew());
    /* how late, before it's said */
    p = await see(25); act("imLate").click(); await h.wait(20); R.asksHowLate = one("#dlg").open && all("#dlgBody [data-late]").map(b => b.textContent).join() === "5 min,10 min,15 min,20 min" && !mine(p); one('#dlgBody [data-late="10"]').click(); await h.wait(30); R.saysHowLate = mine(p) === "Running 10 min late ⏳" && /You: 10 min late/.test(crew()) && !!act("imHere") && !one("#dlg").open;
    act("imLate").click(); await h.wait(20); one("#lateChat").click(); R.orInWords = await h.until(() => T.state.view === "board" && document.activeElement === one("#chatInput"));
    await see(-12, [["u2", LATE, 20]]); R.notForever = /Riya: Running late/.test(crew());
    /* a question about a new time comes first; what was said for quite another time doesn't count */
    p = await see(25, [["u3", HERE, 9]]); T.moveHere(p, new Date(+p.time + 600000)); T.redraw(); R.questionFirst = !crew() && ticket().querySelector("[data-board]").textContent === "Answer"; ticket().querySelector("[data-board]").click(); await h.wait(60); one('#chatLog [data-act="timeOk"]').click(); T.go("explore"); await h.wait(20); R.aLittleLater = /Dev: At the pickup/.test(crew());
    await see(50, [["u3", HERE, 9]], q => { q.moves = [{at:new Date(Date.now() - 300000), was:new Date(+q.time - 45 * 60000)}]; }); R.muchLater = /Dev: No word yet/.test(crew());
    /* it's over once somebody has arrived, or 20 minutes after the cab came or everyone was there */
    const over = async (mins, said) => { await see(mins, said); return !crew() && /Planned for/.test(ticket().textContent); }, everyone = n => ["u3", "u2", "u13", "me"].map(m => [m, HERE, n]);
    R.lateIsStillOn = !(await over(-15, [["u3", HERE, 30]])); R.overWhenReached = await over(-15, [["u3", "Reached, thanks all 🙌", 1]]); R.overAfterTheCab = await over(-15, [["u3", CAB, 22]]) && !(await over(-15, [["u3", CAB, 10]])); R.overOnceAllLeft = await over(-22, everyone(40)) && !(await over(-15, everyone(40)));
  };
  /* The same stands on top of the chat, and what somebody is typing or reading stays as it is. */
  S.rideDayChat = async (T, R, h) => {
    signIn(T); const p = rideSoon(T, 61, [["u3", HERE, 9]]), bar = () => one("#crewBar .crew-bar"), quick = () => all(".quick .chip").map(b => b.textContent), says = (m, t) => { p.messages.push({type:"msg", from:m, text:t, at:new Date()}); T.redraw(); }, title = () => bar().querySelector(".cb-words").textContent;
    for (let i = 0; i < 12; i++) p.messages.unshift({type:"msg", from:"u13", text:"An older message, number " + i, at:new Date(Date.now() - (60 + i) * 60000)}); T.go("board"); await h.wait(60); const box = one("#chatInput"), log = one("#chatLog"), end = () => log.scrollHeight - log.scrollTop - log.clientHeight < 3;
    R.notYet = !bar() && quick()[0] === "I’ll book the cab 🙋"; box.focus(); type("#chatInput", "Which gate"); p.time = new Date(Date.now() + 25 * 60000 - 5000); p.okAt.me = p.time; T.redraw(); await h.wait(60); await h.still();
    R.comesUp = title() === "1 of 4 is at the pickupLeaves in 25 min" && crewWords("#crewBar") === "Dev: At the pickup, Riya: No word yet, Rohan: No word yet, You: Not there yet" && bar().open; R.repliesFirst = quick().slice(0, 3).join() === [HERE, CAB, LATE].join() && quick().length === 6; R.typingStays = one("#chatInput") === box && box.value === "Which gate" && document.activeElement === box; R.newestInSight = end();
    says("u2", HERE); await h.still(); R.counts = title() === "2 of 4 are at the pickupLeaves in 25 min" && box.value === "Which gate" && end(); bar().querySelector("summary").click(); await h.wait(60); await h.still(); R.closes = !bar().open && end(); says("u13", LATE); R.staysClosed = !bar().open; bar().querySelector("summary").click(); await h.wait(60); T.redraw(); await h.still(); R.opensAgain = bar().open && end();
    // the room changes without a new message, as when the font arrives late: the newest one stays in sight, and whoever reads older ones stays there
    const room = async px => { one("#crewBar").style.paddingBottom = px; await h.wait(60); await h.still(); }; await room("40px"); R.lessRoom = end(); await room(""); R.andMore = end(); log.scrollTop = 0; await h.wait(60); await room("40px"); await room(""); R.readsOlderOnes = log.scrollTop === 0; log.scrollTop = log.scrollHeight; await h.wait(60);
    all(".quick .chip")[0].click(); await h.wait(30); R.mine = /^3 of 4/.test(title()); says("u13", HERE); R.everyone = /^All 4 are at the pickup/.test(title()); says("u13", CAB); R.cab = /Cab’s here$/.test(title()); p.members = ["u3", "me"]; T.redraw(); R.two = /^You’re both at the pickup/.test(title());
    says("u3", "Reached, thanks all 🙌"); R.notBeforeItLeft = !!bar(); p.time = new Date(Date.now() - 60000); p.okAt.me = p.time; says("u3", "Reached, thanks all 🙌"); R.goes = !bar() && quick().join() === "I paid for the cab 💸,Reached, thanks all 🙌";
  };
  /* On small phones "I'm here" is on the first screen, also with six in the cab, and on top of the chat it takes one line. */
  S.rideDayNarrow = async (T, R, h) => {
    await h.font(); signIn(T); all(".demo-note").forEach(n => { n.style.display = "none"; }); const p = rideSoon(T, 25, [["u3", HERE, 9], ["u2", LATE, 3]]), size = e => e.getBoundingClientRect(), wide = () => document.documentElement.scrollWidth <= innerWidth, cut = root => all(root + " .btn, " + root + " .crew-now b, " + root + " .crew-now small").some(e => e.scrollWidth > e.clientWidth + 1);
    for (const n of [4, 6]){
      if (n === 6) Object.assign(p, {cab:"suv", members:["u3", "u2", "u13", "u7", "u4", "me"]}); T.go("explore"); T.redraw(); scrollTo(0, 0); await h.still();
      const here = size(one('#homeSide [data-act="imHere"]')), bar = size(one("#tabNav")); R["inSight" + n] = here.top > 0 && here.bottom <= bar.top; if (!R["inSight" + n]) R["places" + n] = [here.top, here.bottom, bar.top].map(Math.round).join(); R["fits" + n] = wide() && !cut("#homeSide"); R["easyToTap" + n] = all("#homeSide .btn").every(b => size(b).height >= 40);
      T.go("board"); await h.wait(60); await h.still(); const strip = one(".crew-bar"); R["closed" + n] = !strip.open; R["oneLine" + n] = size(strip).height <= 58; R["room" + n] = one("#chatLog").clientHeight >= 90; if (!R["room" + n] || !R["oneLine" + n]) R["heights" + n] = [size(strip).height, one("#chatLog").clientHeight].map(Math.round).join();
      strip.querySelector("summary").click(); await h.wait(60); await h.still(); R["opens" + n] = one(".crew-bar").open && wide() && !cut("#crewBar") && onScreen(one("#chatInput")); one(".crew-bar summary").click(); await h.wait(60);
    }
  };
  /* The same phones without signal: the band, the saved ticket with its numbers and the chat all fit, and the chat loses no room to the band. */
  S.noSignalNarrow = async (T, R, h) => {
    await h.font(); signIn(T); all("[data-demo]").forEach(n => { n.style.display = "none"; }); const p = rideSoon(T, 25, [["u3", HERE, 9]]), size = e => e.getBoundingClientRect(), wide = () => document.documentElement.scrollWidth <= innerWidth; T.me.contact = T.me.contact || {}; T.me.contact.phone = true;
    T.go("board"); await h.wait(60); await h.still(); const before = one("#chatLog").clientHeight; T.go("explore"); one("#demoSignal").click(); scrollTo(0, 0); await h.wait(60); await h.still();
    const band = size(one("#netNote")); R.band = band.top >= size(one("header")).bottom - 1 && band.height < 86 && wide(); if (!R.band) R.bandIs = [band.top, size(one("header")).bottom, band.height, document.documentElement.scrollWidth, innerWidth].map(Math.round).join(); R.ticket = /Saved on this phone|Saved on this computer/.test(one("#homeSide").textContent) && all("#homeSide .btn, #homeSide .nr-call > span, #homeSide .nr-meet span").every(e => e.scrollWidth <= e.clientWidth + 1);
    R.easyToTap = all("#homeSide .btn, #homeSide a.btn").every(b => size(b).height >= 40); T.go("board"); await h.wait(60); await h.still(); const now = one("#chatLog").clientHeight;
    R.oneLine = onScreen(one("#netNote")) && size(one("#netNote")).height <= 46 && /^No connection\. Saved at/.test(one("#netNote").textContent.trim()); R.noStrip = !one(".crew-bar"); R.sameRoom = now >= before; R.aboveTheBar = size(one("#composer")).bottom <= size(one("#tabNav")).top && wide(); if (!R.sameRoom || !R.aboveTheBar) R.heights = [before, now, size(one("#composer")).bottom, size(one("#tabNav")).top].map(Math.round).join();
  };
  /* On a laptop the ticket stands beside the search as always, and the chat has the faces open. */
  S.rideDayLaptop = async (T, R, h) => {
    await h.font(); signIn(T); const p = rideSoon(T, 25, [["u3", HERE, 9], ["u2", LATE, 3]]), size = e => e.getBoundingClientRect(); T.go("explore"); T.redraw(); await h.still();
    R.besideTheSearch = size(one("#homeSide")).left > size(one(".home-main")).right - 1; R.fits = all("#homeSide .btn, #homeSide .crew-now b, #homeSide .crew-now small").every(e => e.scrollWidth <= e.clientWidth + 1); T.go("board"); await h.wait(60); await h.still(); R.facesOpen = one(".crew-bar").open && all(".crew-bar .crew-now li").every(onScreen); R.room = one("#chatLog").clientHeight >= 150;
    one("#demoSignal").click(); await h.wait(60); await h.still(); R.saysSo = /You see what your computer saved at|You see what your phone saved at/.test(one("#netNote").textContent) && onScreen(one("#chatInput"));
  };
  /* The demo can be seen without signal: the link in its line switches the signal off and on again. */
  S.demoNoSignal = async (T, R, h) => {
    const next = heldTimers(); signIn(T); T.go("explore"); await h.wait(60); const link = one("#demoSignal"), p = T.findPool("p15"), away = p.time - Date.now(), band = () => one("#netNote").hidden ? "" : one("#netNote").textContent.trim(), mine = () => p.messages.filter(m => m.from === "me").map(m => m.text).join("|");
    R.leavesWithinTheHour = away > 20*60000 && away < 60*60000; R.isTheFirst = !!one("#exploreGrid .pcard").querySelector('[data-id="p15"]'); one('#exploreGrid [data-act="join"]').click(); await h.wait(60); if (!one("#joinShare").checked) one("#joinShare").click(); one("#confirmJoin").click(); await h.wait(80); T.closeArisPop(); await h.wait(60);
    T.go("explore"); await h.wait(60); R.rideDay = all("#homeSide .crew-now li").length === p.members.length && link.textContent === "See it without signal"; T.state.typing = {pool:"p15", from:"u2"}; link.click(); await h.wait(60);
    R.saysSo = /^No connection\. You see what your (phone|computer) saved at \d/.test(band()) && link.textContent === "Switch the signal back on"; R.savedTicket = /Saved on this (phone|computer)/.test(one("#homeSide").textContent) && all("#homeSide .nr-call .btn").length >= 1; one("#homeSide .nr-call .btn").click(); R.callsNobody = /This is the demo\. On travelsaathi\.site this calls \w+\./.test(toasts());
    one('#homeSide [data-act="imHere"]').click(); await h.wait(60); R.waits = !mine() && /goes out by itself once you’re online/.test(one("#homeSide").textContent); one("#homeSide [data-board]").click(); await h.wait(60); while (next()) await h.wait(0); R.nobodyTypes = !one("#chatLog .typing") && /Goes out once you’re online/.test(one("#chatLog").textContent);
    link.click(); await h.wait(80); R.back = !band() && mine() === HERE && /back online, and your message to the pool has gone out/.test(toasts()) && link.textContent === "See it without signal"; T.go("explore"); await h.wait(60); R.countsNow = /You: At the pickup/.test(crewWords("#homeSide")) && !/Saved on this/.test(one("#homeSide").textContent);
  };
  /* The faces, the strip, the band, the saved ticket and the box "How late" can be read in both looks, by day and in the dark. */
  S.readableRideDay = async (T, R, h) => {
    for (const who of ["man", "woman"]) for (const theme of ["light", "dark"]){
      signIn(T, who); document.documentElement.setAttribute("data-theme", theme); T.me.contact = T.me.contact || {}; T.me.contact.phone = true; T.go("explore"); await h.wait(100); await h.still();   // colours fade over: measure after
      const found = [], see = async where => { await h.wait(60); await h.still(); window.__readable(document.body).forEach(x => found.push(where + ": " + x)); }, link = one("#demoSignal");
      const p = rideSoon(T, 25, [["u3", HERE, 9], ["u2", LATE, 3]]); T.redraw(); await see("ticket"); one('#homeSide [data-act="imLate"]').click(); await see("how late"); T.closeDialog();
      T.go("board"); await see("strip"); one(".crew-bar summary").click(); await see("strip, the other way"); one(".crew-bar summary").click(); link.click(); await see("chat without signal"); T.go("explore"); await see("home without signal"); one('#homeSide [data-act="imHere"]').click(); await see("it waits");
      T.go("find"); await see("search without signal"); T.go("rides"); await see("rides without signal"); link.click(); p.messages.push({type:"msg", from:"u3", text:CAB, at:new Date()}); T.go("explore"); await see("the cab is there"); T.go("board"); await see("the cab is there, chat");
      R[who + theme] = !found.length; if (found.length) R[who + theme + "Faint"] = found.slice(0, 6).join(" | ");
    }
    document.documentElement.removeAttribute("data-theme");
  };
  /* The worker's other job, the app's page: it comes fresh from the server, and the kept copy only when that fails, breaks or takes too long. */
  S.workerPage = async (T, R, h) => {
    const does = {}, site = "https://travelsaathi.site", timers = []; let copy = null, puts = 0, preload = 0, asked = 0, answer = null, routes = null;
    const html = (words, etag, status) => new Response(words, {status:status || 200, headers:etag ? {etag:etag} : {}}), dead = () => Promise.reject(new TypeError("Failed to fetch"));
    new Function("self", "setTimeout", window.__WORKER)({addEventListener(e, f){ does[e] = f; }, skipWaiting(){}, location:{origin:site}, clients:{claim:() => Promise.resolve()}, registration:{navigationPreload:{enable(){ preload++; return Promise.resolve(); }}},
      caches:{open:() => Promise.resolve({put:async (k, r) => { copy = {key:k, words:await r.text(), etag:r.headers.get("etag")}; puts++; }, match:k => Promise.resolve(copy && copy.key === k ? html(copy.words, copy.etag) : undefined)})}, fetch(){ asked++; return answer(); }}, (f, ms) => timers.push([ms, f]));
    const during = async (name, event) => { const all = []; does[name](Object.assign({waitUntil(p){ all.push(p); }}, event)); for (let i = 0; i < all.length; i++) await all[i]; };
    /* what a page gets: its words, where it's sent on, or "nothing" for the browser's own page */
    const open = (path, more) => { const all = []; let page = null; does.fetch(Object.assign({request:{mode:"navigate", url:site + path}, preloadResponse:Promise.resolve(undefined), respondWith(p){ page = p; }, waitUntil(p){ all.push(p); }}, more)); return {page:page && page.then(async r => r.headers.get("location") ? "to /" + r.headers.get("location").split("/").pop() : r.status + " " + await r.text(), () => "nothing"), settled:async () => { for (let i = 0; i < all.length; i++) await all[i]; }}; };
    answer = dead; R.noCopyNoPage = await open("/app.html").page === "nothing" && await open("/").page === "nothing"; answer = () => Promise.resolve(html("one", "a")); await during("install", {addRoutes(r){ routes = r; return Promise.resolve(); }}); await during("activate"); R.keepsItAtOnce = copy.key === "/app.html" && copy.words === "one" && preload === 1; R.restSkipsTheWorker = routes.map(r => r.condition.requestMode).sort().join() === "cors,no-cors,same-origin" && routes.every(r => r.source === "network");
    R.onlyPages = open("/preview.png", {request:{mode:"no-cors", url:site + "/preview.png"}}).page === null; let o = open("/app.html"); R.sameStays = await o.page === "200 one" && (await o.settled(), puts === 1); answer = () => Promise.resolve(html("two", "b")); o = open("/app.html?utm_source=x"); R.newerAtOnce = await o.page === "200 two"; await o.settled(); R.andKept = copy.words === "two" && puts === 2;
    asked = 0; o = open("/app.html", {preloadResponse:Promise.resolve(html("three", "c"))}); R.askedOnce = await o.page === "200 three" && !asked; await o.settled(); answer = dead; R.withoutSignal = await open("/app.html").page === "200 three" && await open("/app.html", {preloadResponse:dead()}).page === "200 three"; R.addressesLeadThere = await open("/").page === "to /app.html" && await open("/app").page === "to /app.html" && await open("/index.html").page === "to /app.html" && await open("/robots.txt").page === "nothing";
    answer = () => Promise.resolve(html("sorry", "", 503)); o = open("/app.html"); R.faultOfTheServer = await o.page === "200 three"; await o.settled(); answer = () => Promise.resolve(html("gone", "", 404)); o = open("/app.html"); R.notFoundIsSaid = await o.page === "404 gone"; await o.settled(); const elsewhere = () => Object.assign(Object.defineProperty(html("elsewhere", "z"), "redirected", {value:true}), {clone:elsewhere}); answer = () => Promise.resolve(elsewhere()); o = open("/app.html"); await o.page; await o.settled(); R.onlyTheRealPage = copy.words === "three";
    let come; timers.length = 0; answer = () => new Promise(r => { come = r; }); o = open("/app.html"); let got = null; o.page.then(x => { got = x; }); await h.wait(60); R.waitsALittle = got === null && timers[0][0] === 4000; timers[0][1](); await h.wait(30); R.thenTheCopy = got === "200 three"; come(html("four", "d")); await o.settled(); R.lateButKept = copy.words === "four";
  };
  /* The service worker (site/sw.js) on a pretend phone: what rings, what doesn't, and where a tap leads. */
  S.worker = async (T, R, h) => {
    const does = {}, shown = [], went = [], site = "https://travelsaathi.site"; let windows = [], endpoint = "https://fcm.googleapis.com/x";
    const page = (url, seen, more) => Object.assign({url:site + url, visibilityState:"visible", asked:[], postMessage(m, ports){ this.asked.push(m); if (ports && seen != null) ports[0].postMessage(seen); }, focus(){ went.push("focus"); return Promise.resolve(this); }, navigate(to){ went.push(to); return Promise.resolve(this); }}, more);
    new Function("self", window.__WORKER)({addEventListener(e, f){ does[e] = f; }, skipWaiting(){}, location:{origin:site}, clients:{claim(){}, matchAll:() => Promise.resolve(windows), openWindow(to){ went.push("new " + to); return Promise.resolve(); }},
      registration:{showNotification(title, o){ shown.push(Object.assign({title:title}, o)); return Promise.resolve(); }, pushManager:{getSubscription:() => Promise.resolve({endpoint:endpoint})}}});
    const comes = async words => { let done; shown.length = 0; does.push({data:{json:() => JSON.parse(words), text:() => words}, waitUntil(p){ done = p; }}); await done; return shown[0]; }, tap = async data => { let done; went.length = 0; does.notificationclick({notification:{close(){ went.push("closed"); }, data:data}, waitUntil(p){ done = p; }}); await done; return went.join(); };
    const CHAT = JSON.stringify({title:"Your pool to ISBT, today at 4:30 pm", body:"Riya: Booked the cab ✅", tag:"chat-7", chat:"7", url:"/app.html#pool=7", at:1766570000000}); let n = await comes(CHAT);
    R.rings = n.title === "Your pool to ISBT, today at 4:30 pm" && n.body === "Riya: Booked the cab ✅" && n.tag === "chat-7" && n.renotify === true && !n.silent && n.timestamp === 1766570000000;
    windows = [page("/app.html", true)]; R.notWhileItIsRead = !(await comes(CHAT)) && windows[0].asked[0].chat === "7"; windows = [page("/app.html", false)]; R.onAnotherPage = !!(await comes(CHAT)); windows = [page("/app.html", true, {visibilityState:"hidden"})]; R.inTheBackground = !!(await comes(CHAT)) && !windows[0].asked.length;
    windows = [page("/index.html"), page("/app.html", true)]; R.anyPageCanSay = !(await comes(CHAT)); windows = [page("/index.html")]; R.noAnswerMeansNo = !!(await comes(CHAT));
    endpoint = "https://web.push.apple.com/x"; windows = [page("/app.html", true)]; n = await comes(CHAT); R.quietlyOnApple = !!n && n.silent === true && n.renotify === false; endpoint = "https://fcm.googleapis.com/x";
    n = await comes('{"title":"Travel Saathi","body":"Riya joined your pool.","url":"/app.html#pool=7"}'); R.otherNews = n.body === "Riya joined your pool." && !("tag" in n) && !("renotify" in n) && !windows[0].asked[1]; n = await comes("plain words"); R.plainWords = n.title === "Travel Saathi" && n.body === "plain words";
    windows = []; R.opensTheChat = await tap({chat:"7", url:"/app.html#pool=7"}) === "closed,new " + site + "/app.html#chat=7"; R.opensThePool = await tap({url:"/app.html#pool=7"}) === "closed,new " + site + "/app.html#pool=7"; R.neverElsewhere = await tap({url:"https://example.com/app.html"}) === "closed";
    windows = [page("/index.html"), page("/app.html#explore")]; R.inTheOpenPage = await tap({chat:"7"}) === "closed,focus," + site + "/app.html#chat=7"; windows = [page("/app.html?utm_source=x#rides")]; R.withoutLoadingAgain = await tap({chat:"7"}) === "closed,focus," + site + "/app.html?utm_source=x#chat=7"; windows = [page("/app.html", null, {navigate:() => Promise.reject(new TypeError("not mine"))})]; await tap({chat:"7"}); R.orItGoesItself = windows[0].asked.length === 1 && windows[0].asked[0].go === "#chat=7";
  };
  /* ---------- how many students are waiting for a trip (v61) ---------- */
  /* The note stands below the day and the time, and comes and goes in the middle of a form that someone is filling in. Whoever writes further down, or has
     scrolled past its place, sees nothing move (Chrome would see to that by itself, iPhones don't). A visitor doesn't see it. */
  const waitsStill = async (T, R, h) => {
    document.documentElement.style.overflowAnchor = document.body.style.overflowAnchor = "none";
    const P = {bidholi:["Bidholi campus", 30.4160, 77.9680], isbt:["ISBT Dehradun", 30.2880, 77.9990], mussoorie:["Mussoorie", 30.4598, 78.0644]}, place = k => ({name:P[k][0], addr:"", lat:P[k][1], lng:P[k][2]});
    const note = () => one("#sWait").textContent, box = s => one(s).getBoundingClientRect(), to = async (k, waits) => { T.startForm.to = place(k); T.redraw(); const came = await h.until(() => !!note() === waits); await h.still(); return came; };
    T.startForm.from = place("bidholi"); T.startForm.to = place("isbt"); T.go("start"); await h.font(); await h.wait(400); R.notForVisitors = !note(); signIn(T); R.onceSignedIn = await h.until(() => /^6 students are waiting for this trip/.test(note())); await h.still();
    R.inItsPlace = box(".wait-note").top >= box("#sTime").bottom && box(".wait-note").bottom < box('label[for="sTrip"]').top && document.documentElement.scrollWidth <= innerWidth && all(".wait-note, .wait-note *").every(e => e.scrollWidth <= e.clientWidth || !e.clientWidth);
    const look = async (cursor, at, y) => { document.activeElement.blur(); if (cursor) one(cursor).focus({preventScroll:true}); scrollBy({top:box(at).top - y, behavior:"instant"}); await h.still(); const a = box(at).top; await to("mussoorie", false); const b = box(at).top; await to("isbt", true); return Math.abs(b - a) < 1 && Math.abs(box(at).top - a) < 1; };
    R.writesBelow = await look("#sNote", "#sNote", 300); R.scrolledPast = await look("", "#sCab", 120); R.looksAtTheTime = await look("#sNote", "#sTime", 300); R.atTheSwitch = await look("#sWomen", "#sWomen", 400); R.goes = await to("mussoorie", false);
  };
  S.waitingStill = waitsStill;
  /* A place was picked and the cursor is still in its field: scrolled on, the field goes under the top bar. Its open list lies over the other fields and
     the bar at the bottom. */
  S.fieldUnderBar = async (T, R, h) => {
    const over = (x, y) => document.elementFromPoint(x, y), box = s => one(s).getBoundingClientRect(), bar = box("header");
    T.go("start"); await h.until(() => T.state.view === "start"); await h.font(); one("#sTo").focus(); one("#sTo").dispatchEvent(new Event("focus")); R.listOpens = await h.until(() => !one("#sTo-list").hidden && one("#sTo-list").children.length > 5); await h.still();
    const list = box("#sTo-list"), tabs = box(".tabbar"); R.listOverTheBar = list.bottom > tabs.top + 20 && !!over(list.left + 40, tabs.top + 12).closest("#sTo-list"); R.listOverTheButton = !!over(box("#sDate").left + 20, box("#sDate").top + 10).closest("#sTo-list");
    one('#sTo-list [data-i="2"]').click(); await h.still(); scrollBy({top:box("#sTo").top - 20, behavior:"instant"}); await h.still(); R.cursorStays = document.activeElement === one("#sTo") && box("#sTo").top < bar.bottom - 20; R.fieldUnderTheBar = !!over(box("#sTo").left + 60, bar.bottom - 12).closest("header");
  };
  S.waitingStillNarrow = waitsStill;
  S.waitingStillLaptop = waitsStill;

  /* ---------- your data (v62) ---------- */
  /* The box says only what's true for this student, and nothing happens before the word is typed. In the demo it ends like signing out. */
  S.deleteBox = async (T, R, h) => {
    signIn(T); T.pools.forEach(p => { p.members = p.members.filter(m => m !== "me"); }); T.go("profile"); await h.wait(60); const open = () => { one("#dataDelete").click(); return all("#dlgBody .goes li").map(e => e.textContent); }, say = w => { type("#delWord", w); one("#delForm").requestSubmit(); };
    let goes = open(); R.withoutPools = one("#dlg").open && goes.length === 2 && !/pool/.test(goes.join()); R.readable = !window.__readable(one("#dlg")).length; one("#dlgBody [data-close].btn").click(); R.keeps = !one("#dlg").open && !!T.me;
    const seat = joined(T), more = T.pools.filter(x => x !== seat && !x.cancelled && !T.isDeparted(x) && !x.women && T.free(x) > 0 && x.members.length > 1).slice(0, 2); R.sample = more.length === 2; if (!R.sample) return; more.forEach(p => { p.members[p.members.indexOf(p.host)] = "me"; p.host = "me"; }); more[1].members = ["me"];
    goes = open(); R.withPools = goes[1] === "The 2 pools you host are cancelled, and their riders get a notice" && goes[2] === "Your seat in another pool becomes free"; if (!R.withPools) R.saw = goes.join(" / "); T.closeDialog(); more[0].members = ["me"]; more[1].host = "u9"; more[1].members = ["u9", "me"]; goes = open(); R.nobodyToTell = goes[1] === "The pool you host is cancelled" && goes[2] === "Your seats in 2 other pools become free"; if (!R.nobodyToTell) R.saw2 = goes.join(" / ");
    one('#dlgBody a[href="#delete"]').click(); R.whatStays = await h.until(() => T.state.view === "delete" && !one("#dlg").open) && /What stays for a while, and why/.test(one("#deleteBody").textContent); one("#delOpen").click(); R.alsoFromThePage = one("#dlg").open && !!one("#delForm");
    say("delet"); R.wrongWord = /Type the word DELETE/.test(wrongAt("#delWord")) && !!T.me; type("#delWord", "Delete"); R.goesWhenTyping = !one("#delWord-error"); one("#delForm").requestSubmit(); await h.wait(100); R.gone = !T.me && T.state.view === "explore" && !one("#dlg").open && /Your account is deleted/.test(one("#toasts").textContent); R.hostedCancelled = more[0].cancelled && !seat.members.includes("me") && !more[1].members.includes("me");
  };
  /* The file in the demo: everything about the sample student, and what they typed is text in it. */
  S.yourDataDemo = async (T, R, h) => {
    const got = {}, make = URL.createObjectURL, click = HTMLAnchorElement.prototype.click; URL.createObjectURL = b => { got.blob = b; return make.call(URL, b); }; HTMLAnchorElement.prototype.click = function(){ if (this.download) got.name = this.download; else click.call(this); };
    signIn(T, "woman"); const p = joined(T); p.messages.push({type:"msg", from:"me", text:"<i>Two</i> bags & a guitar", at:new Date()}); T.state.blocked.push(p.members.find(m => m !== "me")); T.go("profile"); await h.wait(60); one("#dataGet").click(); R.file = await h.until(() => !!got.blob); if (!R.file) return;
    const page = new DOMParser().parseFromString(await got.blob.text(), "text/html"), words = page.body.textContent; R.name = /^travel-saathi-my-data-/.test(got.name || ""); R.hers = ["Test Student", "test.student@stu.upes.ac.in", "<i>Two</i> bags & a guitar", p.to.name, T.users[T.state.blocked[0]].name].every(w => words.includes(w)); R.asText = !page.querySelector("i, script") && !/undefined|NaN|\[object/.test(words);
  };
  /* app.html#delete, as an app store and a visitor open it: the way, what goes, what stays and for how long, without signing in. After signing in the box is there. */
  S.deletePage = async (T, R, h) => {
    T.go("delete"); await h.wait(60); const words = () => one("#deleteBody").textContent; R.title = /^Delete your account/.test(document.title) && document.activeElement === one("#deleteTitle"); R.names = /Travel Saathi, the app and website at travelsaathi\.site/.test(words()); R.steps = all("#deleteBody ol li").length === 3 && !!one('#deleteBody a[href^="mailto:"]');
    R.whatAndHowLong = all("#deleteBody tbody tr").length === 5 && all("#deleteBody tbody tr").every(r => /days|a year|suspension/.test(r.cells[2].textContent)); one("#delSignIn").click(); R.signIn = one("#dlgSignin").open && /delete your account/.test(one("#siSay").textContent); signIn(T); R.thenTheBox = await h.until(() => one("#dlg").open && !!one("#delForm")); R.buttonNow = !!one("#delOpen") && !one("#delSignIn"); T.closeDialog();
    T.go("contact"); R.fromContact = !!one('[data-view="contact"] a[href="#delete"]'); for (const v of ["privacy", "terms"]){ T.go(v); await h.wait(30); R["from_" + v] = !!one('[data-view="' + v + '"] .doc a[href="#delete"]'); } T.go("explore"); const d = document.createElement("button"); d.dataset.doc = "privacy"; document.body.appendChild(d); d.click(); R.noLinkInTheBox = one("#dlg").open && !one('#dlgBody a[href="#delete"]') && /download what we keep about you/.test(one("#dlgBody").textContent); d.remove();
  };

  /* ---------- the install page (v63) ---------- */
  /* Browsers under the names they give themselves, and what the page has to be for each: its kind, the signs in its steps, and words it has ("!" in
     front: must not have). The last word is something else about the device. */
  const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ", IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ", CHROME = ANDROID + "Chrome/158.0.0.0 Mobile Safari/537.36",
    SAMSUNG = ANDROID + "SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36", INSIDE = ANDROID.replace("10; K", "14; Pixel 8 Build/UP1A.231005.007; wv") + "Version/4.0 Chrome/158.0.0.0 Mobile Safari/537.36", LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36",
    SHARE = "Share: a box with an arrow up", PLUS = "a plus in a box", OUT = "an arrow out of a box", OPENS_CHROME = "intent://travelsaathi.site/install#Intent;scheme=https;package=com.android.chrome;end";
  const BROWSERS = {
    chrome:[CHROME, "android", [], ["Get the app", "You don’t need the Play Store", "Your phone rings", "Look around first"]],
    chromeDesktopSite:[LINUX, "android", [], ["You don’t need the Play Store"], "touch"],
    chromeByHand:[CHROME, "hand", ["the three dots"], ["next to the address", "Install and create shortcut", "“Add to Home screen”"], "hand"],
    samsung:[SAMSUNG, "android", [], ["You don’t need the Play Store"]],
    samsungCant:[SAMSUNG, "other", [], ["One step first", "Chrome can.", "paste it into Chrome", "travelsaathi.site/install", "!Look around"], "hand"],
    edgeCant:[CHROME + " EdgA/158.0.0.0", "other", [], ["Chrome can."], "hand"],
    firefox:["Mozilla/5.0 (Android 14; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0", "other", [], ["Chrome can."], "never"],
    instagram:[INSIDE + " Instagram 400.0.0.30.109 Android (34/14; 420dpi)", "inside", [], ["One step first", "Instagram opened this page", "paste it into Chrome"]],
    anotherApp:[INSIDE, "inside", [], ["Another app opened this page"]],
    twitter:[INSIDE + " TwitterAndroid", "inside", [], ["X opened this page"]],
    iphone27:[IPHONE + "Version/27.0 Mobile/15E148 Safari/604.1", "iphone", ["the three lines", SHARE, PLUS], ["A few taps in Safari, no App Store", "it can ring", "Skip step 1", "Leave “Open as Web App” on", "Then open it there and sign in", "Your iPhone keeps", "Look around first"]],
    iphone26:[IPHONE + "Version/26.1 Mobile/15E148 Safari/604.1", "iphone", ["the three dots", SHARE, PLUS], ["Skip step 1", "“View More”"]],
    iphone18:[IPHONE + "Version/18.6 Mobile/15E148 Safari/604.1", "iphone", [SHARE, PLUS], ["at the bottom of Safari", "Scroll down a little", "it can ring", "!Web App", "!View More"]],
    iphone15:[IPHONE.replace("18_7", "15_6") + "Version/15.6 Mobile/15E148 Safari/604.1", "iphone", [SHARE, PLUS], ["at the bottom of Safari", "!it can ring"]],
    chromeOnIphone:[IPHONE + "CriOS/158.0.7000.10 Mobile/15E148 Safari/604.1", "iphone", [SHARE, PLUS], ["next to the address", "Then open this page in Safari", "apart from the browser", "it can ring"]],
    ipad:["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15", "iphone", [SHARE, PLUS], ["next to the address", "Your iPad keeps", "!Skip step"], "ipad"],
    instagramOnIphone:[IPHONE + "Mobile/15E148 Instagram 400.0.0.30.109 (iPhone16,1; iOS 27_0)", "insideIphone", ["the three dots", OUT], ["Instagram opened this page", "at the top right", "Open in external browser", "paste it into Safari", "!Chrome"]],
    linkedinOnIphone:[IPHONE + "Mobile/15E148 [LinkedInApp]/9.31", "insideIphone", ["often three dots", OUT], ["LinkedIn opened this page", "Open in Safari", "“Open in browser”"]],
    googleOnIphone:[IPHONE + "GSA/380.0.0 Mobile/15E148 Safari/604.1", "insideIphone", ["often three dots", OUT], ["The Google app opened this page"]],
    laptop:["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36", "laptop", [], ["Point your phone’s camera at the code", "travelsaathi.site/install", "without any app store"]],
    linuxLaptop:[LINUX, "laptop", [], ["Point your phone’s camera"]]
  };
  const pretend = (o, k, v) => Object.defineProperty(o, k, {value:v, configurable:true});
  /* The page as this browser gets it. */
  const asBrowser = (T, name) => {
    const ua = BROWSERS[name][0], more = BROWSERS[name][4], pad = more === "ipad"; if (more === "never") delete window.onbeforeinstallprompt; else window.onbeforeinstallprompt = null;
    pretend(navigator, "userAgent", ua); pretend(navigator, "platform", pad ? "MacIntel" : ""); pretend(navigator, "maxTouchPoints", pad ? 5 : 0); pretend(navigator, "install", undefined); pretend(T.TOUCH, "matches", pad || more === "touch" || /Mobile/.test(ua));
    Object.assign(T.INSTALL, {as:null, ask:null, done:false, adding:false, hand:more === "hand"}); T.renderInstall(); one("#installBody").getAnimations({subtree:true}).forEach(a => a.finish()); return one("#installBody");   // the marker is drawn over a second
  };
  S.installBrowsers = async (T, R, h) => {
    T.go("install"); await h.wait(60); const saw = [];
    for (const name in BROWSERS){
      const [, kind, signs, words] = BROWSERS[name], page = asBrowser(T, name).cloneNode(true); page.querySelectorAll(".in-demo, [aria-hidden]").forEach(e => e.remove());
      const said = page.innerHTML.replace(/<[^>]*>/g, "").replace(/\s+/g, " "), chrome = page.querySelector('[data-in="chrome"]'), wrong = [];
      if (T.installWay() !== kind) wrong.push("it’s " + T.installWay());
      if (Array.from(page.querySelectorAll(".in-key")).map(e => e.getAttribute("aria-label")).join() !== signs.join()) wrong.push("other signs");
      if (page.querySelectorAll(".in-steps li").length !== ({hand:3, insideIphone:2, iphone:signs.length + 1}[kind] || 0)) wrong.push("another number of steps");
      words.forEach(w => { if (w[0] === "!" ? said.indexOf(w.slice(1)) >= 0 : said.indexOf(w) < 0) wrong.push(w); });
      if (/^(inside|other)$/.test(kind) ? !chrome || chrome.getAttribute("href") !== OPENS_CHROME : !!chrome) wrong.push("the way to Chrome");
      if (!!page.querySelector('.in-top [data-in="install"]') !== /^(android|laptop)$/.test(kind)) wrong.push("the button");
      if (page.querySelectorAll("h1").length !== 1 || /undefined|null|\[object/.test(said)) wrong.push("the title or the words");
      R[name] = !wrong.length; if (wrong.length) saw.push(name + ": " + wrong.join(", "));
    }
    if (saw.length) R.saw = saw.join(" / ").slice(0, 500);
  };
  /* Reads a code as a camera does: the squares, the kind of mask, the bits in their order, the blocks put together again, and the correction at
     the end of each, which fits only when every single square is right. For the sizes we use, all with medium correction: how many blocks,
     and how many bytes and correction bytes in each. */
  const BLOCKS = {29:[1, 44, 26], 33:[2, 32, 18], 37:[2, 43, 24], 41:[4, 27, 16]};
  const readCode = svg => {
    const n = +svg.getAttribute("viewBox").split(" ")[2] - 8, dark = Array.from({length:n}, () => Array(n).fill(false)), seven = [0, 1, 2, 3, 4, 5, 6]; if (!BLOCKS[n]) return {said:"a code of " + n + " squares"};
    svg.querySelector("path").getAttribute("d").replace(/M(\d+) (\d+)h(\d+)v1h-\d+z/g, (all, x, y, w) => { for (let i = 0; i < +w; i++) dark[+y][+x + i] = true; });
    const eye = (y, x) => seven.every(i => seven.every(j => dark[y + i][x + j] === (i % 6 === 0 || j % 6 === 0 || i > 1 && i < 5 && j > 1 && j < 5))), kind = parseInt([0, 1, 2, 3, 4].map(i => +dark[8][i]).join(""), 2) ^ 0b10101;
    const mask = [(y, x) => (y + x) % 2, y => y % 2, (y, x) => x % 3, (y, x) => (y + x) % 3, (y, x) => ((y >> 1) + Math.floor(x / 3)) % 2, (y, x) => y * x % 2 + y * x % 3, (y, x) => (y * x % 2 + y * x % 3) % 2, (y, x) => ((y + x) % 2 + y * x % 3) % 2][kind & 7];
    const fixed = (y, x) => y < 9 && (x < 9 || x > n - 9) || y > n - 9 && x < 9 || y === 6 || x === 6 || Math.abs(y - n + 7) < 3 && Math.abs(x - n + 7) < 3, bits = []; let up = true;
    for (let x = n - 1; x > 0; x -= 2, up = !up){ if (x === 6) x--; for (let i = 0; i < n; i++) for (const c of [x, x - 1]){ const y = up ? n - 1 - i : i; if (!fixed(y, c)) bits.push(dark[y][c] !== (mask(y, c) === 0) ? 1 : 0); } }
    const [many, data, extra] = BLOCKS[n], byte = (b, i) => parseInt(b.slice(i, i + 8).join(""), 2), blocks = Array.from({length:many}, (_, b) => Array.from({length:data + extra}, (_, i) => byte(bits, (i * many + b) * 8)));
    const times2 = a => a < 128 ? a * 2 : a * 2 ^ 285; let a = 1, whole = true; for (let k = 0; k < extra; k++){ for (const words of blocks){ let sum = 0; for (const w of words){ let m = 0; for (let b = 128; b; b >>= 1) m = times2(m) ^ (a & b ? sum : 0); sum = m ^ w; } if (sum) whole = false; } a = times2(a); }
    const said = [].concat(...blocks.map(b => b.slice(0, data))).map(w => w.toString(2).padStart(8, "0")).join("").split("").map(Number);
    return {eyes:eye(0, 0) && eye(0, n - 7) && eye(n - 7, 0), medium:kind >> 3 === 0, whole:whole, said:parseInt(said.slice(0, 4).join(""), 2) === 4 ? Array.from({length:byte(said, 4)}, (_, i) => String.fromCharCode(byte(said, 12 + i * 8))).join("") : ""};
  };
  /* A camera has to read our own address in the code. */
  S.installCode = async (T, R, h) => {
    T.go("install"); T.INSTALL.as = "done"; T.renderInstall(); await h.wait(60); const svg = one(".in-qr svg"), q = readCode(svg); R.threeEyes = q.eyes; R.mediumCorrection = q.medium; R.everySquareRight = q.whole; R.ourAddress = q.said === "https://travelsaathi.site/install"; if (!R.ourAddress) R.read = q.said.slice(0, 60);
    const s = svg.getBoundingClientRect(); R.whiteAround = svg.getAttribute("viewBox") === "-4 -4 37 37" && getComputedStyle(one(".in-qr")).backgroundColor === "rgb(255, 255, 255)" && getComputedStyle(svg).fill === "rgb(10, 16, 51)"; R.bigEnough = s.width >= 200 && Math.abs(s.width - s.height) < 1; R.said = /QR code that opens travelsaathi\.site\/install/.test(svg.getAttribute("aria-label"));
  };
  /* One job there: only the logo above, nothing opens by itself, and one way on. A visitor is led to the pools, a student back to where they came from. */
  S.installPage = async (T, R, h) => {
    const bars = () => [".top-end", ".tabbar", "main > footer"].filter(s => onScreen(one(s))).length, leave = () => { const a = one(".in-more a"); a.click(); return a.textContent; };
    T.go("find"); await h.wait(60); R.before = bars() === 3; T.go("install"); await h.wait(60); R.title = /^Get the app \|/.test(document.title) && document.activeElement === one("#installTitle"); R.onlyTheLogo = !bars() && onScreen(one(".topbar .brand")); R.nothingOpens = T.dialogBusy();
    R.visitorLooksAround = leave() === "Look around first" && await h.until(() => T.state.view === "explore") && bars() === 3 && !T.dialogBusy(); signIn(T); T.go("rides"); await h.wait(60); T.go("install"); await h.wait(60); R.studentGoesBack = leave() === "Go back" && await h.until(() => T.state.view === "rides") && bars() === 3;
    // ARIS and his "Pool full!" wait until the page is left
    const p = fullPool(T); T.go("install"); await h.wait(60); T.celebrateFull(p); await h.wait(400); R.arisWaits = !popOpen(); T.go("rides"); R.thenComes = await h.until(popOpen); T.closeArisPop();
    // the installed app opened this address itself: it keeps its bars
    pretend(navigator, "standalone", true); T.go("install"); await h.wait(60); R.inTheApp = T.installWay() === "app" && bars() >= 2 && /You’re in the app right now/.test(one("#installBody").textContent) && !!one(".in-qr"); T.go("profile"); await h.wait(60); R.noCardThere = !one("#pfApp").textContent; pretend(navigator, "standalone", undefined); T.renderProfile(); R.cardElse = /^Get the app/.test(one("#pfApp").textContent) && one("#pfTab").firstElementChild === one("#pfApp");
  };
  /* The demo shows the page as other phones see it, and installs nothing. Copying and sending are real. */
  S.installDemo = async (T, R, h) => {
    T.go("install"); await h.wait(60); const as = name => { const b = all(".in-demo .chip").find(x => x.textContent === name); b.click(); return all('.in-demo [aria-pressed="true"]').map(x => x.textContent).join() === name; }, says = w => { const good = w.test(one("#toasts").textContent); one("#toasts").textContent = ""; return good; };
    R.android = as("Android") && !!one(".in-android"); one('[data-in="install"]').click(); await h.wait(30); R.saysSo = says(/This is the demo/) && !!one(".in-android"); R.iphone = as("iPhone") && all(".in-steps li").length === 4; R.instagram = as("inside Instagram") && /Instagram opened this page/.test(one("#installBody").textContent);
    let gone = true; const see = e => { gone = !e.defaultPrevented; e.preventDefault(); }; window.addEventListener("click", see); one('[data-in="chrome"]').click(); window.removeEventListener("click", see); R.staysInTheDemo = !gone && says(/This is the demo/);
    const copy = one('[data-in="copy"]'); let copied = ""; pretend(navigator, "clipboard", {writeText:t => { copied = t; return Promise.resolve(); }}); copy.click(); R.copies = await h.until(() => copy.textContent === "Copied") && copied === "https://travelsaathi.site/install"; R.thenAsBefore = await h.until(() => copy.textContent === "Copy", 4000);
    navigator.clipboard.writeText = () => Promise.reject(new Error("not allowed")); copy.click(); R.elseByHand = await h.until(() => /Selected/.test(copy.textContent)) && String(getSelection()) === "travelsaathi.site/install"; copy.click(); await h.until(() => copy.textContent === "Copy", 6000); await h.wait(300); R.nameKept = copy.textContent === "Copy";
    R.done = as("once it’s installed") && /on your phone/.test(one("#installTitle").textContent); const send = one('[data-in="send"]'); let sent = null, end; pretend(navigator, "share", x => { sent = x; return new Promise((yes, no) => { end = no; }); }); send.click(); R.sends = sent.url === "https://travelsaathi.site/install" && /UPES/.test(sent.text);
    end(Object.assign(new Error("closed"), {name:"AbortError"})); await h.wait(30); R.closingIsFine = !one("#toasts").textContent; navigator.clipboard.writeText = t => { copied = t; return Promise.resolve(); }; copied = ""; send.click(); end(new Error("not allowed")); R.elseCopies = await h.until(() => /Copied\. Paste it/.test(one("#toasts").textContent)) && copied === "https://travelsaathi.site/install";
    pretend(navigator, "share", undefined); navigator.clipboard.writeText = () => Promise.reject(new Error("not allowed")); one("#toasts").textContent = ""; send.click(); R.elseSaysIt = await h.until(() => /travelsaathi\.site\/install/.test(one("#toasts").textContent)); R.laptop = as("a laptop") && !!one(".in-laptop .in-qr");
  };
  /* The same button on the contact page, for our email address. */
  S.copyEmail = async (T, R, h) => {
    T.go("contact"); await h.wait(60); const b = one("[data-copy-email]"), name = b.textContent; let copied = ""; pretend(navigator, "clipboard", {writeText:x => { copied = x; return Promise.resolve(); }}); b.click(); R.copies = await h.until(() => b.textContent === "Copied") && copied === b.dataset.copyEmail && /@/.test(copied); R.asBefore = await h.until(() => b.textContent === name, 4000);
    navigator.clipboard.writeText = () => Promise.reject(new Error("not allowed")); b.click(); R.elseByHand = await h.until(() => /Selected/.test(b.textContent)) && String(getSelection()).trim() === one(".ct-mail").textContent.trim();
  };
  /* On the narrowest phones, for every browser: the words stay inside their box, "co-rider" stays one word, and everything to tap is big enough. */
  S.installNarrow = async (T, R, h) => {
    T.go("install"); await h.font(); const bad = [];
    for (const name of Object.keys(BROWSERS).concat("done", "adding")){
      if (BROWSERS[name]) asBrowser(T, name); else { asBrowser(T, "chrome"); T.INSTALL[name] = true; T.renderInstall(); } await h.still(); const w = document.documentElement.scrollWidth; if (w > screenWide()) bad.push(name + " is " + w + " px wide");
      all("#installBody a, #installBody button").filter(onScreen).forEach(e => { const r = e.getBoundingClientRect(); if (getComputedStyle(e).display !== "inline" && (r.width < 39.5 || r.height < 39.5) || r.right > screenWide() - 8) bad.push(name + ": " + called(e) + " " + Math.round(r.width) + "x" + Math.round(r.height)); });
      const words = document.createTreeWalker(one("#installBody"), NodeFilter.SHOW_TEXT), line = document.createRange();
      while (words.nextNode()){ const e = words.currentNode; if (!e.data.trim()) continue; line.selectNodeContents(e); const rows = Array.from(line.getClientRects()), box = e.parentElement.closest(".in-chip, .in-bar, .in-sheet, .btn, .in-card, .in-steps, .in-top, #installBody").getBoundingClientRect();
        if (rows.some(r => r.right > box.right - 4 && r.width > 1 || r.right > screenWide() - 8)) bad.push(name + ": “" + e.data.slice(0, 24) + "” leaves its box"); if (e.parentElement.matches(".in-one") && rows.length !== 1) bad.push(name + ": “co-rider” is broken"); }
    }
    R.everythingFits = !bad.length; if (bad.length) R.where = bad.slice(0, 8).join("; ");
  };
  /* Readable for every kind of browser, light and dark, in both looks. The app's icon keeps its colours, as on the Home Screen. */
  const installReads = gender => async (T, R, h) => {
    if (gender) signIn(T, gender); T.go("install"); await h.wait(60); const icons = new Set();
    for (const theme of ["light", "dark"]){
      document.documentElement.setAttribute("data-theme", theme); await h.still(); const faint = [];
      for (const name of ["chrome", "chromeByHand", "instagram", "iphone27", "iphone18", "laptop", "done"]){ if (name === "done"){ T.INSTALL.as = "done"; T.renderInstall(); } else asBrowser(T, name); await h.still(); window.__readable(one("#installBody")).forEach(x => faint.push(name + ": " + x)); icons.add(getComputedStyle(one(".in-icon path")).fill); }
      R[theme] = !faint.length; if (faint.length) R[theme + "Faint"] = faint.slice(0, 6).join(" | ");
    }
    R.look = (document.documentElement.getAttribute("data-look") || "") === (gender ? "blush" : ""); R.iconStays = Array.from(icons).join() === "rgb(255, 129, 51)";
  };
  S.installReadable = installReads();
  S.installReadableBlush = installReads("woman");
  /* A laptop: words and button on the left, the code on the right. The button's place is kept until it's sure that this browser can install, so nothing moves. */
  S.installLaptop = async (T, R, h) => {
    T.go("install"); await h.font(); asBrowser(T, "laptop"); await h.still(); const b = () => one('[data-in="install"]'), title = one("#installTitle"), at = () => ["h1", ".in-qr", ".in-list"].map(s => Math.round(one("#installBody " + s).getBoundingClientRect().top)).join(), was = at(); R.notYet = getComputedStyle(b()).visibility === "hidden";
    title.focus({preventScroll:true}); T.INSTALL.ask = {}; T.INSTALL.tell(); await h.still(); R.thenThere = onScreen(b()) && b().textContent === "Install it on this computer"; R.nothingMoves = at() === was && title.isConnected && document.activeElement === title; const code = one(".in-qr").getBoundingClientRect(), text = one(".in-top p").getBoundingClientRect(); R.sideBySide = code.left > text.right && code.width > 250; R.inOneScreen = one(".in-list").getBoundingClientRect().bottom < innerHeight;
    T.INSTALL.done = true; T.renderInstall(); await h.still(); R.hereToo = /It’s on this computer, too/.test(one(".in-here").textContent) && !b() && at() === was && title.isConnected;
  };

  /* ---------- pay your share (v65) ---------- */
  const SAY_PAID = (total, each, upi) => "I paid ₹" + total + " for the cab" + (each == null ? ". Your share is in the fare plan" : ": ₹" + each + " each") + ". My UPI ID: " + (upi || "dev@okaxis"), SAY_SHARE = n => "I’ve paid my share" + (n == null ? "" : ": ₹" + n) + "\u00a0✅";
  const NOT_ME = "Correction: I didn’t pay for the cab.", NOT_YET = "Correction: I haven’t paid my share yet.";
  /* The ride of Dev, Riya, Rohan and the student, so many minutes after its time. said: [who, what, how many minutes ago] */
  const rideOver = (T, mins, said, more) => Object.assign(rideSoon(T, -mins, said), more), fromMe = p => p.messages.filter(m => m.from === "me").map(m => m.text).join("|");
  const payTap = n => one('#boardTabBody [data-pay="' + n + '"]'), payCard = () => one(".pay-card").textContent, openPlan = async (T, h) => { T.state.boardTab = "split"; T.go("board"); T.redraw(); await h.wait(60); };
  const payList = () => all(".pay-list li").map(li => li.querySelector("span b").textContent.split(" ")[0] + ": " + li.querySelector("small").textContent + (li.lastElementChild.tagName === "B" ? ", " + li.lastElementChild.textContent : "")).join("; ");
  /* Whoever owes: the line on the ride and above the chat, the amount with a code and the ID to copy, and one tap that says it's paid. */
  S.payShare = async (T, R, h) => {
    signIn(T); pretend(T.TOUCH, "matches", true); let copied = ""; pretend(navigator, "clipboard", {writeText:x => { copied = x; return Promise.resolve(); }});
    const p = rideOver(T, 130, [["u3", SAY_PAID(640, 160), 40], ["u13", SAY_SHARE(160), 20]]), line = () => { const b = one('.pay-line [data-id="' + p.id + '"]'); return b ? b.closest(".pay-line").textContent : ""; };
    T.state.ridesTab = "history"; T.go("rides"); await h.wait(60); R.onTheRide = line() === "Dev paid for the cabYour share is ₹160Pay"; one('.pay-line [data-id="' + p.id + '"]').click(); await h.wait(60); R.leadsThere = T.state.view === "board" && T.state.boardPool === p.id && !!one(".pay-card");
    R.whomAndHowMuch = /^You pay Dev, who paid for the cab₹160UPI ID dev@okaxisCopy UPI IDI’ve paid/.test(payCard()); R.link = one(".pay-code").dataset.upi === "upi://pay?pa=dev@okaxis&pn=Dev%20P.&am=160.00&cu=INR&tn=Cab%20share%20" + p.time.getDate() + "%20" + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"][p.time.getMonth()];
    R.howTo = /Copy the ID, paste it in your UPI app and send ₹160\. Before you pay, check that the app shows Dev’s name\./.test(payCard()); R.whoHas = payList() === "Riya: No word yet, ₹160; Rohan: Says they’ve paid, ₹160; You: Not paid yet, ₹160"; R.oneTotalOnly = !one("#spTotal") && /Dev paid ₹640 in all\..*can’t see payments\./.test(one("#boardTabBody").textContent);
    payTap("copy").click(); R.copies = await h.until(() => payTap("copy").textContent === "Copied") && copied === "dev@okaxis";
    // the second half of a double tap lands on what comes up there, and that takes nothing back
    payTap("done").click(); await h.wait(30); payTap("notYet").click(); R.oneTap = fromMe(p) === SAY_SHARE(160) && !one("#dlg").open && /Dev knows that you’ve paid\./.test(toasts()); R.saysSo = /^You’ve paid Dev ₹160/.test(payCard()) && !payTap("done") && /You: You’ve paid, ₹160$/.test(payList());
    await h.wait(1250); payTap("notYet").click(); await h.wait(30); R.wordsFirst = one("#dlg").open && /“Correction: I haven’t paid my share yet\.”/.test(one("#dlgBody").textContent) && fromMe(p) === SAY_SHARE(160); one("#payBack").click(); await h.wait(60); R.asksAgain = fromMe(p) === SAY_SHARE(160) + "|" + NOT_YET && !!payTap("done") && one(".pay-sum").textContent === "₹160";
    T.state.boardTab = "chat"; T.redraw(); R.aboveTheChat = one("#crewBar").textContent === "Dev paid for the cabYour share is ₹160Pay"; p.messages.push({type:"msg", from:"me", text:SAY_SHARE(160), at:new Date()}); T.redraw(); R.thenGone = !one("#crewBar").textContent; T.go("rides"); await h.wait(30); R.goneThereToo = !line();
  };
  /* Whoever paid: what the box wants to know, the one message that goes out, who has paid since, a fare put right, and taking it back. */
  S.payPaid = async (T, R, h) => {
    const next = heldTimers(); signIn(T); const p = rideOver(T, 130, [], {host:"me", members:["me", "u13", "u2"], fare:550}), quick = () => all(".quick .chip").map(b => b.textContent).join(), no = () => all("#payForm .field-error").map(e => e.textContent).join("|"), send = () => one('#payForm button[type="submit"]').click(), each = () => one("#payEach").textContent, wrong = v => { type("#payUpi", v); send(); return no(); };
    T.go("board"); await h.wait(60); R.quickReplies = quick() === "I paid for the cab 💸,Reached, thanks all 🙌"; await openPlan(T, h); R.asksOnThePlan = /^Did you pay for the cab\?/.test(payCard()) && !!one("#spTotal"); T.state.boardTab = "chat"; T.redraw(); all(".quick .chip")[0].click(); await h.wait(30);
    R.theBox = one("#dlg").open && one("#payTotal").value === "" && /Your estimate was ₹550\./.test(one("#payForm").textContent) && !each(); send(); R.needsTheFare = no() === "Enter what the cab cost."; type("#payTotal", "565"); R.saysEach = /^₹188 each, for the 3 of you\./.test(each()); send(); R.needsTheId = no() === "Add your UPI ID, so that they can pay you.";
    R.aPhoneNumber = /^That’s a phone number\./.test(wrong("98765 43210")); R.anEmail = /^That looks like an email address\./.test(wrong("test@gmail.com")); R.somethingElse = /^A UPI ID looks like name@okaxis\./.test(wrong("test student")); type("#payTotal", "565000"); type("#payUpi", "test@okaxis"); send(); R.tooMuch = no() === "That’s too much for one cab."; R.nothingSent = !fromMe(p) && one("#dlg").open; type("#payTotal", "565");
    type("#payUpi", "9876543210@ybl"); R.saysItShows = /^Your phone number is in it/.test(one("#payTip").textContent); type("#payUpi", " Test.Student@OKaxis "); send(); await h.wait(60); R.sent = fromMe(p) === SAY_PAID(565, 188, "test.student@okaxis") && !one("#dlg").open && /Your co-riders see what to pay\./.test(toasts());
    R.shows = T.state.boardTab === "split" && /^You paid ₹565 for the cabYour co-riders see their share here, with your UPI ID test\.student@okaxis/.test(payCard()) && payList() === "Rohan: No word yet, ₹188; Riya: No word yet, ₹188"; T.state.boardTab = "chat"; T.redraw(); R.lineForMe = one("#crewBar").textContent === "No word yet from Rohan and RiyaYou paid ₹565 for the cabSee" && quick() === "Reached, thanks all 🙌"; await openPlan(T, h);
    for (let i = 0; i < 60 && /No word yet/.test(payList()); i++){ next(); await h.wait(5); } R.theyPay = payList() === "Rohan: Says they’ve paid, ₹188; Riya: Says they’ve paid, ₹188" && /Everyone says they’ve paid\. Your UPI app shows what has arrived\./.test(payCard()) && !payTap("code");
    payTap("ask").click(); await h.wait(30); R.filledIn = one("#payTotal").value === "565" && one("#payUpi").value === "test.student@okaxis"; type("#payTotal", "600"); send(); await h.wait(60); R.putRight = payList() === "Rohan: Says they’ve paid ₹188, ₹12 to go, ₹200; Riya: Says they’ve paid ₹188, ₹12 to go, ₹200" && !!payTap("code");
    payTap("notMe").click(); await h.wait(30); R.wordsFirst = /“Correction: I didn’t pay for the cab\.”/.test(one("#dlgBody").textContent) && !fromMe(p).includes(NOT_ME); one("#payBack").click(); await h.wait(60); R.takenBack = fromMe(p).endsWith("|" + NOT_ME) && /^Did you pay for the cab\?/.test(payCard());
  };
  /* Not the same for everyone: what's typed for somebody stands, the others share the rest, and the shares go into the fare plan. */
  S.payUneven = async (T, R, h) => {
    signIn(T); const p = rideOver(T, 130, [], {host:"me", members:["me", "u13", "u2"], fare:550}), vals = () => all("[data-share]").map(e => e.value).join(), share = (m, v) => type('[data-share="' + m + '"]', v), send = async () => { one('#payForm button[type="submit"]').click(); await h.wait(60); }, last = () => fromMe(p).split("|").pop(), again = async () => { payTap("ask").click(); await h.wait(30); };
    await openPlan(T, h); await again(); type("#payTotal", "600"); one("#payUneven").click(); R.everyoneInARow = vals() === "200,200,200" && document.activeElement === one('[data-share="u13"]'); share("u13", "100"); R.theOthersShare = vals() === "250,100,250"; share("u13", "101"); R.wholeRupees = vals() === "249,101,250";
    share("u13", "700"); type("#payUpi", "me@okaxis"); R.saysNo = /That doesn’t add up to ₹600\./.test(one("#payEach").textContent); await send(); R.refused = /The shares don’t add up to ₹600\./.test(one("#payForm").textContent) && !fromMe(p); share("u13", "0"); await send(); const a = p.plan && p.plan.amounts || {};
    R.inThePlan = !!p.plan && p.plan.total === 600 && a.me === 300 && a.u13 === 0 && a.u2 === 300; R.saysWhere = last() === SAY_PAID(600, null, "me@okaxis"); R.nothingToPay = payList() === "Rohan: Nothing to pay, ₹0; Riya: No word yet, ₹300";
    payTap("code").click(); await h.wait(30); R.oneCode = !one(".pay-whose") && /&am=300\.00&/.test(one("#payCode [data-upi]").dataset.upi); one("#dlgBody [data-close]").click(); await again(); R.asBefore = one("#payTotal").value === "600" && vals() === "300,0,300"; share("u13", "100"); await send();
    payTap("code").click(); await h.wait(30); const who = () => all(".pay-whose .chip"), upi = () => one("#payCode [data-upi]").dataset.upi; R.whoseCode = who().map(b => b.textContent + b.getAttribute("aria-pressed")).join() === "Rohantrue,Riyafalse" && /&am=100\.00&/.test(upi()); who()[1].click(); R.theOther = /&am=(\d+)\.00&/.exec(upi())[1] === String(p.plan.amounts.u2) && one("#payCode .pay-for b").textContent === "₹" + p.plan.amounts.u2; one("#dlgBody [data-close]").click();
    // only my own part is another one: the others pay the same, so the message has it, and the plan stays as it was
    const plan = p.plan; await again(); ["u13", "u2"].forEach(m => share(m, "150")); share("me", "200"); await send(); R.tooLittle = one("#dlg").open && /The shares don’t add up to ₹600\./.test(one("#payForm").textContent) && p.plan === plan; share("me", "300"); await send(); R.sameForThem = last() === SAY_PAID(600, 150, "me@okaxis") && p.plan === plan;
    // what the group agreed on before the ride is the start, and another fare is shared the same way
    p.messages = []; p.plan = {total:600, amounts:{me:300, u13:100, u2:200}, by:"u2", accepted:["me", "u13", "u2"]}; T.redraw(); await again(); R.fromThePlan = one("#payTotal").value === "600" && vals() === "300,100,200"; type("#payTotal", "660"); R.sameWay = vals() === "330,110,220";
  };
  /* Only the app's own words count, from the ride's time on, and only amounts that fit the fare. */
  S.payRules = async (T, R, h) => {
    signIn(T); const st = (said, more, mins) => T.payState(rideOver(T, mins || 130, said, more || {})), of = (s, m) => s.rows.find(r => r.id === m) || {}, P = ["u3", SAY_PAID(640, 160), 60], none = s => !s.who.length && !s.by && !s.rows.length, words = t => none(st([["u3", t, 60]]));
    R.counts = st([P]).by === "u3" && of(st([P]), "me").left === 160 && st([P]).rows.length === 3; R.wholeWords = words(SAY_PAID(640, 160) + " thanks") && words("Hey, " + SAY_PAID(640, 160)) && words("I paid for the cab, my UPI ID: dev@okaxis") && words(SAY_PAID(640, 160, "Dev@okaxis")) && words(SAY_PAID(640, 160, 'dev@ok"axis')) && words(SAY_PAID(640, 160, "dev@okaxis&am=9")) && words(SAY_PAID(640, 160, "dev@gmail.com"));
    R.notBeforeItLeaves = none(st([["u3", SAY_PAID(640, 160), 1]], {}, -5)); R.notFromEarlier = none(st([["u3", SAY_PAID(640, 160), 145]])); R.aLittleEarly = st([["u3", SAY_PAID(640, 160), 135]]).by === "u3"; R.onlyRiders = none(st([["u7", SAY_PAID(640, 160), 60]])); R.onlyMyRides = none(st([P], {members:["u3", "u2", "u13"]}));
    R.moreThanTheFare = words(SAY_PAID(640, 300)) && words(SAY_PAID(100001, 160)) && st([["u3", SAY_PAID("1,00,000", 160), 60]]).by === "u3" && st([["u3", SAY_PAID(640, 213), 60]]).by === "u3"; const two = st([P, ["u2", SAY_PAID(600, 150, "riya@ybl"), 50]]); R.twoOfThem = !two.by && two.who.join() === "u3,u2" && !two.rows.length; R.untilOneTakesItBack = st([P, ["u2", SAY_PAID(600, 150, "riya@ybl"), 50], ["u2", NOT_ME, 40]]).by === "u3";
    const me = said => of(st([P].concat(said)), "me"); R.moreNow = me([["me", SAY_SHARE(160), 50], ["u3", SAY_PAID(680, 170), 40]]).left === 10 && me([["me", SAY_SHARE(160), 50], ["u3", SAY_PAID(680, 170), 40]]).owes; const less = me([["me", SAY_SHARE(160), 50], ["u3", SAY_PAID(600, 150), 40]]); R.lessNow = less.left === -10 && !less.owes;
    R.withoutAnAmount = !me([["me", SAY_SHARE(), 50]]).owes && !me([["me", "I’ve paid my share: ₹160 ✅", 50]]).owes; R.notYet = me([["me", SAY_SHARE(160), 50], ["me", NOT_YET, 40]]).left === 160; R.onlySince = me([["me", SAY_SHARE(160), 70]]).owes === true;
    const plan = (total, u3, u2, u13, mine) => ({plan:{total:total, amounts:{u3:u3, u2:u2, u13:u13, me:mine}, by:"u3", accepted:["u3"]}}), Q = ["u3", SAY_PAID(640), 60], q = more => st([Q], more); R.fromThePlan = of(q(plan(640, 140, 200, 0, 300)), "me").left === 300 && !of(q(plan(640, 140, 200, 0, 300)), "u13").owes;
    const lost = s => of(s, "me").share === null && of(s, "me").owes; R.anotherPlan = lost(q(plan(600, 100, 200, 0, 300))) && lost(q({plan:null})); R.planThatDoesntAddUp = lost(q(plan(640, 140, 300, 300, 300)));
    T.users["gone-1"] = {name:"Deleted account", gone:true}; R.nobodyWaitsForThem = st([P], {members:["u3", "gone-1", "me"]}).rows.map(r => r.id).join() === "me";
    // two who say so: nobody is asked for money. Afterwards the chat is closed: the code stays, but there's nothing to tap that would send a message
    const page = async (said, more, mins) => { st(said, more, mins); await openPlan(T, h); }; await page([P, ["u2", SAY_PAID(600, 150, "riya@ybl"), 50]]); R.dontPay = /^Dev and Riya both say they paid for the cabDon’t pay anyone until they’ve sorted it out\./.test(payCard()) && !one("[data-upi]") && !payTap("copy"); await page([["u3", SAY_PAID(640, 160), 300]], {}, 400); R.closed = !!payTap("copy") && !!one("[data-upi]") && !payTap("done") && /This ride’s chat is closed, so Dev sees it only in their UPI app\./.test(payCard());
    await page([], {}, 400); R.nothingLeftToAsk = !one(".pay-card") && !/adds their UPI ID here/.test(one("#boardTabBody").textContent) && !!one("#spTotal"); await page([], {}, -90); R.beforeTheRide = !one(".pay-card") && /After the ride, whoever paid for the cab adds their UPI ID here\./.test(one("#boardTabBody").textContent);
  };
  /* Home's ticket says it, too, while the ride is under way; and without signal the payment is said later. */
  S.payHome = async (T, R, h) => {
    signIn(T); const p = rideOver(T, 25, [["u3", CAB, 28], ["u3", SAY_PAID(640, 160), 3]]), ticket = () => one("#homeSide .next-ride"); T.go("explore"); T.redraw(); await h.wait(60); R.theRideIsDone = !one("#homeSide .crew-now"); R.onTheTicket = /Dev paid for the cab\. Your share is ₹160\./.test(ticket().textContent) && ticket().querySelector('[data-act="split"]').textContent === "Pay" && !!ticket().querySelector("[data-board]");
    ticket().querySelector('[data-act="split"]').click(); await h.wait(60); R.leadsThere = T.state.boardPool === p.id && !!payTap("copy"); one("#demoSignal").click(); await h.wait(60); R.stillThere = !!payTap("copy") && !!payTap("done"); payTap("done").click(); await h.wait(60); R.waits = !fromMe(p) && /^You’ve paid Dev ₹160It goes out by itself once you’re online\./.test(payCard()) && /You: Not sent yet, ₹160$/.test(payList()) && !all(".pay-list li").pop().className;
    one("#demoSignal").click(); await h.wait(80); R.thenItsOut = fromMe(p) === SAY_SHARE(160) && /You: You’ve paid, ₹160$/.test(payList()); T.go("explore"); await h.wait(60); R.ticketAsBefore = !/paid for the cab/.test(ticket().textContent) && !!ticket().querySelector('[data-act="contacts"]');
  };
  /* What a camera reads in the code is the payment, in both looks and in the dark; and when the little library that draws it doesn't come, the ID is
     enough. This one needs the library from outside, like the story picture. */
  S.payCode = async (T, R, h) => {
    signIn(T, "woman"); const add = document.head.appendChild; let refuse = true; document.head.appendChild = function(x){ if (refuse && /qrcode/.test(x.src || "")){ setTimeout(() => x.onerror(new Event("error"))); return x; } return add.call(this, x); }; delete window.qrcode;
    const p = rideOver(T, 130, [["u3", SAY_PAID(640, 160), 40]]); await openPlan(T, h); R.withoutTheLibrary = await h.until(() => one(".pay-code").hidden) && onScreen(one(".pay-id")) && onScreen(payTap("copy")); refuse = false; p.messages[0].text = SAY_PAID(642, 160); T.redraw();
    R.theLibraryCame = await h.until(() => !!one(".pay-code svg"), 20000) && onScreen(one(".pay-code")); const small = readCode(one(".pay-code svg")), link = one(".pay-code").dataset.upi; R.readsThePayment = small.said === link && /^upi:\/\/pay\?pa=dev@okaxis&pn=Dev%20P\.&am=160\.00&cu=INR&tn=Cab%20share%20/.test(link) && small.eyes && small.medium && small.whole; if (!R.readsThePayment) R.read = small.said;
    one(".pay-code").click(); await h.wait(60); await h.still(); const big = one("#payCode svg"), box = one("#payCode .pay-big").getBoundingClientRect(); R.theBigOne = /^Scan to pay Dev/.test(one("#dlg").textContent.trim()) && readCode(big).said === link && box.width >= 240 && Math.abs(box.width - box.height) < 1 && /^QR code to pay Dev ₹160$/.test(one("#payCode .pay-big").getAttribute("aria-label"));
    const seen = () => getComputedStyle(big).fill + " on " + getComputedStyle(big.parentElement).backgroundColor, light = seen(); document.documentElement.setAttribute("data-theme", "dark"); await h.still(); R.darkOnWhite = light === "rgb(10, 16, 51) on rgb(255, 255, 255)" && seen() === light && big.getAttribute("viewBox").startsWith("-4 -4 "); document.documentElement.removeAttribute("data-theme"); document.head.appendChild = add;
  };
  /* On the narrowest phones: nothing sticks out, an ID of usual length breaks nowhere but in front of its @, everything is easy to tap, and the chat keeps its room. */
  S.payNarrow = async (T, R, h) => {
    await h.font(); signIn(T, "woman"); all(".demo-note").forEach(n => { n.style.display = "none"; }); pretend(T.TOUCH, "matches", true); const size = e => e.getBoundingClientRect(), wide = () => document.documentElement.scrollWidth <= screenWide(), cut = root => all(root + " .btn, " + root + " b, " + root + " small, " + root + " h3").filter(onScreen).filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(called), lines = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects().length; }, tap = root => all(root + " button, " + root + " input").filter(onScreen).filter(b => getComputedStyle(b).display !== "inline" && (size(b).height < 39.5 || size(b).width < 39.5)).map(called);
    const fine = (name, root) => { const c = cut(root), s = tap(root); R[name] = wide() && !c.length && !s.length; if (!R[name]) R[name + "Is"] = [document.documentElement.scrollWidth, c.join(), s.join()].join(" / "); };
    const p = rideOver(T, 100, [["u3", SAY_PAID("1,00,000", "25,000", "devpratap.singh23@okhdfcbank"), 40], ["u13", SAY_SHARE("25,000"), 20]]); await openPlan(T, h); await h.still(); fine("owes", "#boardTabBody"); R.idBreaksAtTheAt = Array.from(one(".pay-id b").childNodes).filter(n => n.nodeType === 3).map(n => n.data + lines(n)).join() === "devpratap.singh231,@okhdfcbank1"; T.state.boardTab = "chat"; T.redraw(); await h.still(); fine("chat", "#crewBar"); R.room = size(one(".pay-line")).height <= 62 && one("#chatLog").clientHeight >= 90; if (!R.room) R.roomIs = [size(one(".pay-line")).height, one("#chatLog").clientHeight].map(Math.round).join();
    p.messages[0].text = SAY_PAID(640, 160, "a-very-long-name.with-dots_and-9876543210@averylonghandle"); await openPlan(T, h); await h.still(); fine("longestId", "#boardTabBody"); T.state.boardTab = "chat"; T.redraw(); await h.still(); R.longestInTheChat = wide() && all("#chatLog .bubble, #chatLog .msg").every(e => size(e).right <= screenWide());
    T.state.ridesTab = "history"; T.go("rides"); await h.wait(60); await h.still(); fine("rides", "#ridesBody, .ride .pay-line"); const mine = rideOver(T, 100, [["u13", SAY_SHARE(33), 1]], {host:"me", members:["me", "u13", "u2"], fare:550}); mine.messages.unshift({type:"msg", from:"me", text:SAY_PAID(660, null), at:new Date(Date.now() - 600000)}); mine.plan = {total:660, amounts:{me:200, u13:33, u2:427}, by:"me", accepted:["me"]}; await openPlan(T, h); await h.still(); fine("payer", "#boardTabBody");
    payTap("ask").click(); await h.wait(60); await h.still(); fine("theBox", "#dlgBody"); R.sendInSight = onScreen(one('#payForm button[type="submit"]')) && size(one("#dlg")).right <= screenWide() && size(one("#dlg")).left >= 0; T.closeDialog(); await h.wait(60);
  };
  /* On a laptop the code is what a phone scans, so it's bigger, and the words say so. */
  S.payLaptop = async (T, R, h) => {
    await h.font(); signIn(T); pretend(T.TOUCH, "matches", false); rideOver(T, 130, [["u3", SAY_PAID(640, 160), 40]]); await openPlan(T, h); await h.still(); const size = e => e.getBoundingClientRect(), code = one(".pay-code"); R.scanIt = /Scan the code with your UPI app: the amount is already in it\./.test(payCard()); R.idBesideTheCode = code.hidden || size(code).width >= 170 && size(one(".pay-id")).left > size(code).right && size(one(".pay-id")).bottom < size(code).bottom;
    R.notTooWide = size(one(".pay-card")).width <= 561 && Math.abs(size(one(".pay-list")).width - size(one(".pay-card")).width) < 2; one("#demoSignal").click(); await h.wait(60); R.withoutSignal = !!payTap("copy");
  };
})();
