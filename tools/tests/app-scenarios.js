/* Travel Saathi app checks, run by tools/test.py in a demo-mode copy of site/app.html in headless Edge or Chrome.
   Each scenario gets T (the app's insides, see HOOK_NAMES in tools/test.py), R (put results here: true = good) and helpers.
   Name every result so that true means "works": a false value or a thrown error fails the scenario.
   Never count on the computer being fast or slow enough: hold things back and release them in order (see shareClosedEarly).
   They run on a phone-sized page (390 x 844); one whose name ends in "Laptop" gets 1280 x 800.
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
    for (const v of ["explore", "find", "start", "rides", "board", "profile", "privacy", "terms", "contact"]){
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
  /* "Left 5 min ago" moves with the clock without redrawing the page. */
  S.timeWords = async (T, R, h) => {
    const gone = T.pools.find(x => !x.cancelled && T.isDeparted(x));
    R.departedPool = !!gone; if (!gone) return;
    const box = document.createElement("div"); box.innerHTML = T.poolCard(gone, {}); document.body.appendChild(box);
    const el = box.querySelector("[data-left]");
    R.cardsMarked = !!el;
    if (el){
      el.dataset.left = String(Date.now() - 3 * 3600000);
      T.tickLeftWords();
      R.wordsMoved = el.textContent === "Left 3 h ago";
    }
    box.remove();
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
    R.ownPoolNotRepeated = !document.getElementById("card-" + id) && !!document.querySelector("#homeSide .next-ride");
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
    T.LIVE.on = true; T.LIVE.uid = "student-1"; T.LIVE.sb = sb; T.LIVE.features = {version:14};
    signIn(T); await T.liveAdminCheck();
    R.noCheckBeforeUpdate = asked.length === 0 && T.state.isAdmin === false;
    T.LIVE.features = {version:15, admin:true};
    await T.liveAdminCheck();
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
        health:{emailsToday:3, emailsFailed:0, pushToday:2, pushFailed:0, devices:9, cleanupAt:iso(-3600000), unfinished:1, version:18}},
      admin_reports:[{id:7, created_at:iso(-7200000), status:"new", reason:"Didn’t show up", details:"<b>We</b> waited", note:null, about:"s-1",
        about_name:"Kabir <N>", about_suspended:false, reporter_name:"Riya S.", pool:"p-1", from_name:"Bidholi campus", to_name:"ISBT Dehradun",
        departs_at:iso(-3600000), nth:2}],
      admin_pools:[{id:"p-1", departs_at:iso(86400000), created_at:iso(-86400000), from_name:"Bidholi campus", to_name:"ISBT Dehradun", seats:4,
        riders_count:2, women_only:false, cancelled:false, archived:false, host:"s-2", reports:0,
        riders:[{id:"s-2", name:"Riya S.", joined:iso(-86400000), host:true}, {id:"s-1", name:"Kabir N.", joined:iso(-3600000), host:false}]}],
      admin_students:[{id:"s-1", name:"Kabir N.", campus:"bidholi", created_at:iso(-20*86400000), pools:3, hosted:0, reports:2, blocked_by:1, gender_changes:2, gender_changed_at:"2026-12-12T08:00:00Z", suspended_since:null}]
    };
    T.LIVE.on = true; T.LIVE.uid = "owner-1"; T.LIVE.features = {version:18, admin:true, safety:true};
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
    R.health = document.querySelectorAll("#admHealthList .adm-dot.ok").length === 5;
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
    R.trainSearchWorksAfterSignIn = !!document.getElementById("card-" + p.id) && !document.querySelector('#findGrid [data-act="signin"]');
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

  /* ---------- thanks after a ride (v52) ---------- */
  /* The demo: the finished ride in My rides > History has a thanks card with a Thank button for every co-rider, the
     host too. Thanking opens the box with the optional reasons; then that co-rider shows "Thanked", a co-rider thanks
     you back (the demo's made-up notice: a heart in the bell, opens Profile) and Profile counts it. The same card is at
     the top of that ride's pool chat; upcoming pools and rides over a week old have none; the join box shows how often
     a host was thanked, only to signed-in students; the words are readable in light and dark. */
  S.thanksDemo = async (T, R, h) => {
    signIn(T);
    const past = T.pools.find(p => T.isMember(p) && T.isDeparted(p) && !p.cancelled);
    R.demoRide = !!past;
    if (!past) return;
    const others = past.members.filter(m => m !== "me"), who = others.find(m => m !== past.host);
    T.state.ridesTab = "history"; T.go("rides"); await h.wait(400);
    let card = document.querySelector("#ridesList .thx");
    R.cardOnRide = !!card && /How was the ride\?/.test(card.textContent) && /You can until/.test(card.textContent);
    R.buttonPerCoRider = !!card && card.querySelectorAll("[data-thank]").length === others.length && !!card.querySelector('[data-thank="' + past.host + '"]');
    if (!card) return;
    for (const theme of ["light", "dark"]){
      document.documentElement.setAttribute("data-theme", theme); await h.wait(700);   // colours fade over: measure after
      const faint = window.__readable(card);
      R[theme + "Readable"] = faint.length === 0;
      if (faint.length) R[theme + "Faint"] = faint.slice(0, 4).join(" | ");
    }
    document.documentElement.removeAttribute("data-theme"); await h.wait(300);
    card.querySelector('[data-thank="' + who + '"]').click(); await h.wait(300);
    const dlg = document.getElementById("dlg");
    R.boxOpens = dlg.open && /Thank /.test(document.getElementById("dlgTitle").textContent) && dlg.querySelectorAll(".thx-chips .chip").length === 4;
    const chip = dlg.querySelector('.thx-chips [data-kind="on_time"]');
    chip.click();
    R.reasonPicked = chip.getAttribute("aria-pressed") === "true";
    R.boxReadable = window.__readable(dlg).length === 0;
    document.getElementById("thxSend").click(); await h.wait(400);
    card = document.querySelector("#ridesList .thx");
    R.boxCloses = !dlg.open;
    R.showsThanked = !!card && !card.querySelector('[data-thank="' + who + '"]') && /Thanked/.test(card.textContent) &&
      card.querySelectorAll("[data-thank]").length === others.length - 1;
    await h.wait(2800);
    const n = T.state.notifs[0];
    R.thankedBack = !!n && n.kind === "thanks" && /thanked you for the ride/.test(n.text);
    document.getElementById("bellBtn").click(); await h.wait(200);
    const item = document.querySelector("#bellMenu [data-n]");
    R.heartInBell = !!item && item.innerHTML.indexOf("M20.8 4.6") >= 0;
    if (item) item.click();
    await h.wait(400);
    R.opensProfile = T.state.view === "profile";
    const mine = document.querySelector(".thx-me");
    R.profileCounts = !!mine && mine.querySelector(".thx-big").textContent === "1" && /most often for being friendly/.test(mine.textContent);
    T.state.boardPool = past.id; T.go("board"); await h.wait(400);
    R.inPoolChat = !!document.querySelector('[data-view="board"] .thx');
    const soon = T.pools.find(p => !T.isDeparted(p));
    R.noneBeforeLeaving = T.thanksStrip(Object.assign({}, soon, {members:["me"].concat(soon.members)})) === "";
    R.noneAfterAWeek = T.thanksStrip(Object.assign({}, past, {time:new Date(Date.now() - 8*86400000)})) === "";
    T.state.blocked.push(past.host);
    const strip = document.createElement("div"); strip.innerHTML = T.thanksStrip(past);
    R.blockedLeftOut = !strip.querySelector('[data-thank="' + past.host + '"]') && strip.querySelectorAll("li").length === others.length - 1;
    T.state.blocked.pop();
    const jp = T.pools.find(p => !T.isDeparted(p) && !T.isMember(p) && !p.women && T.free(p) > 0 && T.thanksLine(p.host));
    if (jp) T.joinPool(jp);
    await h.wait(300);
    R.joinBoxLine = !!jp && dlg.open && /Thanked \d+ times? by co-riders/.test(dlg.querySelector(".thx-host") ? dlg.querySelector(".thx-host").textContent : "");
    T.closeDialog();
    const keep = T.me; T.me = null;
    R.noneForVisitors = !!jp && T.thanksLine(jp.host) === "";
    T.me = keep;
  };
  /* Thanks on the live site (v52), with a pretend database: nothing at all until update 17 is installed (no calls, no
     card, no privacy policy lines); then the numbers load (at most once a minute, unless a new thanks notice came in),
     "Thanked" comes from the database, Profile and the join box show the numbers, sending calls thank_rider with the
     reasons, a refusal is shown, and a thanks notice from the database opens Profile. */
  S.thanksLive = async (T, R, h) => {
    const calls = [], thanksCalls = () => calls.filter(c => /thank/.test(c[0]));
    const data = {my_thanks:{count:3, kinds:{fair:2, on_time:1}, sent:[{pool:"p-9", to:"s-2"}]}, thanks_counts:{"s-2":5}};
    let refuse = false;
    const rpc = (fn, args) => { calls.push([fn, args]);
      if (refuse && fn === "thank_rider") return Promise.resolve({data:null, error:{message:"Thanks can only be sent in the first 7 days after a ride."}});
      return Promise.resolve({data:fn in data ? data[fn] : null, error:null}); };
    T.LIVE.on = true; T.LIVE.uid = "student-1"; T.LIVE.features = {version:16};
    T.LIVE.sb = {rpc:rpc};
    signIn(T);
    const past = T.pools.find(p => T.isMember(p) && T.isDeparted(p) && !p.cancelled);
    await T.liveThanksLoad(["s-2"], true);
    T.go("profile"); await h.wait(300);
    R.hiddenBeforeUpdate = thanksCalls().length === 0 && !T.canThank(past) && !document.querySelector(".thx-me") && T.thanksLine("s-2") === "";
    T.go("privacy"); await h.wait(200);
    R.policyWaits = !/Thanks after a ride/.test(document.getElementById("privacyBody").textContent);
    T.LIVE.features = {version:17, thanks:true};
    await T.liveThanksLoad(["s-2"], true);
    R.loads = thanksCalls().map(c => c[0]).join() === "my_thanks,thanks_counts" && JSON.stringify(thanksCalls()[1][1]) === JSON.stringify({p_users:["s-2"]});
    R.counted = T.state.thanks.count === 3 && T.state.thanks.counts["s-2"] === 5 && T.state.thanks.sent["p-9:s-2"] === true;
    await T.liveThanksLoad(["s-2"]);
    R.onceAMinute = thanksCalls().length === 2;
    T.go("profile"); await h.wait(300);
    const mine = document.querySelector(".thx-me");
    R.profileCard = !!mine && mine.querySelector(".thx-big").textContent === "3" && /most often for being fair with the fare and being on time/.test(mine.textContent);
    R.joinLine = /Thanked 5 times by co-riders/.test(T.thanksLine("s-2"));
    R.canThankNow = T.canThank(past);
    const ride = Object.assign({}, past, {id:"p-9", host:"s-2", members:["s-2", "me", "s-3"]});
    const d = document.createElement("div"); d.innerHTML = T.thanksStrip(ride);
    R.thankedFromDatabase = !d.querySelector('[data-thank="s-2"]') && !!d.querySelector('[data-thank="s-3"]') && /Thanked/.test(d.textContent);
    T.go("privacy"); await h.wait(200);
    R.policyMentions = /Thanks after a ride/.test(document.getElementById("privacyBody").textContent);
    calls.length = 0;
    R.sendCalls = (await T.liveThank(ride, "s-3", ["friendly"])) === true && calls.length === 1 && calls[0][0] === "thank_rider" &&
      JSON.stringify(calls[0][1]) === JSON.stringify({p_pool:"p-9", p_to:"s-3", p_kinds:["friendly"]});
    refuse = true;
    R.refusalShown = (await T.liveThank(ride, "s-3", [])) === false && /first 7 days/.test(document.getElementById("toasts").textContent);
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
      document.documentElement.setAttribute("data-theme", theme); await h.wait(700);   // colours fade over: measure after
      const found = [];
      for (const v of ["explore", "find", "start", "rides", "board", "profile", "admin"]){
        T.go(v); await h.wait(v === "admin" ? 500 : 250);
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
    T.go("find"); await h.wait(250);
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
    const change = async g => { $("#pfEdit").click(); $("#pfGender").value = g; $("#pfForm").requestSubmit(); await h.wait(700); };   // colours fade over
    const SAND = "rgb(242, 230, 214)", USUAL_BARS = "#F2E6D6 #070B24";
    forget(); root.setAttribute("data-theme", "light"); await h.wait(700);
    note("visitorsUsual", !T.me && !on() && page() === SAND && bars() === USUAL_BARS);
    for (const g of ["man", "other"]){
      signIn(T, g); await prefs();
      note(g + "Usual", !on() && saved() === null && page() === SAND && !$("[data-look-set]"));
    }
    // she changes her profile to Woman: the look comes at once, with its switch and its message
    await change("woman");
    note("followsProfile", on() && saved() === "blush" && page() === "rgb(252, 238, 242)" && bars() === "#FCEEF2 #1F0A17" && pressed("blush"));
    await h.wait(1200);
    const classic = [...document.querySelectorAll("#toasts button")].find(b => b.textContent === "Use classic");
    note("toldOnce", !!classic && /blush look/.test($("#toasts").textContent) && localStorage.getItem("ts-look-told") === "1");
    if (classic) classic.click(); await h.wait(700);
    note("classicFromMessage", !on() && saved() === "classic" && page() === SAND && bars() === USUAL_BARS && pressed("classic"));
    // Classic stays after signing out and in again; the switch brings the look back; no second message
    $("#pfSignOut").click(); await h.wait(300);
    signIn(T, "woman"); await prefs();
    note("classicRemembered", !on() && saved() === "classic" && pressed("classic"));
    $('[data-look-set="blush"]').click(); await h.wait(2200);
    note("switchBack", on() && saved() === "blush" && pressed("blush") && !/Prefer the classic/.test($("#toasts").textContent));
    // dark mode: a plum page, and the cards keep their light colours and navy words
    T.go("find"); root.setAttribute("data-theme", "dark"); await h.wait(700);
    const card = $("#findGrid .pcard");
    note("plumPage", page() === "rgb(31, 10, 23)");
    note("cardsStayLight", css(card, "backgroundColor") === "rgb(255, 251, 252)" && css(card, "color") === "rgb(10, 16, 51)");
    root.setAttribute("data-theme", "light");
    // the next visit opens in the look, and loading keeps it until the profile is there
    const opener = document.body.querySelector("script");   // the small one at the very top of the page (shell.html)
    root.removeAttribute("data-look"); new Function(opener.textContent)();
    note("opensInIt", on() && root.classList.contains("booting"));
    const her = T.me; T.me = null; T.paintLook();
    note("loadingKeepsIt", on() && saved() === "blush");
    T.me = her; root.classList.remove("booting"); T.paintLook();
    await prefs(); await change("man");
    note("endsWithProfile", !on() && saved() === null && !$("[data-look-set]"));
    await change("woman"); $("#pfSignOut").click(); await h.wait(700);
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
        channel(name){ const c = {on(){ return c; }, subscribe(){ listening.add(name); return c; }, unsubscribe(){ listening.delete(name); }}; return c; },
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
    R.listensAfresh = asHer.length === 3 && fake.listening.size === 3 && !asHer.some(n => fake.listening.has(n)) && fake.rt.accessTokenValue === null;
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
    const shown = () => women.some(p => !!document.getElementById("card-" + p.id)) || document.querySelectorAll("main .pcard.women").length > 0;
    R.someExist = women.length > 0;
    T.go("explore"); await h.wait(200); R.notOnHome = !shown();
    T.go("find"); await h.wait(200); R.notInSearch = !shown() && document.querySelectorAll("#findGrid .pcard").length > 0;
    document.getElementById("fWomen").click(); await h.wait(100);
    R.filterSaysSignIn = /Sign in to see women-only pools/.test(document.getElementById("findGrid").textContent) && !!document.querySelector('#findGrid [data-act="signin"]');
    document.getElementById("fWomen").click();
    // the shared link
    const body = () => document.getElementById("dlgBody"), dlg = document.getElementById("dlg"), si = document.getElementById("dlgSignin");
    T.sharedReady = true; T.sharedPool = women[0].id; T.openSharedPool(); await h.wait(100);
    R.linkSaysSignIn = dlg.open && /Sign in with your UPES email to see it/.test(body().textContent) && !body().querySelector(".pcard");
    document.getElementById("sharedIn").click(); await h.wait(100);
    R.opensSignIn = si.open && !dlg.open;
    signIn(T, "woman"); await h.wait(500);
    R.thenOpensThePool = dlg.open && !!body().querySelector(".pcard");
    T.closeDialog(); T.go("find"); await h.wait(200);
    R.womenSeeThem = women.every(p => T.pools.includes(p)) && document.querySelectorAll("#findGrid .pcard").length >= women.length;
    // a link to a pool that isn't there, for someone signed in
    T.sharedPool = "00000000-0000-4000-8000-000000000000"; T.openSharedPool(); await h.wait(100);
    R.goneSaysSo = !dlg.open && /isn’t on the board any more/.test(document.getElementById("toasts").textContent);
  };
})();
