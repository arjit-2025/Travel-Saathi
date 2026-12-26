/* Travel Saathi start-up checks (v56): how the app opens on the real site. tools/test.py runs each one in a copy of
   site/app.html that starts the way travelsaathi.site does (no sample pools), with a pretend database and a pretend Supabase
   library. Nothing is answered until the check says so: every moment of the start can be looked at, however fast or slow the
   computer is.
     L.<name> = {before(net), run(T, R, h, net)}   "before" runs at the very top of the page, before the app's own code.
     net.library           the two addresses the app gets for the library: /lib/here.js, /lib/missing.js (not there) or
                           /lib/never.js (no answer)
     net.session           who is signed in on this device: {id, email}, or null
     net.listening         the live channels that are open now
     net.asked             every question so far, in order: {what, early, detail, done}
     net.on(what, answer)  answers this question from now on, also the ones already waiting: a value, or a function of the question
     net.off(what)         keeps the answers back again
     An answer that throws is an error with the database's own words (code P0001); fault(code, words) throws any other one.
     net.dead = true       every question fails, as without internet
   R.name = true means "works" and false fails the check, like in app-scenarios.js. */
(function(){
  const L = window.__LIVE__ = {};

  /* ---------- the pretend network ---------- */
  const asked = [], answers = {}, seen = {};
  const settle = q => {
    if (q.done) return;
    if (net.dead){ q.done = true; q.no("TypeError: Failed to fetch"); return; }
    if (!(q.what in answers)) return;
    q.done = true;
    try { const a = answers[q.what]; q.yes(typeof a === "function" ? a(q) : a); } catch(e){ q.no(e.message, e.more); }
  };
  const ask = (what, detail, early) => new Promise((yes, no) => { const q = {what, detail, early:!!early, done:false, yes, no:(m, more) => no(Object.assign(new Error(m), {more:more}))}; asked.push(q); settle(q); });
  const net = window.__net = {asked, seen, library:["/lib/here.js", "/lib/missing.js"], session:null, dead:false, listening:[],
    on(what, a){ answers[what] = a; asked.filter(q => q.what === what).forEach(settle); }, off(what){ delete answers[what]; },
    count:what => asked.filter(q => q.what === what).length, waiting:what => asked.filter(q => q.what === what && !q.done).length};
  net.on("getSession", () => ({session:net.session ? {user:net.session} : null})); net.on("getUser", () => ({user:net.session}));
  // the questions the app asks before the library is there (005-opening)
  window.fetch = url => { const m = /\/rest\/v1\/rpc\/(\w+)\?apikey=/.exec(String(url));
    return m ? ask(m[1], null, true).then(d => new Response(JSON.stringify(d), {status:200}), e => { throw new TypeError(e.message); }) : Promise.reject(new TypeError("Failed to fetch")); };
  // supabase-js answers with {data, error} and never throws; /lib/here.js puts this in its place
  const told = p => p.then(d => ({data:d, error:null}), e => ({data:null, error:Object.assign({message:e.message, code:"P0001"}, e.more)}));
  const from = table => { const ops = [], q = new Proxy({}, {get(_, k){
    if (k === "then") return (f, r) => { const verb = ["insert", "update", "upsert", "delete"].find(v => ops.some(o => o[0] === v)); return told(ask(table + (verb ? "." + verb : ""), ops)).then(f, r); };
    return (...a) => { ops.push([k, a]); return q; }; }}); return q; };
  net.sdk = {createClient:() => ({from, rpc:(fn, args) => told(ask(fn, args)), realtime:{},
    channel(name){ const c = {name, on:() => c, subscribe(f){ net.listening.push(c); if (f) setTimeout(() => f("SUBSCRIBED"), 0); return c; }}; return c; },
    removeChannel(c){ net.listening = net.listening.filter(x => x !== c); return Promise.resolve("ok"); },
    auth:{getSession:() => told(ask("getSession")), getUser:() => told(ask("getUser")), onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; },
      signInWithOtp:x => told(ask("signInWithOtp", x)), verifyOtp:x => told(ask("verifyOtp", x)), signOut:() => told(ask("signOut"))}})};
  // what was on the page at any moment, however short
  new MutationObserver(() => {
    if (!net.boardGiven && cards()) seen.madeUpPools = true;
    if (document.getElementById("signInTop")) seen.signInButton = true;
    if (document.body && document.documentElement.getAttribute("data-look") !== "blush") seen.usualLook = true;
    if (Array.from(document.querySelectorAll("[data-demo]")).some(e => !e.hidden)) seen.demoNote = true;
  }).observe(document, {childList:true, subtree:true, attributes:true, attributeFilter:["hidden", "data-look"]});

  /* ---------- helpers ---------- */
  const $ = s => document.querySelector(s), text = s => { const e = $(s); return e ? e.textContent.replace(/\s+/g, " ") : ""; };
  const cards = () => document.querySelectorAll("#exploreGrid .pcard:not(.ghost)").length, ghosts = s => document.querySelectorAll(s + " .ghost").length;
  const note = () => $("#netNote").hidden ? "" : text("#netNote"), booting = () => document.documentElement.classList.contains("booting");
  const id = n => "0000000" + n + "-0000-4000-8000-000000000000", iso = h => new Date(Date.now() + h * 3600000).toISOString();
  const ME = {id:"bbbbbbbb-0000-4000-8000-000000000002", email:"riya.s@stu.upes.ac.in"}, AMAN = "aaaaaaaa-0000-4000-8000-000000000001";
  const row = (n, h, more) => Object.assign({id:id(n), departs_at:iso(h), created_at:iso(-20), direction:"out", campus:"bidholi", hub:"isbt", cab:"sedan", seats:4, fare:600, bags:"one", women_only:false, stops:[],
    members_count:1, from_name:"Bidholi campus", from_lat:30.42, from_lng:77.97, to_name:"ISBT Dehradun", to_lat:30.29, to_lng:78}, more);
  const theirs = (n, h, more) => row(n, h, Object.assign({host_id:AMAN, host:{name:"Aman K."}, note:"", trip_code:"", cancelled:false, from_address:"UPES", to_address:"ISBT"}, more));
  const withMe = (n, h, more) => theirs(n, h, Object.assign({members_count:2, riders:[{user_id:AMAN, joined_at:iso(-9), who:{name:"Aman K."}}, {user_id:ME.id, joined_at:iso(-8), who:{name:"Riya S."}}], messages:[], chat_reads:[], fare_plans:null}, more));
  /* What the page remembers of the next ride for its opening: when it's over, and when it leaves. */
  const rideAt = (h, from) => { const t = +(from || Date.now()) + h * 3600000; return (t + 2 * 3600000) + " " + t; };
  const single = q => (q.detail || []).some(o => o[0] === "maybeSingle");
  /* The database, from the student's side: the pools still to come, and the ones the student is in. */
  const student = (net, board, mine, gender) => {
    net.on("profiles", q => single(q) ? {name:"Riya S.", campus:"bidholi"} : []);
    net.on("profile_private", {email:ME.email, gender:gender || "other", phone:"+91 90000 00000", share_default:false});
    net.on("pools", () => { net.boardGiven = true; return board; }); net.on("pool_members", () => mine.map(p => ({pools:p})));
    net.on("blocks", []); net.on("notifications", []); net.on("db_features", {version:18}); net.on("is_admin", false);
    net.on("my_thanks", {count:0, kinds:{}, sent:[]}); net.on("thanks_counts", {}); net.on("my_rides", []);
  };
  const visitors = (net, rows) => { net.on("db_features", {version:18}); net.on("visitor_pools", () => { net.boardGiven = true; return rows; }); };
  const signedIn = net => { net.session = ME; localStorage.setItem("sb-test-auth-token", "{}"); localStorage.setItem("ts-push-ask-" + ME.id, String(Date.now())); };
  /* The app gives up on an answer after 20 seconds; here sooner, so that nobody has to wait. */
  const limit = ms => { const real = window.setTimeout; window.setTimeout = (f, t, ...a) => real(f, t === 20000 ? ms : t, ...a); };
  const typeInto = (s, v) => { const e = $(s); e.value = v; e.dispatchEvent(new Event("input", {bubbles:true})); };

  /* ---------- a visitor ---------- */
  /* The first address for the library never answers, and neither does the question about the database's version. */
  L.openVisitor = {
    before(net){ net.library = ["/lib/never.js", "/lib/here.js"]; },
    async run(T, R, h, net){
      R.pageShows = getComputedStyle($("main")).visibility === "visible" && /Where are you going/.test(text("#exploreTitle")) && !!$("#signInTop");
      R.placeholders = ghosts("#exploreGrid") >= 3 && !cards();
      R.asksAtOnce = net.asked.map(q => q.what + q.early).sort().join() === "db_featurestrue,visitor_poolstrue";
      net.on("visitor_pools", () => { net.boardGiven = true; return [row(1, 5), row(2, 9)]; });
      R.poolsWithoutLibrary = await h.until(() => cards() === 2) && !window.supabase;
      R.hostsNotShown = !/Aman/.test(text("#exploreGrid")) && /Hosted by a UPES student/.test(text("#exploreGrid"));
      R.secondAddress = await h.until(() => !!window.supabase, 7000);
      R.live = await h.until(() => !booting() && T.LIVE.mode === "live" && !!T.LIVE.sb) && !note();
      R.versionAskedOnce = net.count("db_features") === 1;
      R.nothingMadeUp = !net.seen.madeUpPools && !net.seen.demoNote;
    }
  };
  /* A 3G line: a visitor's page and pools go first, the font and the library follow. A student's board needs the library, so with
     a sign-in saved here nothing waits. */
  const onSlowLine = net => { Object.defineProperty(navigator, "connection", {value:{effectiveType:"3g"}});
    const add = document.head.appendChild; net.added = [];   // what the app adds to the head, and whether the page was there by then
    document.head.appendChild = e => { net.added.push(e.tagName + (document.readyState === "loading" ? " early" : " after the page") + (e.fetchPriority === "high" ? ", important" : "")); return add.call(document.head, e); }; };
  L.openSlowLine = {
    before(net){ onSlowLine(net); visitors(net, [row(1, 5), row(2, 9)]); },
    async run(T, R, h, net){
      R.pageFirst = await h.until(() => net.added.length === 2) && net.added.sort().join() === "LINK after the page,SCRIPT after the page";
      R.poolsAskedAtOnce = net.asked.filter(q => q.early).map(q => q.what).sort().join() === "db_features,visitor_pools";
      R.live = await h.until(() => cards() === 2 && T.LIVE.mode === "live" && !!T.LIVE.sb && !booting());
    }
  };
  L.openSlowLineStudent = {
    before(net){ onSlowLine(net); signedIn(net); student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)]); },
    async run(T, R, h, net){
      R.nothingWaits = net.added.sort().join() === "LINK early,SCRIPT early, important";
      R.ownBoard = await h.until(() => !!$("#homeSide .next-ride") && cards() === 1 && T.LIVE.mode === "live");
    }
  };
  /* Neither address has the library: the board shows, says that it can't refresh, and carries on by itself later. */
  L.openNoLibrary = {
    before(net){ net.library = ["/lib/missing.js", "/lib/missing.js?2"]; visitors(net, [row(1, 5), row(2, 9)]); },
    async run(T, R, h, net){
      window.__same = true;
      R.board = await h.until(() => cards() === 2);
      R.saysSo = await h.until(() => /^No connection\. You see how it was at \d/.test(note())) && cards() === 2 && !booting();
      net.library[0] = "/lib/here.js";
      R.backByItself = await h.until(() => T.LIVE.mode === "live", 9000) && !note() && /Back online/.test(text("#toasts")) && window.__same === true;
    }
  };
  /* No internet at all: no sample pools, a button that tries again, and nothing the student typed gets lost. */
  L.openOffline = {
    before(net){ net.dead = true; },
    async run(T, R, h, net){
      window.__same = true;
      R.saysSo = await h.until(() => /Can’t connect right now/.test(text("#exploreGrid")) && /Can’t reach the Travel Saathi server/.test(note()));
      R.noPoolsMadeUp = !net.seen.madeUpPools && !net.seen.demoNote;
      T.go("find"); await h.wait(150); R.searchToo = /Can’t connect right now/.test(text("#findGrid"));
      T.go("start"); await h.wait(150); typeInto("#sNote", "Meet at the main gate");
      T.go("explore"); await h.wait(150);
      net.dead = false; $("#exploreGrid [data-act=retry]").click();
      R.placeholdersWhileTrying = ghosts("#exploreGrid") >= 3 && !note();
      await h.until(() => net.waiting("visitor_pools") > 0); visitors(net, [row(1, 5)]);
      R.poolsCome = await h.until(() => cards() === 1) && T.LIVE.mode === "live" && !note();
      R.nothingLost = window.__same === true && $("#sNote").value === "Meet at the main gate";
    }
  };
  /* The server is there but doesn't answer. "Try again" brings the placeholders back at once, also while a try is under way. */
  L.openHangs = {
    before(net){ limit(1200); net.on("db_features", {version:18}); },
    async run(T, R, h, net){
      const says = () => /Can’t connect right now/.test(text("#exploreGrid"));
      R.saysSo = await h.until(says, 12000);
      const n = net.count("visitor_pools"); await h.until(() => net.count("visitor_pools") > n, 12000); R.triesByItself = says();
      $("#exploreGrid [data-act=retry]").click(); R.placeholders = ghosts("#exploreGrid") >= 3 && !note();
      visitors(net, [row(1, 5)]); R.poolsCome = await h.until(() => cards() === 1) && T.LIVE.mode === "live";
    }
  };
  /* A question that gets no answer ends after 20 seconds, as if there were no connection; everything else goes through as it is. */
  L.answersInTime = {
    before(net){
      limit(300); visitors(net, [row(1, 5)]); const make = net.sdk.createClient, was = window.fetch; net.sdk.createClient = (a, b, o) => { net.options = o; return make(a, b, o); };
      window.fetch = (u, o) => /never/.test(u) ? new Promise((_, no) => o.signal.addEventListener("abort", () => no(new DOMException("signal is aborted without reason", "AbortError"))))
        : /echo/.test(u) ? Promise.resolve(new Response(JSON.stringify([o.method, o.headers.a]))) : was(u, o);
    },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting()); const ask = net.options.global.fetch;
      R.ends = await ask("/never").then(() => "", e => e.name + ": " + e.message) === "TypeError: Failed to fetch";
      R.goesThrough = (await (await ask("/echo", {method:"POST", headers:{a:"1"}})).json()).join() === "POST,1";
    }
  };
  /* The code in the inbox still works when it's asked for again within a minute (the page was reloaded). And without a connection
     the app doesn't say that the code is wrong. */
  L.codeStillGood = {
    before(net){ visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && T.LIVE.mode === "live" && !booting());
      $("#signInTop").click(); typeInto("#siEmail", ME.email);
      const err = s => $(s).hidden ? "" : $(s).textContent, send = () => $("#siEmailForm").requestSubmit(), check = () => $("#siCodeForm").requestSubmit(), no = m => () => { throw new Error(m); };
      net.on("signInWithOtp", no("Error sending magic link email")); send(); R.mailServiceDown = await h.until(() => /couldn’t send the email/.test(err("#siEmailErr")));
      net.on("signInWithOtp", LOST); send(); R.noConnection = await h.until(() => /Can’t reach the server/.test(err("#siEmailErr")));
      net.on("signInWithOtp", no("For security purposes, you can only request this after 42 seconds.")); send();
      R.toTheCode = await h.until(() => !$("#siCodeForm").hidden) && /a moment ago/.test(text("#siCodeHint")) && $("#siResend").disabled && /in (4[0-2]|3\d)s$/.test(text("#siResend"));
      typeInto("#siCode", "123456"); net.on("verifyOtp", LOST); check();
      R.notTheCodesFault = await h.until(() => /Can’t reach the server/.test(err("#siCodeErr"))) && net.count("verifyOtp") === 1;
      net.on("verifyOtp", no("Token has expired or is invalid")); check(); R.wrongCode = await h.until(() => /That code didn’t work/.test(err("#siCodeErr"))) && net.count("verifyOtp") === 3;
    }
  };
  /* Email typed before the library is there: the button says so, and the code goes out as soon as it can. */
  L.openQuickSignIn = {
    before(net){ net.library = ["/lib/never.js", "/lib/here.js"]; visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1);
      $("#signInTop").click(); typeInto("#siEmail", ME.email); $("#siEmailForm").requestSubmit(); await h.wait(50);
      const b = $("#siEmailForm button[type=submit]");
      R.saysConnecting = b.disabled && b.textContent === "Connecting..." && !window.supabase;
      R.codeAskedLater = await h.until(() => net.count("signInWithOtp") === 1, 7000) && net.asked.find(q => q.what === "signInWithOtp").detail.email === ME.email;
      net.on("signInWithOtp", {});
      R.codeStep = await h.until(() => !$("#siCodeForm").hidden) && !b.disabled;
    }
  };
  /* "Join" before signing in: it goes on with the student's own board, which has the host's name. A pool that this student
     can't see (its host blocked them, or it's gone) says so. */
  L.openJoinSignIn = {
    before(net){ visitors(net, [row(1, 5), row(2, 9)]); net.on("signInWithOtp", {}); net.on("verifyOtp", () => { localStorage.setItem("ts-push-ask-" + ME.id, String(Date.now())); return {user:ME}; }); net.on("signOut", {}); },
    async run(T, R, h, net){
      await h.until(() => cards() === 2 && T.LIVE.mode === "live" && !booting());
      const join = async n => {
        $('#exploreGrid [data-act="join"][data-id="' + id(n) + '"]').click(); await h.wait(50);
        const asked = $("#dlgSignin").open; typeInto("#siEmail", ME.email); $("#siEmailForm").requestSubmit(); await h.until(() => !$("#siCodeForm").hidden);
        typeInto("#siCode", "123456"); $("#siCodeForm").requestSubmit(); return asked;
      };
      net.off("pools"); student(net, [theirs(1, 5)], []); net.off("pools");
      R.asksToSignIn = await join(1);
      await h.until(() => net.waiting("pools") > 0); await h.wait(100);
      R.waitsForOwnBoard = !$("#dlg").open && !!T.me;
      net.on("pools", [theirs(1, 5)]);
      R.joinBox = await h.until(() => $("#dlg").open) && /Join this pool/.test(text("#dlgTitle")) && /Aman/.test(text("#dlgBody"));
      T.closeDialog(); net.on("visitor_pools", [row(1, 5), row(2, 9)]); await T.liveSignOut();
      await h.until(() => cards() === 2 && !T.me);
      await join(2);
      R.goneIsSaid = await h.until(() => $("#dlg").open) && /isn’t open any more/.test(text("#dlgTitle")) && !!$('#dlgBody a[href="#find"]');
    }
  };

  /* Live connections are few, so only students take one: none for a visitor, a fresh one at sign-in, none after signing out. */
  L.onlyStudentsListen = {
    before(net){ visitors(net, [row(1, 5)]); net.on("signInWithOtp", {}); net.on("signOut", {}); },
    async run(T, R, h, net){
      const signIn = async () => {
        $("#signInTop").click(); typeInto("#siEmail", ME.email); $("#siEmailForm").requestSubmit(); await h.until(() => !$("#siCodeForm").hidden);
        typeInto("#siCode", "123456"); $("#siCodeForm").requestSubmit(); await h.until(() => !!T.me);
      };
      await h.until(() => cards() === 1 && T.LIVE.mode === "live" && !!T.LIVE.sb && !booting()); await h.wait(100);
      R.visitorDoesnt = !net.listening.length && net.count("visitor_pools") === 1;
      student(net, [theirs(1, 5)], []); net.on("verifyOtp", () => { localStorage.setItem("ts-push-ask-" + ME.id, String(Date.now())); return {user:ME}; });
      await signIn(); await h.wait(50);
      const first = net.listening.slice();
      R.studentDoes = first.length === 3 && new Set(first.map(c => c.name)).size === 3;
      await T.liveSignOut(); await h.wait(50);
      R.stopsAtSignOut = !T.me && !net.listening.length;
      await signIn(); await h.wait(50);
      R.startsAfresh = net.listening.length === 3 && !net.listening.some(c => first.some(f => f.name === c.name));
    }
  };

  /* ---------- a student who is signed in on this device ---------- */
  /* Everything is asked at once, nothing pretends to know who it is, and the page keeps her colours. */
  L.openStudent = {
    before(net){ signedIn(net); localStorage.setItem("ts-look", "blush"); localStorage.setItem("ts-look-told", "1"); net.on("db_features", {version:18}); },
    async run(T, R, h, net){
      R.placeholders = ghosts("#homeSide") > 0 && ghosts("#exploreGrid") >= 3;
      await h.until(() => net.count("notifications") > 0);
      const now = net.asked.filter(q => !q.early && q.what !== "getSession");
      R.allAtOnce = now.map(q => q.what).sort().join() === "blocks,notifications,pool_members,pools,profile_private,profiles" && now.every(q => !q.done);
      R.notAVisitor = net.count("visitor_pools") === 0;
      T.go("rides"); await h.wait(100); R.ridesWait = ghosts("#ridesBody") > 0 && !/Sign in/.test(text("#ridesBody"));
      T.go("explore"); await h.wait(100);
      student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)], "woman");
      R.ownRide = await h.until(() => !!$("#homeSide .next-ride")) && /Riya/.test(text("#greet")) && cards() === 1;
      R.neverAskedToSignIn = !net.seen.signInButton && !$("#dlgSignin").open;
      R.neverMadeUp = !net.seen.madeUpPools && !net.seen.demoNote;
      R.lookKept = !net.seen.usualLook;
      R.live = await h.until(() => !booting()) && T.LIVE.mode === "live";
    }
  };
  /* Tapping something that needs the student before the app knows who it is: done a moment later, no sign-in box. */
  L.openTapEarly = {
    before(net){ signedIn(net); },
    async run(T, R, h, net){
      let first = 0, last = 0;
      T.requireSignIn(() => { first++; }); T.requireSignIn(() => { last += T.me ? 1 : 100; });
      R.saysMoment = /One moment/.test(text("#toasts")); R.noSignInBox = !$("#dlgSignin").open;
      await h.wait(200); R.notYet = !first && !last;
      student(net, [theirs(2, 9)], []);
      R.onlyTheLastTap = await h.until(() => last === 1) && first === 0;
    }
  };
  /* The connection breaks while the app is open: the board stays, with a note, until it's back. */
  L.openThenLost = {
    before(net){ signedIn(net); student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)]); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); await h.wait(300);
      net.dead = true; await T.liveRefresh(); R.oneHiccupIsQuiet = !note();
      await T.liveRefresh(); R.saysSo = /^No connection\. You see what your (phone|computer) saved at \d/.test(note()) && !!$("#homeSide .next-ride") && cards() === 1;
      net.dead = false; await T.liveRefresh(); R.back = !note() && /Back online/.test(text("#toasts"));
    }
  };
  /* A refresh asked for while one is running waits for a newer answer: what the student just did is in it. */
  L.refreshWaits = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting()); await h.wait(300);
      net.off("pools"); const before = net.count("pools"); let done = "";
      T.liveRefresh().then(() => { done += "1"; }); T.liveRefresh().then(() => { done += "2"; }); T.liveRefresh().then(() => { done += "3"; });
      await h.wait(50); R.oneAtATime = net.count("pools") === before + 1;
      net.on("pools", [theirs(2, 9)]); net.off("pools"); await h.until(() => net.count("pools") === before + 2);
      R.firstOnly = done === "1";
      net.on("pools", [theirs(2, 9), theirs(3, 12)]);
      R.newestShown = await h.until(() => done === "123") && cards() === 2 && net.count("pools") === before + 2;
    }
  };
  /* Signing out while an answer is on its way: it belongs to someone who has left, and never reaches the page. */
  L.answersTooLate = {
    before(net){ signedIn(net); student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)]); net.on("signOut", {});
      net.on("notifications", [{id:1, kind:"joined", body:"Dev joined your pool.", pool_id:id(1), read:false, created_at:iso(-1)}]); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); await h.wait(300);
      net.off("pool_members"); T.liveRefresh(); await h.until(() => net.waiting("pool_members") > 0);
      T.liveSignOut(); await h.until(() => !T.me); net.on("pool_members", [{pools:withMe(1, 5)}]);
      const hers = () => T.state.notifs.length > 0 || /Aman|Riya|Dev/.test(["header", "main", "#dlg", "#dlgSignin", "#toasts"].map(text).join(" "));   // hidden screens too
      await h.until(() => net.waiting("visitor_pools") > 0); await h.wait(200);
      R.nothingOfHers = !T.pools.length && !hers() && ghosts("#exploreGrid") >= 3;
      visitors(net, [row(2, 9)]);
      R.visitorsBoard = await h.until(() => cards() === 1) && T.pools.length === 1 && T.pools[0].id === id(2) && !hers();
      R.signInButton = !!$("#signInTop") && !$("#homeSide .next-ride");
    }
  };
  /* A chat longer than the app loads says so, and the newest messages are the ones it has. */
  L.longChat = {
    before(net){ signedIn(net); const chat = Array.from({length:500}, (_, i) => ({id:900 - i, user_id:i % 2 ? AMAN : ME.id, body:"message " + (900 - i), created_at:iso(-1 - i / 100)}));
      student(net, [withMe(1, 5), withMe(3, 8)], [withMe(1, 5, {messages:chat}), withMe(3, 8, {messages:chat.slice(0, 499).map(m => Object.assign({}, m, {id:m.id + 1000}))})]); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); T.state.boardPool = id(1); T.go("board"); await h.wait(300);
      const log = text("#chatLog");
      R.saysSo = /Older messages aren’t shown/.test(log) && log.indexOf("Older messages") < log.indexOf("message 401");
      R.newestThere = /message 900/.test(log) && /message 401/.test(log) && document.querySelectorAll("#chatLog .msg").length === 500;
      T.state.boardPool = id(3); T.renderView(); await h.wait(300);
      R.shorterDoesnt = !/Older messages/.test(text("#chatLog")) && document.querySelectorAll("#chatLog .msg").length === 499;
    }
  };
  /* A link to a pool, opened by a visitor and by a student. It waits for the board and opens once. */
  const link = n => history.replaceState(null, "", location.pathname + location.search + "#pool=" + id(n));
  L.openLink = {
    before(net){ link(2); net.on("db_features", {version:18}); },
    async run(T, R, h, net){
      await h.wait(200); R.waits = !$("#dlg").open && ghosts("#exploreGrid") >= 3;
      visitors(net, [row(1, 5), row(2, 9)]);
      R.opens = await h.until(() => $("#dlg").open) && /A pool shared with you/.test(text("#dlgTitle")) && !!$('#dlg [data-id="' + id(2) + '"]');
      T.closeDialog(); await T.liveRefresh(); await h.wait(100); R.once = !$("#dlg").open && location.hash === "#explore";
    }
  };
  L.openLinkStudent = {
    before(net){ link(1); signedIn(net); },
    async run(T, R, h, net){
      await h.wait(200); R.waits = !$("#dlg").open;
      student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)]);
      R.opensItsChat = await h.until(() => T.state.view === "board") && T.state.boardPool === id(1) && !!$("#chatInput") && !$("#dlg").open;
    }
  };

  /* ---------- using it on a real connection (v56) ---------- */
  const all = s => Array.from(document.querySelectorAll(s));
  /* A pretend chat of pool 1 that keeps what it's sent: chat = its messages, got = the answer to a message, more = what else pool 1 has. */
  const talk = (net, chat, more) => {
    const t = {chat:chat || [{id:1, user_id:AMAN, body:"Hi, I’m at gate 2", created_at:iso(-3)}], more:more || {}, got:null, from:null};
    const put = (who, body) => { t.chat.push({id:Math.max(0, ...t.chat.map(m => m.id)) + 1, user_id:who, body:body, created_at:new Date().toISOString()}); return null; };
    t.got = q => put(ME.id, q.detail[0][1][0].body); t.from = (who, body) => put(who, body);
    student(net, [withMe(1, 5), withMe(2, 8)], []);
    net.on("pool_members", () => [{pools:withMe(1, 5, Object.assign({messages:t.chat.slice().reverse()}, t.more))}, {pools:withMe(2, 8)}]);
    return t;
  };
  const openChat = async (T, h, n) => { await h.until(() => !!$("#homeSide .next-ride")); T.state.boardPool = id(n); T.go("board"); await h.wait(100); };
  const LOST = () => { throw new Error("TypeError: Failed to fetch"); }, fault = (code, words) => () => { throw Object.assign(new Error(words), {more:{code:code}}); };

  /* Messages show at once, go out one by one and in order, say when they didn't arrive, and never go out twice. */
  let t1;
  L.chatSending = {
    // "one" is also what I wrote last time: the new one must not be taken for it
    before(net){ signedIn(net); t1 = talk(net, [{id:1, user_id:AMAN, body:"Hi, I’m at gate 2", created_at:iso(-3)}, {id:2, user_id:ME.id, body:"one", created_at:iso(-2)}]); },
    async run(T, R, h, net){
      await openChat(T, h, 1);
      const say = w => { typeInto("#chatInput", w); $("#composer").requestSubmit(); }, bubbles = () => all("#chatLog .msg.me .bubble").map(b => b.textContent).join(), n = c => all("#chatLog .msg." + c).length;
      $("#chatInput").focus(); say("one"); say("two"); say("three");
      R.thereAtOnce = bubbles() === "one,one,two,three" && n("sending") === 3 && /Sending…/.test(text("#chatLog"));
      R.keyboardStays = document.activeElement === $("#chatInput") && $("#chatInput").value === "";
      await h.wait(50); R.oneByOne = net.count("messages.insert") === 1;
      net.on("messages.insert", t1.got);
      R.allArrive = await h.until(() => !T.CHAT.out.length && !n("out"));
      R.inOrder = t1.chat.slice(2).map(m => m.body).join() === "one,two,three" && bubbles() === "one,one,two,three";
      // no connection: the one that failed holds back the ones after it, and both say so
      net.on("messages.insert", LOST); const asked = net.count("messages.insert"); say("four"); say("five");
      R.saysItWaits = await h.until(() => n("later") === 2) && /Goes out once you’re online/.test(text("#chatLog")); R.saysItOnce = !/online|connection/i.test(text("#toasts") + text("#news"));
      R.nextOneWaits = net.count("messages.insert") === asked + 1;
      net.on("messages.insert", t1.got); $("#chatLog [data-resend]").click(); $("#chatLog [data-resend]") && $("#chatLog [data-resend]").click();
      R.triedAgain = await h.until(() => !T.CHAT.out.length) && t1.chat.slice(5).map(m => m.body).join() === "four,five" && bubbles() === "one,one,two,three,four,five";
      // it arrived, only the answer got lost: trying again finds it in the chat
      net.on("messages.insert", q => { t1.got(q); LOST(); }); say("six"); await h.until(() => n("later") === 1);
      net.on("messages.insert", t1.got); $("#chatLog [data-resend]").click(); await h.until(() => !T.CHAT.out.length); await h.wait(60);
      R.neverTwice = t1.chat.filter(m => m.body === "six").length === 1 && bubbles() === "one,one,two,three,four,five,six";
      // the same words twice on purpose are two messages; a double tap on a quick reply is one
      say("ok"); say("ok"); const quick = all(".quick [data-quick]")[0]; quick.click(); quick.click();
      await h.until(() => !T.CHAT.out.length); await h.wait(60);
      R.twiceOnPurpose = t1.chat.filter(m => m.body === "ok").length === 2 && t1.chat.filter(m => m.body === quick.dataset.quick).length === 1;
    }
  };
  /* The board is loaded again every 45 seconds. Nothing of what a student reads or types may move, blink or go for that. */
  let t2;
  L.refreshLeavesAlone = {
    before(net){ signedIn(net); t2 = talk(net, Array.from({length:60}, (_, i) => ({id:i + 1, user_id:AMAN, body:"message " + (i + 1), created_at:iso(-5 + i / 60)}))); },
    async run(T, R, h, net){
      await openChat(T, h, 1);
      const log = $("#chatLog"), box = $("#chatInput"), first = log.querySelector(".msg"), end = () => log.scrollHeight - log.scrollTop - log.clientHeight < 4;
      R.startsAtTheEnd = end();
      box.focus(); typeInto("#chatInput", "half a sent"); log.scrollTop = 200;
      t2.from(AMAN, "Are you there?"); await T.liveRefresh(); await h.wait(50);
      R.typingStays = $("#chatInput") === box && box.value === "half a sent" && document.activeElement === box;
      R.placeStays = log.scrollTop === 200 && first.isConnected && $("#chatLog") === log;
      R.saysNewMessages = !$("#chatNew").hidden; $("#chatNew").click(); R.goesToThem = end() && $("#chatNew").hidden && /Are you there/.test(log.lastElementChild.textContent);
      t2.from(AMAN, "Hello?"); await T.liveRefresh(); await h.wait(50); R.newOnesComeIntoView = end() && $("#chatNew").hidden && /Hello/.test(log.lastElementChild.textContent);
      // each pool keeps its own half-written message
      const pick = n => { $("#poolSel").value = id(n); $("#poolSel").dispatchEvent(new Event("change", {bubbles:true})); };
      pick(2); R.othersIsEmpty = $("#chatInput").value === ""; typeInto("#chatInput", "for the others");
      pick(1); const mine = $("#chatInput").value; pick(2); R.eachPoolItsOwn = mine === "half a sent" && $("#chatInput").value === "for the others"; pick(1);
      // the fare plan: typed numbers stay, also when somebody proposes another plan meanwhile
      $('[data-btab="split"]').click(); const total = $("#spTotal"), amount = document.querySelector('[data-amt="me"]');
      typeInto("#spTotal", "500"); typeInto('[data-amt="me"]', "240"); amount.focus();
      await T.liveRefresh(); await h.wait(50);
      const kept = () => $("#spTotal") === total && total.value === "500" && amount.isConnected && amount.value === "240" && document.activeElement === amount;
      R.numbersStay = kept();
      t2.more = {fare_plans:{total:600, amounts:{[AMAN]:300, [ME.id]:300}, proposed_by:AMAN, accepted:[AMAN], version:1}}; await T.liveRefresh(); await h.wait(50);
      R.saysTheirPlanCame = kept() && /Aman K\. proposed a new plan while you were editing/.test(text("#spNote")) && !$("#spAgree");
      $("#spDiscard").click(); R.showsTheirs = $("#spTotal").value === "600" && !!$("#spAgree");
      // Profile: an open form, and one for the emergency contact
      T.go("profile"); await h.wait(100); typeInto("#sosName", "Mo"); $("#pfEdit").click(); const form = $("#pfForm"), name = $("#pfName"); typeInto("#pfName", "Riya Sha"); name.focus();
      await T.liveRefresh(); await h.wait(50);
      R.formsStay = $("#pfForm") === form && name.value === "Riya Sha" && document.activeElement === name && $("#sosName").value === "Mo";
    }
  };
  /* A button says what it's doing, what went wrong stands in the box it belongs to, and then it can be tapped again. */
  L.busyButtons = {
    before(net){ signedIn(net); student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)]); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); T.joinPool(T.findPool(id(2)));
      const btn = $("#confirmJoin"), was = btn.textContent, error = () => { const e = $("#dlgBody .error"); return e.hidden ? "" : e.textContent; };
      btn.click(); await h.wait(30); R.saysJoining = btn.textContent === "Joining…" && btn.disabled && !error();
      net.on("pool_members.insert", () => { throw new Error("This pool is full."); }); await h.until(() => !btn.disabled);
      R.errorInTheBox = $("#dlg").open && error() === "This pool is full." && btn.textContent === was;
      net.off("pool_members.insert"); btn.click(); await h.wait(30);
      const mine = [withMe(1, 5), withMe(2, 9)]; student(net, mine, mine); net.on("pool_members.insert", null);
      R.thenTheChat = await h.until(() => T.state.view === "board") && T.state.boardPool === id(2) && !$("#dlg").open && !!$("#chatInput") && /You joined the pool/.test(text("#toasts"));
      // leaving: gone from the screen at once, before the board has loaded again
      T.go("rides"); await h.wait(50); T.leavePool(T.findPool(id(2))); const leave = $("#confirmLeave"); leave.click(); await h.wait(30); R.saysLeaving = leave.textContent === "Leaving…" && leave.disabled;
      net.on("pool_members.delete", LOST); await h.until(() => !leave.disabled); R.leaveErrorInTheBox = $("#dlg").open && /Can’t reach the server/.test(error()) && T.isMember(T.findPool(id(2)));
      ["pools", "pool_members"].forEach(net.off); net.on("pool_members.delete", null); leave.click();
      R.goneAtOnce = await h.until(() => !$("#dlg").open) && !T.isMember(T.findPool(id(2))) && all("#ridesList .ride").length === 1;
    }
  };
  /* Boxes that need the server open at the tap and fill in when it has answered. What didn't load is never "nothing there", what
     someone chose stays in the form, and every button says what it's doing. */
  L.boxesAtOnce = {
    before(net){ signedIn(net); student(net, [], [withMe(1, 5), withMe(2, -3)]); net.on("blocks", [{blocked_id:"cccccccc-0000-4000-8000-000000000003", who:{name:"Dev P."}}]); },
    async run(T, R, h, net){
      await h.until(() => T.me && T.myPools().length === 2 && !booting());
      const p = T.findPool(id(1)), body = () => text("#dlgBody"), waits = s => $("#dlg").open && ghosts(s) > 0, says = (s, w) => !!$(s) && $(s).disabled && $(s).textContent === w;
      const theirNumber = [{user_id:AMAN, name:"Aman K.", phone:"+91 90000 00001", shares:true}], here = () => /90000 00001/.test(body());
      const mine = q => single(q) ? {share_phone:true} : [withMe(1, 5), withMe(2, -3)].map(x => ({pools:x}));
      net.on("pool_members", mine); T.openContacts(p); R.contactsAtOnce = waits("#dlgBody");
      net.on("pool_contacts", LOST); R.saysWhatFailed = await h.until(() => /Can’t reach the server/.test(body())) && !$("#shareToggle");
      net.off("pool_contacts"); $("#ctAgain").click(); R.triesAgain = waits("#dlgBody");
      net.on("pool_contacts", theirNumber); R.numbersFollow = await h.until(here) && $("#shareToggle").checked && !ghosts("#dlgBody");
      net.off("pool_contacts"); T.closeDialog(); T.openContacts(p); T.closeDialog(); net.on("pool_contacts", theirNumber); await h.wait(100); R.staysClosed = !$("#dlg").open;
      // numbers that were here once are kept: no answer, and the box shows those, says so and can be asked again (v59)
      const kept = () => /No connection\. These are the numbers your (phone|computer) saved at/.test(body()) && here() && !$("#shareToggle") && !!$("#ctAgain");
      net.on("pool_contacts", LOST); T.openContacts(p); R.showsTheSaved = await h.until(kept);
      net.on("pool_contacts", theirNumber); $("#ctAgain").click(); R.thenThere = await h.until(() => here() && !!$("#shareToggle") && !/No connection/.test(body()));
      net.on("pool_members", q => single(q) ? LOST() : mine(q)); T.openContacts(p); R.ownSwitchUnknown = await h.until(kept); T.closeDialog(); net.on("pool_members", mine);

      T.state.find.from = {name:"Bidholi campus", lat:30.42, lng:77.97}; T.state.find.to = {name:"ISBT Dehradun", lat:30.29, lng:78};
      T.openNotify(); R.formAtOnce = !!$("#nSet") && $("#nTo").value === "ISBT Dehradun" && waits("#nList");
      net.on("pool_alerts", LOST); R.notNone = await h.until(() => /didn’t load/.test(text("#nList"))) && !/no alerts/.test(text("#nList"));
      net.on("pool_alerts", [{id:7, from_name:"Bidholi campus", to_name:"ISBT Dehradun", on_date:null, slot:"any", expires_at:iso(99)}]); $("#nAgain").click(); R.listFollows = await h.until(() => /\(1 of 10\)/.test(text("#nList")));
      $("#nDate").value = "2026-01-01"; $("#nSet").click(); R.notInThePast = /Pick today or a later day/.test(text("#toasts")) && !net.count("pool_alerts.insert");
      $("#nDate").value = ""; $("#nSlot").value = "evening"; $("#nSet").click(); R.saysSaving = says("#nSet", "Saving…");
      net.on("pool_alerts.insert", null); R.formStays = await h.until(() => /Alert set for/.test(text("#toasts"))) && $("#nSlot").value === "evening" && !$("#nSet").disabled && $("#dlg").open;
      $("[data-alert-del]").click(); R.saysRemoving = says("[data-alert-del]", "Removing…"); net.on("pool_alerts", []); net.on("pool_alerts.delete", null); R.removed = await h.until(() => /no alerts yet/.test(text("#nList"))); T.closeDialog();

      T.go("profile"); await h.until(() => $("[data-unblock]")); $("[data-unblock]").click(); R.saysUnblocking = says("[data-unblock]", "Unblocking…");
      net.on("blocks", []); net.on("blocks.delete", null); R.unblocked = await h.until(() => !$("[data-unblock]"));
      T.openSafety(p); net.on("riders_who_left", LOST); R.whoLeftUnknown = await h.until(() => /Their name didn’t load/.test(body()));
      R.plainWords = /busy/.test(T.liveErr({code:"57014", message:"canceling statement due to statement timeout"})) && /Can’t reach/.test(T.liveErr({message:"<!DOCTYPE html><html>"})) && /^Something went wrong on our side\. Try again/.test(T.liveErr({message:"{}", __isAuthError:true})) && T.liveErr({code:"P0001", message:"You can have up to 10 alerts at a time."}) === "You can have up to 10 alerts at a time.";
    }
  };
  /* The answer to "Publish pool" gets lost on its way back: the form stays, and a second tap finds the pool instead of posting it
     again. Two of the same on purpose (two cabs for a big group) are two. */
  L.postedOnce = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting());
      const fill = async () => { T.go("start"); await h.until(() => T.state.view === "start" && !!$("#sDate").value); T.startForm.from = {name:"Bidholi campus", addr:"UPES Bidholi", lat:30.42, lng:77.97}; T.startForm.to = {name:"ISBT Dehradun", addr:"ISBT", lat:30.29, lng:78}; T.renderView(); };
      await fill(); typeInto("#sNote", "At the main gate");
      let posted = null; const post = () => $("#startForm").requestSubmit(), error = () => $("#startErr").hidden ? "" : $("#startErr").textContent, board = more => { ["pools", "pool_members"].forEach(net.off); net.on("pools", [theirs(2, 9)].concat(more)); net.on("pool_members", more.map(p => ({pools:p}))); };
      net.on("pools.insert", q => { posted = withMe(3, 0, Object.assign({}, q.detail.find(o => o[0] === "insert")[1][0], {host_id:ME.id, host:{name:"Riya S."}, members_count:1, riders:[{user_id:ME.id, joined_at:iso(0), who:{name:"Riya S."}}]})); LOST(); });
      ["pools", "pool_members"].forEach(w => net.on(w, LOST)); post();
      R.formStays = await h.until(() => /Can’t reach the server/.test(error())) && $("#sNote").value === "At the main gate" && T.state.view === "start";
      $("#startErr").hidden = true; post(); R.looksFirst = await h.until(() => /Can’t reach the server/.test(error())) && net.count("pools.insert") === 1;
      board([posted]); post();
      R.findsIt = await h.until(() => T.state.view === "board") && T.state.boardPool === id(3) && net.count("pools.insert") === 1 && $("#sNote").value === "";
      await h.until(() => $("#dlg").open); T.closeDialog(); await fill(); net.on("pools.insert", {id:id(4)}); post();
      R.twiceOnPurpose = await h.until(() => net.count("pools.insert") === 2);
    }
  };
  /* The connection goes right after the seat was taken: you're in, so the chat opens and says so. */
  L.joinThenLost = {
    before(net){ signedIn(net); student(net, [theirs(2, 9), withMe(1, 5)], [withMe(1, 5)]); net.on("pool_members.insert", null); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); T.joinPool(T.findPool(id(2)));
      ["pools", "pool_members"].forEach(w => net.on(w, LOST)); $("#confirmJoin").click();
      R.chatOpens = await h.until(() => T.state.view === "board") && T.state.boardPool === id(2) && T.isMember(T.findPool(id(2))) && !!$("#chatInput");
    }
  };
  /* Rides that are no longer on the board come from the ride history: in the History tab, once each, and in the numbers. */
  const OLD = (n, days, more) => Object.assign({pool:id(n), departs:iso(-24 * days), from_name:"Bidholi campus", from_lat:30.42, from_lng:77.97, to_name:"ISBT Dehradun", to_lat:30.29, to_lng:78, cab:"sedan", riders:3, fare:600, host:true}, more);
  L.olderRides = {
    before(net){ signedIn(net); student(net, [withMe(1, 5)], [withMe(1, 5), withMe(3, -30)]); net.off("my_rides"); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); T.go("rides"); await h.wait(100);
      const sums = () => all("#ridesSum .stat b").map(b => b.textContent);
      R.noNumbersYet = sums().length === 4 && sums().every(x => x === "–"); R.noCountYet = text('[data-rtab="history"]').trim() === "History";
      $('[data-rtab="history"]').click(); R.saysLoading = /Loading your earlier rides/.test(text("#ridesOlder")) && all("#ridesList .ride").length === 1;
      net.on("my_rides", [OLD(3, 1.25, {riders:2, host:false}), OLD(8, 40), OLD(9, 90, {riders:1})]);
      R.olderOnesCome = await h.until(() => all("#ridesOlder .history-item").length === 2);
      R.counted = /History 3/.test(text("#ridesTabs")) && !/Loading/.test(text("#ridesOlder"));
      await h.wait(1100); const s = sums(); R.numbers = s[0] === "2" && s[2] === "3" && s[3] === "2" && /kg/.test(s[1]);
    }
  };
  /* When the history doesn't load, the page says so and shows no numbers: they would be too small. */
  L.olderRidesLost = {
    before(net){ signedIn(net); student(net, [withMe(1, 5)], [withMe(1, 5), withMe(3, -30)]); net.on("my_rides", LOST); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); T.state.ridesTab = "history"; T.go("rides"); await h.wait(200);
      R.saysSo = /Your earlier rides didn’t load/.test(text("#ridesOlder")) && all("#ridesList .ride").length === 1;
      R.noWrongNumbers = !$("#ridesSum .stat") && text('[data-rtab="history"]').trim() === "History";
      net.on("my_rides", [OLD(8, 40)]); T.go("explore"); await h.wait(50); T.go("rides");
      R.nextTimeTheyCome = await h.until(() => all("#ridesOlder .history-item").length === 1 && all("#ridesSum .stat").length === 4);
    }
  };
  /* On a phone the page leaves room for your next ride from the first moment, but only on a device that knows there is one. */
  L.openLeavesRoom = {
    before(net){ signedIn(net); localStorage.setItem("ts-ride", rideAt(3)); },
    async run(T, R, h, net){
      const side = $("#homeSide"); await h.wait(100); R.roomForTheRide = side.offsetHeight > 100 && ghosts("#homeSide") > 0;
      student(net, [withMe(1, 5)], [withMe(1, 5)]); R.rideThere = await h.until(() => !!$("#homeSide .next-ride")) && side.offsetHeight > 100;
      R.remembered = localStorage.getItem("ts-ride") === rideAt(0, T.findPool(id(1)).time);   // until it's over, and when it leaves
      student(net, [theirs(2, 9)], []); await T.liveRefresh(); await h.wait(50);
      R.forgetsIt = localStorage.getItem("ts-ride") === null && side.offsetHeight === 0 && !!$("#homeEnd .start-promo");
      student(net, [withMe(1, 5)], [withMe(1, 5)]); await T.liveRefresh(); net.on("signOut", {}); const kept = !!localStorage.getItem("ts-ride"); visitors(net, [row(2, 9)]); await T.liveSignOut(); await h.wait(50);
      R.signOutForgets = kept && localStorage.getItem("ts-ride") === null;
    }
  };
  L.openNoRoom = {
    before(net){ signedIn(net); localStorage.setItem("ts-ride", rideAt(-3)); },   // that ride is over
    async run(T, R, h, net){ await h.wait(100); R.poolsFirst = $("#homeSide").offsetHeight === 0 && ghosts("#exploreGrid") >= 3 && $("#exploreGrid").getBoundingClientRect().top < innerHeight - 200; }
  };
  /* The policy says the app tells you when it changes: one line on top, until it's tapped, for a student who hasn't seen the newest
     texts on this device. Not for visitors. */
  L.textsChanged = {
    before(net){ signedIn(net); localStorage.setItem("ts-docs", "an older one"); student(net, [withMe(1, 5)], [withMe(1, 5)]); },
    async run(T, R, h, net){
      const note = $("#docNote"); await h.until(() => !!$("#homeSide .next-ride"));
      R.saysSo = !note.hidden && /^Our privacy policy and terms have changed\. Each says at the top what’s new\./.test(note.textContent); T.redraw(); R.untilTapped = !note.hidden;
      note.querySelector('a[href="#privacy"]').click(); await h.wait(150);
      const news = v => (text('[data-view="' + v + '"] .updated').match(/What’s new: (.+)/) || ["", ""])[1];
      R.leadsThere = T.state.view === "privacy" && news("privacy").length > 40; T.redraw(); R.onlyOnce = note.hidden;
      T.go("terms"); await h.wait(150); R.termsSayItToo = news("terms").length > 40;
      const seen = localStorage.getItem("ts-docs").split(" / "), says = parts => { localStorage.setItem("ts-docs", parts.join(" / ")); T.redraw(); return note.hidden ? "" : note.querySelector("p").textContent; };
      R.onlyTheOne = says([seen[0], seen[1], "older words", seen[3]]) === "Our privacy policy has changed. It says at the top what’s new." && says(["20 December 2026"].concat(seen.slice(1))) === "Our privacy policy has changed. It says at the top what’s new." && says([seen[0], seen[1], seen[2], "older words"]) === "Our terms have changed. They say at the top what’s new." && says(seen) === "";
      localStorage.setItem("ts-docs", "an older one"); T.redraw(); R.backForTheNextOne = !note.hidden;
      net.on("signOut", {}); visitors(net, [row(2, 9)]); await T.liveSignOut(); await h.wait(50); R.notForVisitors = note.hidden;
      // a new student agrees to the newest texts while signing up: nothing to tell them
      localStorage.removeItem("ts-docs"); net.on("signInWithOtp", {}); net.on("profiles", q => single(q) ? null : []); net.on("profile_private.update", {}); net.on("create_profile", {});
      net.on("verifyOtp", () => { localStorage.setItem("ts-push-ask-" + ME.id, String(Date.now())); return {user:ME}; });
      $("#signInTop").click(); typeInto("#siEmail", ME.email); $("#siEmailForm").requestSubmit(); await h.until(() => !$("#siCodeForm").hidden);
      typeInto("#siCode", "123456"); $("#siCodeForm").requestSubmit(); await h.until(() => !$("#siProfileForm").hidden);
      typeInto("#siName", "Riya S."); typeInto("#siPhone", "90000 00000"); $("#siAgree").checked = true; $("#siProfileForm").requestSubmit();
      R.notForNewStudents = await h.until(() => !!T.me && net.count("create_profile") === 1) && note.hidden; T.redraw(); await h.wait(50); R.norLater = note.hidden;
    }
  };

  /* ---------- found by picking v56 apart (v57) ---------- */
  /* A ride that has just left is still "your ride": cabs come late, and whoever waits at the pickup point needs the chat and the
     numbers. After two hours it's over and can be thanked for. A ride that nobody joined isn't under way. */
  L.rideUnderWay = {
    before(net){ signedIn(net); const mine = [withMe(1, -0.2), withMe(2, 20)]; student(net, mine, mine); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); const ticket = () => text("#homeSide .next-ride"), chat = n => !!$('#homeSide [data-board="' + id(n) + '"]');
      R.stillYourRide = /Planned for 12 min ago/.test(ticket()) && text("#homeSide .nr-tag") === "Now" && chat(1); R.noClaimAboutTheCab = !/left 12|on the way/i.test(text("main"));
      R.roomIsKept = localStorage.getItem("ts-ride") === rideAt(0, T.findPool(id(1)).time);
      net.on("pool_contacts", []); $('#homeSide [data-act="contacts"]').click(); R.numbersOneTapAway = $("#dlg").open; T.closeDialog();
      T.go("rides"); await h.wait(60); const first = $("#ridesList .ride");
      R.firstInMyRides = all("#ridesList .ride").length === 2 && !!first.querySelector('[data-act="board"][data-id="' + id(1) + '"]') && first.querySelector(".status").textContent === "Now";
      R.tooLateToLeave = !first.querySelector('[data-act="leave"]') && !first.querySelector(".thx");
      T.state.boardPool = null; T.go("board"); await h.wait(60); R.chatOpensOnIt = T.state.boardPool === id(1) && !$("#sbThanks .thx") && !!$("#chatInput");
      let mine = [withMe(1, -2.1), withMe(2, 20)]; student(net, mine, mine); await T.liveRefresh(); await h.wait(60);
      const bar = $("#sbThanks .thx"); R.thanksInOneLine = !!bar && bar.offsetHeight < 60 && !!bar.querySelector('[data-thank="' + AMAN + '"]');
      T.go("explore"); await h.wait(60); R.thenTheNextOne = chat(2) && /Your next ride/.test(ticket());
      mine = [withMe(1, -0.2, {members_count:1, riders:[{user_id:ME.id, joined_at:iso(-8), who:{name:"Riya S."}}], host_id:ME.id}), withMe(2, 20)]; student(net, mine, mine); await T.liveRefresh(); await h.wait(60);
      R.notWhenAlone = chat(2);
    }
  };
  /* A heart (v66) goes out a few seconds after the tap, once, or at once when the phone is put away. One that can't go is empty
     again, and a line says why; when only the answer got lost it's asked once more. Without signal the tap says so. Whoever was
     blocked meanwhile gets none, and after signing out nothing goes, nor does a late answer count for the next student. */
  const phoneAway = () => [true, false].forEach(away => { Object.defineProperty(document, "hidden", {value:away, configurable:true}); document.dispatchEvent(new Event("visibilitychange")); });
  L.heartGoes = {
    before(net){ signedIn(net); localStorage.setItem("sb-test-auth-token", JSON.stringify({access_token:"made-up", user:ME})); student(net, [], [withMe(1, -3, {members_count:3, riders:[{user_id:AMAN, joined_at:iso(-9), who:{name:"Aman K."}}].concat(TWO)})]); net.on("db_features", V22); },
    async run(T, R, h, net){
      await h.until(() => !!T.me && !booting()); T.HEARTS.wait = 1e7; T.state.ridesTab = "history"; T.go("rides"); await h.until(() => all("#ridesList .heart").length === 2);
      const heart = who => $('#ridesList [data-thank="' + who + '"]'), full = who => heart(who).getAttribute("aria-pressed") === "true", went = () => net.count("thank_rider"), toasts = () => text("#toasts"), clean = () => { T.state.thanks.mine = {}; $("#toasts").textContent = ""; T.redraw(); };
      const hand = []; window.fetch = (u, o) => { hand.push([String(u), o]); return Promise.reject(new TypeError("Failed to fetch")); };   // what the app sends without the library
      heart(DEV).click(); R.waitsFirst = full(DEV) && !full(AMAN) && !went() && !hand.length;
      phoneAway(); const what = JSON.stringify({p_pool:id(1), p_to:DEV, p_kinds:[]}); R.goesWhenPutAway = went() === 1 && JSON.stringify(asks(net, "thank_rider")[0].detail) === what;
      const [to, o] = hand[0] || ["", {headers:{}}]; R.outlivesThePage = hand.length === 1 && /^https:\/\/\w+\.supabase\.co\/rest\/v1\/rpc\/thank_rider$/.test(to) && o.method === "POST" && o.keepalive === true && o.headers.Authorization === "Bearer made-up" && !!o.headers.apikey && o.body === what;
      phoneAway(); net.on("thank_rider", null); await h.wait(60); R.onlyOnce = went() === 1 && full(DEV) && !toasts();
      net.on("thank_rider", () => { throw new Error("Thanks can only be sent in the first 7 days after a ride."); }); T.HEARTS.wait = 20; heart(AMAN).click(); R.goesByItself = await h.until(() => went() === 2);
      await h.until(() => !!toasts()); R.refused = !full(AMAN) && full(DEV) && toasts() === "Aman didn’t get your thanks. Thanks can only be sent in the first 7 days after a ride.";
      let lost = true; net.on("thank_rider", () => { if (lost){ lost = false; LOST(); } return null; }); clean(); heart(AMAN).click(); R.asksOnceMore = await h.until(() => went() === 4); await h.wait(60); R.andThatArrives = full(AMAN) && !toasts() && went() === 4; R.byHandOnlyAtTheEnd = hand.length === 1;
      net.on("thank_rider", LOST); clean(); heart(DEV).click(); await h.until(() => !!toasts()); R.noConnection = !full(DEV) && /^Dev didn’t get your thanks\. Can’t reach the server/.test(toasts()) && went() === 6;
      T.HEARTS.wait = 1e7; net.on("thank_rider", null); clean(); heart(DEV).click(); T.state.blocked.push(DEV); phoneAway(); T.state.blocked.pop(); R.notToTheBlocked = went() === 6 && hand.length === 1; clean();
      noSignal(net, true); const rests = () => heart(DEV).getAttribute("aria-disabled") === "true"; await h.until(rests, 4000); clean(); heart(DEV).click(); R.saysNoSignal = rests() && +getComputedStyle(heart(DEV)).opacity < .6 && !full(DEV) && toasts() === "No connection. You can say thanks once you’re back online.";
      noSignal(net, false); R.andBack = await h.until(() => !rests(), 9000); clean();
      net.off("thank_rider"); heart(AMAN).click(); window.dispatchEvent(new Event("pagehide")); R.leavingIsEnough = went() === 7 && hand.length === 2; heart(DEV).click(); net.off("my_thanks"); T.liveThanksLoad([], true); net.on("signOut", {}); visitors(net, [row(2, 9)]); await T.liveSignOut(); phoneAway();
      net.on("my_thanks", {count:7, kinds:{}, sent:[{pool:id(1), to:DEV}]}); net.on("thank_rider", () => { throw new Error("No."); }); await h.wait(60);
      R.nothingAfterSigningOut = went() === 7 && hand.length === 2; R.norForTheNext = T.state.thanks.count === 0 && !Object.keys(T.state.thanks.sent).length && !/your thanks/.test(toasts());
    }
  };
  /* Every notice leads to its own pool: never to another one's chat, or nowhere. Opening the bell is seeing what's new, so the number
     goes, here and on the server; new messages bring it back. */
  const PLAN = {fare_plans:{total:600, amounts:{[AMAN]:300, [ME.id]:300}, proposed_by:AMAN, accepted:[AMAN], version:1}};
  const says = (n, body) => ({id:n, user_id:AMAN, body:body, created_at:iso(-1 + n / 100)});
  L.notices = {
    before(net){ signedIn(net); const mine = [withMe(1, 5, {messages:[says(1, "Hi")]}), withMe(3, -1, PLAN)]; student(net, [theirs(2, 9)].concat(mine), mine);
      const n = (i, kind, body, pool) => ({id:i, kind:kind, body:body, pool_id:pool, read:false, created_at:iso(-i / 10)});
      net.on("notifications", [n(1, "alert", "New pool for your alert: Bidholi campus to ISBT Dehradun.", id(2)), n(2, "plan", "Aman K. proposed a fare plan. Open the pool to agree.", id(3)),
        n(3, "cancelled", "The host cancelled the pool Bidholi campus to ISBT Dehradun.", null), n(4, "joined", "Dev joined your pool.", id(9))]); net.on("notifications.update", null); },
    async run(T, R, h, net){
      await h.until(() => T.me && T.myPools().length === 2 && !booting()); await h.wait(100);
      const number = () => text("#bellBtn .count-badge"), open = async () => { T.closeDialog(); T.go("explore"); await h.wait(60); if ($("#bellMenu").hidden) $("#bellBtn").click(); await h.wait(30); };
      const tap = async w => { await open(); all("#bellMenu .bell-item").find(b => b.textContent.includes(w)).click(); await h.wait(150); };
      R.counted = number() === "5"; await open(); R.openingIsSeeing = !number() && all("#bellMenu .unread").length === 5;
      const told = net.asked.filter(q => q.what === "notifications.update"); R.serverKnows = told.length === 1 && told[0].detail.find(o => o[0] === "in")[1][1].join() === "1,2,3,4";
      await T.liveRefresh(); R.staysSeen = !number() && all("#bellMenu .unread").length === 5; $("#bellBtn").click(); $("#bellBtn").click(); R.onlyOnceNew = !$("#bellMenu .unread");
      await tap("New pool for your alert"); R.alertShowsThatPool = $("#dlg").open && !!$('#dlg [data-act="join"][data-id="' + id(2) + '"]');
      await tap("proposed a fare plan"); R.planOpensThePlan = T.state.view === "board" && T.state.boardPool === id(3) && !!$("#spAgree");
      await tap("The host cancelled"); R.cancelledLeadsToMyRides = T.state.view === "rides";   // where the pool stands with what to do next (v57)
      await tap("Dev joined"); R.goneSaysSo = $("#dlg").open && /isn’t open any more/.test(text("#dlgTitle")) && T.state.view === "explore";
      await tap("new message in"); R.messageOpensItsChat = T.state.view === "board" && T.state.boardPool === id(1) && !!$("#chatInput");
      T.closeDialog(); T.go("explore"); await h.wait(60); const mine = [withMe(1, 5, {messages:[says(2, "Are you there?"), says(1, "Hi")]}), withMe(3, -1, PLAN)]; student(net, mine, mine); await T.liveRefresh(); await h.wait(50);
      R.newOnesCount = number() === "1";
    }
  };
  /* A phone notification is a link to the pool. A fare plan often comes after the ride: it opens there, not "already left". */
  L.openLinkAfterRide = {
    before(net){ link(3); signedIn(net); const mine = [withMe(1, 5), withMe(3, -0.5, PLAN)]; student(net, mine, mine); },
    async run(T, R, h, net){ R.opensThePlan = await h.until(() => T.state.view === "board" && !!$("#spAgree")) && T.state.boardPool === id(3) && !$("#dlg").open && !/already left/.test(text("#toasts")); }
  };
  /* A shared link to a pool that has filled up: who else goes that way, and a pool like it in one tap. */
  L.openLinkFull = {
    before(net){ link(2); signedIn(net); student(net, [theirs(2, 9, {members_count:4}), theirs(3, 10), theirs(4, 11, {to_name:"Jolly Grant Airport", to_lat:30.19, to_lng:78.18})], []); },
    async run(T, R, h, net){
      R.saysFull = await h.until(() => $("#dlg").open) && /It’s full/.test(text("#dlgBody")); const joins = all('#dlgBody [data-act="join"]:not([disabled])').map(b => b.dataset.id);
      R.offersTheSameWay = joins.join() === id(3);
      $('#dlgBody [data-act="startLike"]').click(); await h.until(() => T.state.view === "start"); await h.wait(50); const at = T.findPool(id(2)).time;
      R.startsOneLikeIt = !$("#dlg").open && $("#sFrom").value === "Bidholi campus" && $("#sTo").value === "ISBT Dehradun" && $("#sTime").value === String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0");
    }
  };
  /* Right after signing in, the board on the page is still the visitors' one. My rides and chats wait instead of saying "none". */
  const codeSignsIn = net => { net.on("signInWithOtp", {}); net.on("verifyOtp", () => { localStorage.setItem("ts-push-ask-" + ME.id, String(Date.now())); return {user:ME}; }); };
  L.signInOnRides = {
    before(net){ visitors(net, [row(1, 5)]); codeSignsIn(net); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && T.LIVE.mode === "live" && !booting()); T.go("rides"); await h.wait(60);
      student(net, [withMe(1, 5)], [withMe(1, 5)]); net.off("pools"); $("#ridesBody [data-act=signin]").click(); R.saysWhatFor = /to see your rides/.test(text("#siSay"));
      typeInto("#siEmail", "riya.s"); $("#siEmailForm").requestSubmit(); await h.until(() => !$("#siCodeForm").hidden); R.endingAdded = net.asked.find(q => q.what === "signInWithOtp").detail.email === ME.email;
      typeInto("#siCode", "123 456"); R.checkedByItself = await h.until(() => !!T.me) && net.count("verifyOtp") === 1; await h.wait(50);
      R.ridesWait = ghosts("#ridesBody") > 0 && !/No rides/.test(text("#ridesBody")); T.go("board"); await h.wait(60); R.chatsWait = ghosts("#boardBody") > 0 && !/No pools/.test(text("#boardBody"));
      net.on("pools", LOST); R.saysWhenItFails = await h.until(() => /Can’t connect/.test(text("#boardBody")));
      net.on("pools", [withMe(1, 5)]); $("#boardBody [data-act=retry]").click(); R.thenTheChat = await h.until(() => !!$("#chatInput")) && T.state.boardPool === id(1);
    }
  };
  /* Phones close a page while its student looks for the code in the mail app. The box opens again at the code, and goes on with what
     the sign-in was for. After ten minutes the code is too old for that. */
  const leftAt = min => sessionStorage.setItem("ts-code", JSON.stringify({email:ME.email, at:Date.now() - min * 60000, then:"pool " + id(1)}));
  L.signInComesBack = {
    before(net){ leftAt(0.5); visitors(net, [row(1, 5), row(2, 9)]); codeSignsIn(net); },
    async run(T, R, h, net){
      R.atTheCode = await h.until(() => $("#dlgSignin").open) && !$("#siCodeForm").hidden && text("#siCodeHint").includes(ME.email) && /in (2\d|30)s$/.test(text("#siResend"));
      student(net, [theirs(1, 5)], []); typeInto("#siCode", "654321");
      R.goesOnWithIt = await h.until(() => $("#dlg").open) && !!T.me && !!$('#dlgBody [data-act="join"][data-id="' + id(1) + '"]');
      R.forgetsIt = await h.until(() => sessionStorage.getItem("ts-code") === null);   // when the box has closed: a moment after it goes
    }
  };
  L.signInTooLate = {
    before(net){ leftAt(11); visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){ await h.until(() => cards() === 1 && !booting()); await h.wait(100); R.staysClosed = !$("#dlgSignin").open; }
  };
  /* The same for someone who has filled in a pool and signs in to post it: nothing has to be typed again, and the pool goes up. */
  L.startComesBack = {
    before(net){ visitors(net, [row(1, 5)]); codeSignsIn(net); const t = new Date(Date.now() + 26 * 3600000), two = n => String(n).padStart(2, "0");
      sessionStorage.setItem("ts-code", JSON.stringify({email:ME.email, at:Date.now(), then:"publish"}));
      sessionStorage.setItem("ts-start", JSON.stringify({from:{name:"Bidholi campus", addr:"UPES", lat:30.42, lng:77.97, locating:true}, to:{name:"ISBT Dehradun", addr:"ISBT", lat:30.29, lng:78}, cab:"suv", stops:["Prem Nagar"],
        words:[t.getFullYear() + "-" + two(t.getMonth() + 1) + "-" + two(t.getDate()), "09:40", "900", "two", "At the main gate", "12017"], women:false})); },
    async run(T, R, h, net){
      await h.until(() => $("#dlgSignin").open); student(net, [theirs(2, 9)], []); typeInto("#siCode", "123456");
      R.posted = await h.until(() => net.count("pools.insert") === 1); const p = R.posted ? net.asked.find(q => q.what === "pools.insert").detail.find(o => o[0] === "insert")[1][0] : {};
      R.asTyped = p.from_name === "Bidholi campus" && p.to_name === "ISBT Dehradun" && p.cab === "suv" && p.fare === 900 && p.bags === "two" && p.note === "At the main gate" && p.trip_code === "12017" && new Date(p.departs_at).getHours() === 9;
      const mine = [withMe(4, 26, {host_id:ME.id, host:{name:"Riya S."}, cab:"suv", seats:6})]; student(net, mine, mine); net.on("pools.insert", {id:id(4)});
      R.forgetsIt = await h.until(() => T.state.view === "board") && sessionStorage.getItem("ts-start") === null;
    }
  };
  /* A fault in the database or the app: a plain sentence with a short code, never the database's own words. */
  L.ourFault = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting()); T.joinPool(T.findPool(id(2))); const said = () => $("#dlgBody .error").hidden ? "" : text("#dlgBody .error"), quiet = console.error; console.error = () => {};
      net.on("pool_members.insert", fault("42703", 'record "new" has no field "host_id"')); $("#confirmJoin").click(); await h.until(said); console.error = quiet;
      R.plainWords = !/record|field|host_id/.test(said()) && /on our side \(code 42703\)/.test(said());
      net.on("pool_members.insert", () => { throw new Error("You’re already in a pool at that time."); }); $("#confirmJoin").click(); R.ownWordsStay = await h.until(() => said() === "You’re already in a pool at that time.");
    }
  };
  /* When something in the page's own drawing breaks, that's no lost connection: no "No connection" line, and the next refresh goes on. */
  L.drawingFault = {
    before(net){ visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && T.LIVE.mode === "live" && !booting()); const grid = $("#exploreGrid"), at = grid.parentNode, quiet = console.error; let said = 0; console.error = () => { said++; };
      grid.remove(); await T.liveRefresh(); await T.liveRefresh(); await T.liveRefresh(); console.error = quiet; R.itBroke = said >= 3;
      R.stillConnected = T.LIVE.mode === "live" && $("#netNote").hidden; at.appendChild(grid); visitors(net, [row(1, 5), row(2, 9)]); await T.liveRefresh(); R.goesOn = cards() === 2;
    }
  };
  /* The invitation to phone notifications waits for its turn: whoever signs in through "Join" has the join box open at first, and
     used to miss it. */
  L.askedInTurn = {
    before(net){ const real = window.setTimeout; window.setTimeout = (f, t, ...a) => real(f, t === 2500 ? 60 : t, ...a); visitors(net, [row(1, 5)]); net.on("signInWithOtp", {}); net.on("verifyOtp", {user:ME});
      Object.defineProperty(window, "Notification", {value:{permission:"default"}, configurable:true}); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && T.LIVE.mode === "live" && !booting()); student(net, [theirs(1, 5)], []);
      $('#exploreGrid [data-act="join"]').click(); R.saysWhatFor = /to join the pool to ISBT Dehradun/.test(text("#siSay")); typeInto("#siEmail", ME.email); $("#siEmailForm").requestSubmit(); await h.until(() => !$("#siCodeForm").hidden); typeInto("#siCode", "123456");
      await h.until(() => /Join this pool/.test(text("#dlgTitle")) && $("#dlg").open); await h.wait(300); R.waits = /Join this pool/.test(text("#dlgTitle"));
      T.closeDialog(); R.thenAsks = await h.until(() => $("#dlg").open && /phone notifications/.test(text("#dlgTitle")));
    }
  };

  /* ---------- what the draft got wrong (v57) ---------- */
  const sent = q => q.detail.find(o => o[0] === "insert")[1][0], asks = (net, what) => net.asked.filter(q => q.what === what), boxError = () => { const e = $("#dlgBody .error"); return e && !e.hidden ? e.textContent : ""; };
  /* A host who cancels can say why: the reason is in the chat before the pool is cancelled, and only once. */
  let c1;
  L.cancelSaysWhy = {
    before(net){ signedIn(net); c1 = talk(net, null, {host_id:ME.id, host:{name:"Riya S."}}); },
    async run(T, R, h, net){
      await openChat(T, h, 1); T.leavePool(T.findPool(id(1))); typeInto("#leaveWhy", "my train isn’t running"); const go = $("#confirmLeave"); net.on("pools.update", LOST);
      net.on("messages.insert", q => { c1.got(q); LOST(); }); go.click(); R.nothingCancelledYet = await h.until(() => /Can’t reach the server/.test(boxError())) && !net.count("pools.update") && $("#dlg").open;
      net.on("messages.insert", c1.got); net.on("pools.update", null); go.click(); R.thenCancelled = await h.until(() => net.count("pools.update") === 1 && !$("#dlg").open);
      R.saidOnce = c1.chat.filter(m => m.body === "I have to cancel: my train isn’t running").length === 1 && net.count("messages.insert") === 1;
    }
  };
  /* The reason arrives, the cancelling doesn't: the riders read it once, however often the host has to try, and the host is told (N4). */
  const WHY = "my train isn’t running"; let c5;
  L.cancelTriedAgain = {
    before(net){ signedIn(net); c5 = talk(net, null, {host_id:ME.id, host:{name:"Riya S."}}); },
    async run(T, R, h, net){
      await openChat(T, h, 1); T.leavePool(T.findPool(id(1))); typeInto("#leaveWhy", WHY); net.on("messages.insert", c5.got); net.on("pools.update", fault("XX000", "internal error"));
      const tries = async n => { $("#confirmLeave").click(); await h.until(() => net.count("pools.update") === n && !$("#confirmLeave").disabled); }, said = () => c5.chat.filter(m => m.body === "I have to cancel: " + WHY).length;
      await tries(1); R.tellsTheHost = /can already read why, but the pool isn’t cancelled yet/.test(boxError()); net.on("pools.update", LOST); await tries(2); R.alsoWithoutAnswer = /can already read why/.test(boxError()) && NO_REPLY.test(boxError()); await tries(3);
      R.saidOnce = said() === 1 && net.count("messages.insert") === 1; net.on("pools.update", null); $("#confirmLeave").click(); R.thenCancelled = await h.until(() => !$("#dlg").open) && said() === 1;
    }
  };
  /* Tried yesterday, the page closed since: the box comes up with the reason, and it isn't sent a second time. */
  L.cancelAfterReload = {
    before(net){ signedIn(net); c5 = talk(net, [{id:1, user_id:ME.id, body:"I have to cancel: " + WHY, created_at:iso(-3)}], {host_id:ME.id, host:{name:"Riya S."}}); net.on("pools.update", null); net.on("messages.insert", c5.got); },
    async run(T, R, h, net){
      await openChat(T, h, 1); T.leavePool(T.findPool(id(1))); R.comesBack = $("#leaveWhy").value === WHY && /riders can already read this/.test(text("#dlgBody"));
      $("#confirmLeave").click(); R.cancelled = await h.until(() => !$("#dlg").open) && net.count("pools.update") === 1; R.notSaidAgain = !net.count("messages.insert");
    }
  };
  /* A message that waits in a pool that is cancelled says why it can't go out any more, and offers nothing that can't work (N6). */
  let c6;
  L.waitingInCancelled = {
    before(net){ signedIn(net); c6 = talk(net); net.on("pools", []); net.on("pool_members", () => [{pools:withMe(1, 5, Object.assign({messages:c6.chat.slice().reverse()}, c6.more))}]); },
    async run(T, R, h, net){
      await openChat(T, h, 1); const say = w => { typeInto("#chatInput", w); $("#composer").requestSubmit(); }, lines = () => all("#chatLog .msg.out .meta").map(e => e.textContent).join("|"), n = () => net.count("messages.insert"), NOT_SENT = "Not sent: this pool was cancelled";
      net.on("messages.insert", fault("P0001", "You’re sending messages too fast.")); say("Hello?"); R.refusedSaysWhy = await h.until(() => /Message not sent\. You’re sending messages too fast/.test(text("#toasts"))) && lines() === "Not sent. Tap to try again"; $("#toasts").textContent = "";
      // cancelled a moment ago: the page doesn't know yet, the server refuses
      net.on("messages.insert", fault("42501", "new row violates row-level security policy")); c6.more = {cancelled:true}; say("Cab’s here"); R.saysWhyNot = await h.until(() => lines() === NOT_SENT + "|" + NOT_SENT); R.nothingToTap = !$("#chatLog [data-resend]") && !text("#toasts");
      const was = n(); await T.liveRefresh(); await h.wait(60); R.staysQuiet = n() === was && lines() === NOT_SENT + "|" + NOT_SENT;
      net.on("pool_members", []); await T.liveRefresh(); await h.wait(60); R.goneWithThePool = !T.CHAT.out.length && !sessionStorage.getItem("ts-unsent");
    }
  };
  /* A message without a connection goes out by itself, once. */
  let c2;
  L.messageGoesLater = {
    before(net){ signedIn(net); c2 = talk(net); },
    async run(T, R, h, net){
      await openChat(T, h, 1); const say = w => { typeInto("#chatInput", w); $("#composer").requestSubmit(); }, later = () => all("#chatLog .msg.later").length, count = w => c2.chat.filter(m => m.body === w).length;
      net.on("messages.insert", LOST); say("Cab’s here"); R.waits = await h.until(() => later() === 1) && JSON.parse(sessionStorage.getItem("ts-unsent")).out[0].text === "Cab’s here";
      net.on("messages.insert", c2.got); await T.liveRefresh(); R.goesByItself = await h.until(() => !T.CHAT.out.length) && count("Cab’s here") === 1 && !later() && !sessionStorage.getItem("ts-unsent");
      net.on("messages.insert", q => { c2.got(q); LOST(); }); say("Gate 2"); await h.until(() => later() === 1); const n = net.count("messages.insert"); net.on("messages.insert", c2.got); await T.liveRefresh(); await h.until(() => !T.CHAT.out.length);
      R.neverTwice = count("Gate 2") === 1 && net.count("messages.insert") === n;
      net.on("messages.insert", LOST); say("An hour ago"); await h.until(() => later() === 1); T.CHAT.out[0].at = new Date(Date.now() - 3700000); const m = net.count("messages.insert"); await T.liveRefresh(); await h.wait(60); R.notWhenOld = net.count("messages.insert") === m && all("#chatLog [data-resend]").length === 1;
    }
  };
  /* The phone closed the page before the message was out: it's still there, for this student only. */
  let c3; const unsent = uid => {   // in the tab and in the browser, as the app leaves it
    const out = [{pool:id(1), text:"Running late", at:Date.now() - 60000, after:1, ref:"cccccccc-0000-4000-8000-000000000003"}];
    sessionStorage.setItem("ts-unsent", JSON.stringify({uid:uid, out:out, drafts:{[id(1)]:"half a sen"}})); localStorage.setItem("ts-waiting", JSON.stringify({uid:uid, out:out}));
  };
  L.messageAfterReload = {
    before(net){ signedIn(net); c3 = talk(net); net.on("messages.insert", c3.got); unsent(ME.id); },
    async run(T, R, h, net){ R.goesOut = await h.until(() => c3.chat.filter(m => m.body === "Running late").length === 1); await openChat(T, h, 1); R.draftBack = $("#chatInput").value === "half a sen"; await T.liveRefresh(); await h.wait(60); R.once = net.count("messages.insert") === 1; }
  };
  /* Opened again without a signal: the page says that the message isn't lost. */
  L.messageKept = {
    before(net){ signedIn(net); tokenOf(ME); net.dead = true; unsent(ME.id); },
    async run(T, R, h, net){ R.saysSo = await h.until(() => /Your message to the pool is kept and goes out by itself/.test(note()), 9000); }
  };
  L.messageOfAnother = {
    before(net){ signedIn(net); c3 = talk(net); net.on("messages.insert", c3.got); unsent(AMAN); },
    async run(T, R, h, net){ await openChat(T, h, 1); await T.liveRefresh(); await h.wait(100); R.notTaken = !net.count("messages.insert") && !T.CHAT.out.length && !$("#chatInput").value; }
  };
  /* The last seat goes while the box to join is open: it says so and shows who else goes that way. */
  L.lastSeatGone = {
    before(net){ signedIn(net); student(net, [theirs(2, 9), theirs(3, 10)], []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 2 && !booting()); T.joinPool(T.findPool(id(2))); net.on("pools", [theirs(2, 9, {members_count:4}), theirs(3, 10)]);
      net.on("pool_members.insert", () => { throw new Error("This pool is full."); }); $("#confirmJoin").click(); R.saysSo = await h.until(() => /just filled up/.test(text("#dlgTitle"))) && !$("#confirmJoin"); R.offersTheOther = !!$('#dlg [data-act="join"][data-id="' + id(3) + '"]:not([disabled])');
    }
  };
  /* The first try to post did arrive, and the form was changed since: the student says which pool counts. */
  L.postedAlready = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting()); const day = new Date(Date.now() + 2 * 86400000), post = () => $("#startForm").requestSubmit(), n = () => net.count("pools.insert");
      const board = more => { ["pools", "pool_members"].forEach(net.off); net.on("pools", [theirs(2, 9)].concat(more)); net.on("pool_members", more.map(p => ({pools:p}))); };
      const lostTry = async k => { let there = null; T.go("start"); await h.until(() => T.state.view === "start" && !!$("#sDate").value); T.startForm.from = {name:"Bidholi campus", addr:"UPES Bidholi", lat:30.42, lng:77.97}; T.startForm.to = {name:"ISBT Dehradun", addr:"ISBT", lat:30.29, lng:78}; T.renderView();
        net.on("pools.insert", q => { there = withMe(k, 0, Object.assign({}, sent(q), {host_id:ME.id, host:{name:"Riya S."}, members_count:1, riders:[{user_id:ME.id, joined_at:iso(0), who:{name:"Riya S."}}]})); LOST(); });
        const was = n(); post(); await h.until(() => n() > was && /Can’t reach the server/.test($("#startErr").textContent) && !$('#startForm [type="submit"]').disabled); board([there]);
        typeInto("#sDate", day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0")); typeInto("#sTime", "10:30"); post(); return h.until(() => /already on the board/.test(text("#dlgTitle"))); };
      R.asks = await lostTry(3) && n() === 1; $("#keepIt").click(); R.keeps = await h.until(() => T.state.view === "board" && T.state.boardPool === id(3)) && n() === 1 && !net.count("pools.update"); await h.until(() => $("#dlg").open); T.closeDialog();
      R.asksAgain = await lostTry(5); net.on("pools.update", null); net.on("pools.insert", {id:id(4)}); const m = n(); $("#swapIt").click(); R.replaces = await h.until(() => net.count("pools.update") === 1) && n() === m + 1; R.newOneFirst = net.asked.filter(q => /^pools\.(insert|update)$/.test(q.what)).pop().what === "pools.update"; const all3 = asks(net, "pools.insert").map(q => sent(q).ref); R.newNumberEach = new Set(all3).size === all3.length && all3.every(x => /^[\da-f-]{36}$/.test(x));
    }
  };
  /* The phone closed the page while a pool was being posted. When it's open again: did the pool arrive, the app says so and the form is
     empty; if not, the next tap posts it with the number of the first try; and a form that was changed meanwhile asks which one counts. */
  const FIRST_TRY = "eeeeeeee-0000-4000-8000-000000000005", minute = ms => { const d = new Date(Date.now() + ms); d.setSeconds(0, 0); return d; }, two = n => String(n).padStart(2, "0");
  const wasPosting = (at, uid) => {
    sessionStorage.setItem("ts-start", JSON.stringify({from:{name:"Bidholi campus", addr:"UPES", lat:30.42, lng:77.97}, to:{name:"ISBT Dehradun", addr:"ISBT", lat:30.29, lng:78}, cab:"sedan", stops:[],
      words:[at.getFullYear() + "-" + two(at.getMonth() + 1) + "-" + two(at.getDate()), two(at.getHours()) + ":" + two(at.getMinutes()), "600", "one", "At the gate", ""], women:false}));
    sessionStorage.setItem("ts-post", JSON.stringify({uid:uid || ME.id, ref:FIRST_TRY, from:{name:"Bidholi campus", lat:30.42, lng:77.97}, to:{name:"ISBT Dehradun", lat:30.29, lng:78}, time:+goesAt,
      form:JSON.stringify(["Bidholi campus", "ISBT Dehradun", +goesAt, "sedan", 600, "one", "At the gate", false, [], ""]), before:[id(1)], share:false, drop:null, at:Date.now() - 40000}));
  }, kept = k => sessionStorage.getItem(k) !== null, goesAt = minute(6 * 3600000);
  L.postClosedArrived = {
    before(net){ signedIn(net); const mine = [withMe(1, 30, {host_id:ME.id}), withMe(3, 6, {host_id:ME.id, departs_at:goesAt.toISOString()})]; student(net, mine, mine); wasPosting(goesAt); },
    async run(T, R, h, net){
      R.saysSo = await h.until(() => /Your pool to ISBT Dehradun is on the board/.test(text("#toasts"))); R.formIsDone = !T.startForm.from && !kept("ts-start") && !kept("ts-post");
      all("#toasts button").find(b => b.textContent === "Open").click(); R.opensIt = await h.until(() => T.state.view === "board" && T.state.boardPool === id(3)) && !net.count("pools.insert");
    }
  };
  L.postClosedLost = {
    before(net){ signedIn(net); const mine = [withMe(1, 30, {host_id:ME.id})]; student(net, mine, mine); wasPosting(goesAt); },
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.LIVE.features); R.saysNothing = !/on the board/.test(text("#toasts")); T.go("start"); R.formIsBack = await h.until(() => $("#sNote").value === "At the gate") && kept("ts-post");
      const looks = net.count("pools"); $("#startForm").requestSubmit(); await h.until(() => net.count("pools.insert") === 1); R.looksFirst = net.count("pools") > looks; R.sameNumber = sent(asks(net, "pools.insert")[0]).ref === FIRST_TRY;
      R.keptMeanwhile = JSON.parse(sessionStorage.getItem("ts-post")).ref === FIRST_TRY; const mine = [withMe(1, 30, {host_id:ME.id}), withMe(3, 6, {host_id:ME.id, departs_at:goesAt.toISOString()})]; student(net, mine, mine); net.on("pools.insert", {id:id(3)});
      R.posted = await h.until(() => T.state.view === "board" && T.state.boardPool === id(3)) && net.count("pools.insert") === 1 && !kept("ts-post") && !kept("ts-start");
    }
  };
  L.postClosedChanged = {
    before(net){ signedIn(net); const mine = [withMe(1, 30, {host_id:ME.id}), withMe(3, 6, {host_id:ME.id, departs_at:goesAt.toISOString()})]; student(net, mine, mine); wasPosting(minute(9 * 3600000)); },
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.LIVE.features); R.formStays = !/on the board/.test(text("#toasts")) && !!T.startForm.from; T.go("start"); await h.until(() => $("#sNote").value === "At the gate"); $("#startForm").requestSubmit();
      R.asksWhich = await h.until(() => /already on the board/.test(text("#dlgTitle"))) && !net.count("pools.insert"); T.closeDialog();
    }
  };
  L.postClosedByOther = {   // someone else's try, left in this tab: nothing of it counts for me
    before(net){ signedIn(net); const mine = [withMe(3, 6, {host_id:ME.id, departs_at:goesAt.toISOString()})]; student(net, mine, mine); wasPosting(goesAt, "99999999-0000-4000-8000-000000000009"); },
    async run(T, R, h, net){ await h.until(() => !booting() && !!$("#homeSide .next-ride")); await h.wait(60); R.notMine = !kept("ts-post") && !/on the board/.test(text("#toasts")); }
  };
  /* The form on Start, filled in for so many hours from now. */
  const fill = async (T, h, hours) => { T.go("start"); await h.until(() => T.state.view === "start"); T.startForm.from = {name:"Bidholi campus", addr:"UPES", lat:30.42, lng:77.97}; T.startForm.to = {name:"ISBT Dehradun", addr:"ISBT", lat:30.29, lng:78}; T.renderView();
    const d = minute(hours * 3600000); typeInto("#sDate", d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate())); typeInto("#sTime", two(d.getHours()) + ":" + two(d.getMinutes())); };
  const post = () => $("#startForm").requestSubmit(), startSays = w => () => w.test($("#startErr").textContent) && !$("#startErr").hidden && !$('#startForm [type="submit"]').disabled, NO_REPLY = /Can’t reach the server/;
  const mineLike = (k, q, riders) => withMe(k, 0, Object.assign({}, sent(q), {host_id:ME.id, host:{name:"Riya S."}, members_count:1 + riders, riders:[{user_id:ME.id, joined_at:iso(0), who:{name:"Riya S."}}].concat(riders ? [{user_id:AMAN, joined_at:iso(0), who:{name:"Aman K."}}] : [])}));
  const myBoard = (net, list) => net.on("pool_members", list.map(p => ({pools:p})));
  /* The try did arrive, and the page stayed open: the next refresh says so, and the form is empty. Not when it was changed since. */
  L.postArrivesLater = {
    before(net){ signedIn(net); student(net, [], []); },
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.me); await fill(T, h, 9); let there; net.on("pools.insert", q => { there = mineLike(3, q, 0); LOST(); }); post(); await h.until(startSays(NO_REPLY)); await T.liveRefresh(); R.formStays = !!T.startForm.from && !text("#toasts");
      typeInto("#sNote", "Near gate 2"); myBoard(net, [there]); await T.liveRefresh(); await h.wait(50); R.notWhenChanged = !!T.startForm.from && !text("#toasts"); typeInto("#sNote", "");
      await T.liveRefresh(); R.saysSo = await h.until(() => /Your pool to ISBT Dehradun is on the board/.test(text("#toasts"))); R.formIsDone = !T.startForm.from && $("#startErr").hidden && !kept("ts-post") && net.count("pools.insert") === 1;
      await T.liveRefresh(); await h.wait(50); R.saysItOnce = all("#toasts .toast").length === 1;
    }
  };
  /* While a try has no answer, she posts another pool on her laptop. That one isn't the try: nothing is offered to be replaced (N5). */
  L.postedElsewhere = {
    before(net){ signedIn(net); student(net, [], []); },
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.me); await fill(T, h, 9); net.on("pools.insert", LOST); post(); await h.until(startSays(NO_REPLY));
      const other = withMe(4, 50, {host_id:ME.id, to_name:"Jolly Grant Airport", to_lat:30.19, to_lng:78.18}); myBoard(net, [other]); net.on("pools.insert", q => { myBoard(net, [other, mineLike(3, q, 0)]); return {id:id(3)}; }); post();
      R.justPostsIt = await h.until(() => T.state.view === "board" && T.state.boardPool === id(3)) && net.count("pools.insert") === 2; R.otherOneStays = !net.count("pools.update") && T.myPools().length === 2;
    }
  };
  /* The first try did arrive. Then she switched on "Women only": that must never be dropped in silence. The new pool goes up before the
     old one goes; and when somebody has joined the old one, keeping it is the first choice. */
  L.replaceInOrder = {
    before(net){ signedIn(net); student(net, [], [], "woman"); net.on("pools.update", null); },
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.me); await fill(T, h, 9); let old; const asks2 = () => h.until(() => $("#dlg").open && /already on the board/.test(text("#dlgTitle"))), first = id => $("#dlgBody .dlg-foot .btn-primary").id === id;
      net.on("pools.insert", q => { old = mineLike(3, q, 1); LOST(); }); post(); await h.until(startSays(NO_REPLY)); myBoard(net, [old]); $("#sWomen").click(); post();
      R.asksAboutWomenOnly = await asks2() && net.count("pools.insert") === 1; R.withRiders = first("keepIt") && /One student has already joined it/.test(text("#dlgBody")); R.noJoinOnMyOwn = !all("#dlgBody button").some(b => b.textContent === "Join");
      net.on("pools.insert", q => { myBoard(net, [old, mineLike(4, q, 0)]); return {id:id(4)}; }); $("#swapIt").click(); R.replaced = await h.until(() => T.state.view === "board" && T.state.boardPool === id(4));
      R.newOneFirst = net.asked.filter(q => /^pools\.(insert|update)$/.test(q.what)).map(q => q.what.slice(6)).join() === "insert,insert,update"; R.womenOnly = sent(asks(net, "pools.insert")[1]).women_only === true; R.theOldOne = asks(net, "pools.update")[0].detail.some(o => o[0] === "eq" && o[1][1] === id(3));
    }
  };
  /* The new one is refused: the old one is still there, and she reads that. */
  L.replaceRefused = {
    before(net){ signedIn(net); student(net, [], []); },
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.me); await fill(T, h, 9); let old; net.on("pools.insert", q => { old = mineLike(3, q, 0); LOST(); }); post(); await h.until(startSays(NO_REPLY)); myBoard(net, [old]); typeInto("#sNote", "Near gate 2"); post();
      await h.until(() => $("#dlg").open && !!$("#swapIt")); R.replaceIsFirst = $("#swapIt").matches(".btn-primary"); net.on("pools.insert", fault("P0001", "You can start up to 10 pools a day.")); $("#swapIt").click();
      R.saysSo = await h.until(startSays(/up to 10 pools a day\. Your old pool is still on the board/)); R.oldOneStays = !net.count("pools.update") && T.myPools().length === 1;
    }
  };
  /* The browser itself sent it twice (it may, when the line breaks): the database takes it once, and the app sees that it's there. */
  let c4;
  L.takenOnce = {
    before(net){ signedIn(net); c4 = talk(net); },
    async run(T, R, h, net){
      await openChat(T, h, 1); const say = w => { typeInto("#chatInput", w); $("#composer").requestSubmit(); }, refs = () => asks(net, "messages.insert").map(q => sent(q).ref), twice = fault("23505", "duplicate key value violates unique constraint");
      net.on("messages.insert", q => { c4.got(q); twice(); }); say("Hello"); R.countsAsSent = await h.until(() => !T.CHAT.out.length) && c4.chat.filter(m => m.body === "Hello").length === 1 && !/not sent/i.test(text("#toasts"));
      net.on("messages.insert", LOST); say("Hi"); await h.until(() => all("#chatLog .msg.later").length === 1); net.on("messages.insert", c4.got); await T.liveRefresh(); await h.until(() => !T.CHAT.out.length); R.sameNumberAgain = refs().length === 3 && refs()[1] === refs()[2] && refs()[0] !== refs()[1] && /^[\da-f-]{36}$/.test(refs()[0]);
      T.go("start"); await h.until(() => T.state.view === "start" && !!$("#sDate").value); T.startForm.from = {name:"Bidholi campus", addr:"", lat:30.42, lng:77.97}; T.startForm.to = {name:"ISBT Dehradun", addr:"", lat:30.29, lng:78}; T.renderView();
      const mine = []; net.on("pools.insert", q => { mine.push(withMe(3, 0, Object.assign({}, sent(q), {host_id:ME.id, host:{name:"Riya S."}}))); twice(); }); net.on("pools", q => single(q) ? {id:id(3)} : mine); net.on("pool_members", () => mine.map(p => ({pools:p}))); $("#startForm").requestSubmit();
      R.poolToo = await h.until(() => T.state.view === "board" && T.state.boardPool === id(3)) && net.count("pools.insert") === 1;
    }
  };
  /* A list that didn't load isn't shown as empty. */
  L.listsDidntLoad = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); net.on("db_features", {version:19, thanks:true, blocks:true}); ["blocks", "notifications", "my_thanks"].forEach(w => net.on(w, LOST)); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting()); $("#bellBtn").click(); await h.wait(30); R.bell = /didn’t load/.test(text("#bellMenu")) && !/No notifications|all caught up/i.test(text("#bellMenu")); $("#bellBtn").click();
      T.go("profile"); R.blocked = await h.until(() => /blocked didn’t load/.test(text('[data-view="profile"]'))); R.thanks = await h.until(() => /Your thanks didn’t load/.test(text('[data-view="profile"]')));
      student(net, [theirs(2, 9)], []); $('[data-view="profile"] [data-act="retry"]').click(); R.goesOnceItLoads = await h.until(() => !/blocked didn’t load/.test(text('[data-view="profile"]')));
    }
  };
  /* A new notice shows on the page with the way there, but not over a box and not about what's on the screen. */
  L.noticeToasts = {
    before(net){ signedIn(net); const mine = [withMe(1, 5), withMe(2, 8)]; student(net, mine, mine); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); const all4 = [], comes = async (n, body, pool, kind) => { all4.unshift({id:n, kind:kind || "joined", body:body, pool_id:pool, read:false, created_at:iso(0)}); net.on("notifications", all4.slice()); await T.liveRefresh(); await h.wait(30); }; net.on("notifications.update", null);
      await comes(1, "Dev joined your pool.", id(1)); const open = () => all("#news button").find(b => b.textContent === "Open"); R.shows = /Dev joined/.test(text("#news")) && !!open(); open().click(); await h.wait(100); R.leadsThere = T.state.view === "board" && T.state.boardPool === id(1);
      await comes(2, "Meher joined your pool.", id(1)); R.notAboutThisChat = !/Meher/.test(text("#news")); T.openDialog("A box", "<p>Hello</p>"); await comes(3, "Kabir joined your pool.", id(2)); R.notOverABox = !/Kabir/.test(text("#news") + text("#toasts")); T.closeDialog();
      net.on("is_admin", true); ["admin_overview", "admin_reports", "admin_pools", "admin_students"].forEach(w => net.on(w, w === "admin_overview" ? {} : [])); await T.liveAdminCheck(); await comes(4, "A student reported a problem. Open the Admin page to read it.", null, "report"); open().click(); R.reportLeadsToAdmin = await h.until(() => T.state.view === "admin");
    }
  };
  /* What others did stands in one line under the top bar, not on the button that helps, and not at all when the page shows it (N3). */
  L.newsUnderTheBar = {
    before(net){ signedIn(net); const mine = [withMe(1, 5), withMe(2, 30)]; student(net, mine, mine); net.on("notifications.update", null); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); const way = "Bidholi campus → ISBT Dehradun (Thu 24 Dec, 06:38 PM)", list = [], news = () => all("#news .toast").map(t => t.firstChild.textContent).join("|");
      const comes = async (kind, body, pool) => { $("#news").textContent = ""; list.unshift({id:list.length + 1, kind:kind, body:body, pool_id:pool || null, read:false, created_at:iso(0)}); net.on("notifications", list.slice()); await T.liveRefresh(); await h.still(); return news(); };
      R.oneLine = await comes("joined", "Dev P. joined your pool " + way + ".", id(1)) === "Dev P. joined your pool."; const at = $("#news .toast").getBoundingClientRect(), under = Math.max($(".topbar").getBoundingClientRect().bottom, $("#notes").getBoundingClientRect().bottom); R.underTheBar = at.top >= under && at.top < under + 16 && at.height < 68 && !text("#toasts");
      R.saysWhere = await comes("removed", "You were removed from the pool " + way + ".") === "You were removed from the pool to ISBT Dehradun."; R.wholeInTheBell = T.state.notifs[0].text.includes("06:38 PM");
      T.state.boardPool = id(2); T.go("board"); await h.still(); R.leftIsNews = await comes("left", "Dev P. left your pool " + way + ". A seat is open again.", id(2)) === "Dev P. left your pool.";
      R.planIsNews = await comes("plan", "Dev P. proposed a fare plan for " + way + ". Open the pool to agree.", id(2)) === "Dev P. proposed a fare plan."; $('[data-btab="split"]').click(); await h.still(); R.notOnThePlan = await comes("plan", "Dev P. proposed a fare plan for " + way + ". Open the pool to agree.", id(2)) === "";
      const mine = [withMe(1, 5, {cancelled:true}), withMe(2, 30)], off = "The host cancelled the pool " + way + "."; net.on("pool_members", mine.map(p => ({pools:p}))); T.go("find"); R.cancelledElsewhere = await comes("cancelled", off) === "The host cancelled the pool to ISBT Dehradun.";
      T.go("explore"); await h.still(); R.notOverItsCard = await comes("cancelled", off) === "" && !!$("#homeSide .ride.gone"); T.go("rides"); await h.still(); R.norInMyRides = await comes("cancelled", off) === "" && !!$("#ridesList .ride.gone");
      T.state.boardPool = id(1); T.go("board"); await h.still(); R.norInItsChat = await comes("cancelled", off) === "" && !!$("#sbThanks .ride.gone"); R.allInTheBell = T.state.notifs.length === list.length;
      T.go("find"); await h.still(); R.goesWithTheBell = await comes("cancelled", off) !== ""; $("#bellBtn").click(); R.goesWithTheBell = R.goesWithTheBell && news() === ""; R.notOverTheList = await comes("cancelled", off) === "" && all("#bellMenu .bell-item").length === list.length; $("#bellBtn").click();
    }
  };
  /* What leaves first stands first: a pool cancelled for tomorrow doesn't push down the ride that leaves in an hour (N7). */
  const TO_AIRPORT = {cancelled:true, to_name:"Jolly Grant Airport", to_lat:30.19, to_lng:78.18}, inOrder = {
    before(net){ signedIn(net); const mine = [withMe(1, 1), withMe(2, 26, TO_AIRPORT)]; student(net, mine, mine); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); await h.still(); const cards2 = s => all(s + " > *").map(e => e.matches(".gone") ? "off" : "ride").join(), box = s => $(s).getBoundingClientRect();
      R.rideFirst = cards2("#homeSide") === "ride,off"; R.apart = box("#homeSide .gone").top - box("#homeSide .next-ride").bottom >= 14; T.go("rides"); await h.still(); R.inMyRidesToo = cards2("#ridesList") === "ride,off";
      const mine = [withMe(1, 30), withMe(2, 1, TO_AIRPORT)]; student(net, mine, mine); await T.liveRefresh(); await h.still(); R.orTheOtherWay = cards2("#ridesList") === "off,ride"; T.go("explore"); await h.still(); R.onHomeToo = cards2("#homeSide") === "off,ride";
    }
  };
  L.cancelledInOrder = inOrder;
  L.cancelledInOrderLaptop = inOrder;
  /* Joining with the switch on shares the number, and only then. */
  L.numberAtJoin = {
    before(net){ signedIn(net); student(net, [theirs(2, 9), theirs(3, 30)], []); net.on("pool_members.insert", null); net.on("pool_members.update", null); },
    async run(T, R, h, net){
      await h.until(() => cards() === 2 && !booting()); const join = async (k, on) => { T.joinPool(T.findPool(id(k))); if (on) $("#joinShare").click(); const mine = [withMe(k, 9)]; net.on("pools", mine.concat(theirs(5 - k, 30))); net.on("pool_members", mine.map(p => ({pools:p}))); $("#confirmJoin").click(); await h.until(() => T.state.view === "board" && T.state.boardPool === id(k)); };
      await join(2, true); const up = asks(net, "pool_members.update"); R.shares = up.length === 1 && up[0].detail.find(o => o[0] === "update")[1][0].share_phone === true && up[0].detail.some(o => o[0] === "eq" && o[1][1] === id(2)); await h.wait(50); T.closeDialog(); T.go("find"); await join(3, false); R.onlyIfAsked = net.count("pool_members.update") === 1;
    }
  };
  /* The phone closed the page while the student was in the chat of their second pool: that chat opens again. */
  L.sameChatAfterReload = {
    before(net){ signedIn(net); const mine = [withMe(1, 5), withMe(2, 30)]; student(net, mine, mine); sessionStorage.setItem("ts-chat", JSON.stringify(id(2))); },
    async run(T, R, h, net){ T.go("board"); R.sameChat = await h.until(() => !!$("#poolSel") && $("#poolSel").value === id(2)); R.kept = sessionStorage.getItem("ts-chat") === JSON.stringify(id(2)); }
  };
  /* Visitors see no names, so no made-up initials either. */
  L.visitorsNoInitials = {
    before(net){ visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){ await h.until(() => cards() === 1); const a = all("#exploreGrid .avatar"); R.figures = a.length > 0 && a.every(x => !x.textContent.trim()); }
  };
  /* Nothing comes through at all: after 20 seconds the page says so, and goes on trying. */
  L.saysCantReach = {
    before(net){ const real = window.setTimeout, wait = {8000:100, 20000:600}; window.setTimeout = (f, t, ...a) => real(f, wait[t] && !/abort/.test(String(f)) ? wait[t] : t, ...a); },
    async run(T, R, h, net){ R.saysSo = await h.until(() => T.LIVE.mode === "down" && !booting(), 3000) && /Can’t connect right now/.test(text("#exploreGrid")) && !!$("#exploreGrid [data-act=retry]"); visitors(net, [row(1, 5)]); R.stillComes = await h.until(() => cards() === 1, 9000); }
  };
  /* On 2G and 3G the library may simply be slow: its second address is asked later there, so that it isn't loaded twice. */
  L.librarySlowLine = {
    before(net){ onSlowLine(net); net.later = []; const real = window.setTimeout; window.setTimeout = (f, t, ...a) => { if (/useOther|unpkg|LIBRARY/.test(String(f)) || t === 12000 || t === 4000) net.later.push(t); return real(f, t, ...a); }; visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){ await h.until(() => cards() === 1 && net.later.length); R.waitsLonger = net.later.includes(12000) && !net.later.includes(4000); if (!R.waitsLonger) R.saw = net.later.join(); }
  };

  /* ---------- another time for a pool, and messages that ring (v58) ---------- */
  const V20 = {version:20, thanks:true, blocks:true, moveEmails:true, chatPush:true}, rider = (who, name, ok) => ({user_id:who, joined_at:iso(-9), time_ok:ok, who:{name:name}}), hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const later = (t, min) => new Date(Math.floor((+new Date(t) + min * 60000) / 60000) * 60000).toISOString();
  /* The host's move: the server's no stands in the box, a try whose answer got lost is simply sent again, and the new time shows at once. */
  let m1;
  L.moveAsksServer = {
    before(net){ signedIn(net); const was = iso(5); m1 = talk(net, null, {host_id:ME.id, host:{name:"Riya S."}, departs_at:was, moves:[], riders:[rider(ME.id, "Riya S.", was), rider(AMAN, "Aman K.", was)]}); net.on("db_features", V20); },
    async run(T, R, h, net){
      await openChat(T, h, 1); const p = T.findPool(id(1)), was = p.time.toISOString(), to = later(was, 45), go = () => $('#moveForm button[type="submit"]'), tries = () => asks(net, "change_pool_time");
      T.openMove(p); typeInto("#mvTime", hhmm(to)); R.saysWhereTo = /^Move to /.test(go().textContent); go().click(); R.waits = /Moving/.test(go().textContent) && net.waiting("change_pool_time") === 1 && $("#dlg").open; const q = tries()[0].detail; R.asksForIt = q.p_pool === id(1) && q.p_was === was && q.p_to === to;
      net.on("change_pool_time", () => { throw new Error("An earlier time needs 2 hours’ notice, so that nobody misses the cab."); }); R.serversNo = await h.until(() => /needs 2 hours’ notice/.test(boxError())) && /^Move to /.test(go().textContent) && T.findPool(id(1)).time.toISOString() === was;
      net.on("change_pool_time", LOST); go().click(); R.lostAnswer = await h.until(() => /Can’t reach the server/.test(boxError())) && $("#dlg").open; await T.liveRefresh();
      net.off("pool_members"); net.on("change_pool_time", null); go().click(); R.atOnce = await h.until(() => !$("#dlg").open) && T.findPool(id(1)).time.toISOString() === to && /Moved to .+\. Aman is told\./.test(text("#toasts")); R.sameAgain = tries().length === 3 && tries().every(t => JSON.stringify(t.detail) === JSON.stringify(q));
      const line = () => all("#chatLog .sys").filter(e => /You moved the pool from/.test(e.textContent)).length; R.inTheChat = line() === 1 && /New time: no answer yet from Aman\./.test(text("#chatLog"));
      Object.assign(m1.more, {departs_at:to, moves:[{at:iso(0), was:was}], riders:[rider(ME.id, "Riya S.", to), rider(AMAN, "Aman K.", was)]}); net.on("pool_members", () => [{pools:withMe(1, 5, Object.assign({messages:m1.chat.slice().reverse()}, m1.more))}]); await T.liveRefresh(); R.onlyOnce = line() === 1 && /no answer yet from Aman/.test(text("#chatLog"));
      m1.more.riders[1].time_ok = to; await T.liveRefresh(); R.thenQuiet = !$("[data-moved]");
    }
  };
  /* The rider's yes: the question stays until the server has it. */
  const moved = more => { const was = iso(4.25), to = iso(5); return Object.assign({departs_at:to, moves:[{at:iso(-0.1), was:was}], riders:[rider(AMAN, "Aman K.", to), rider(ME.id, "Riya S.", was)]}, more); };
  let m2;
  L.movedAsksMe = {
    before(net){ signedIn(net); m2 = talk(net, null, moved()); net.on("db_features", V20); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); R.onHome = /Aman moved it from .+ Does that still work\?/.test(text("#homeSide")); await openChat(T, h, 1); const card = () => $("#chatLog .moved"), yes = () => card().querySelector('[data-act="timeOk"]'); R.asks = /Aman moved this pool to/.test(card().textContent) && /Aman moved the pool from/.test(text("#chatLog .sys:last-of-type") + text("#chatLog"));
      yes().click(); R.waits = /Saving/.test(yes().textContent); net.on("agree_to_time", LOST); R.lostAnswer = await h.until(() => /Can’t reach the server/.test(text("#toasts"))) && /Yes, that works/.test(yes().textContent);
      net.on("agree_to_time", () => { m2.more.riders[1].time_ok = m2.more.departs_at; return null; }); yes().click(); R.goes = await h.until(() => !card()) && /Good\. Aman sees that it works for you\./.test(text("#toasts")); const q = asks(net, "agree_to_time").pop().detail; R.whichTime = q.p_pool === id(1) && q.p_time === m2.more.departs_at;
      await T.liveRefresh(); T.go("explore"); await h.wait(50); R.staysAway = !$("[data-moved]") && /Open chat/.test(text("#homeSide .next-ride"));
    }
  };
  /* What is settled isn't new any more, in the bell, on the phone and at the server: the question once it's answered, and after leaving
     everything about that pool. What is about another pool stays. */
  L.settledNotices = {
    before(net){
      signedIn(net); const m = talk(net, null, moved()), n = (i, kind, pool) => ({id:i, kind:kind, body:"Aman K. did something.", pool_id:id(pool), read:false, created_at:iso(-0.1)}); net.on("db_features", V20);
      net.on("notifications", [n(1, "moved", 1), n(2, "plan", 1), n(3, "moved", 2)]); net.on("notifications.update", null); net.on("agree_to_time", () => { m.more.riders[1].time_ok = m.more.departs_at; return null; }); net.on("pool_members.delete", null);
    },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); const gone = [], ring = (kind, n) => ({tag:kind + "-" + id(n), data:{url:"/app.html#pool=" + id(n)}, close(){ gone.push(kind + n); }}), open = () => T.state.notifs.filter(n => !n.read).map(n => n.id).sort().join();
      const told = () => asks(net, "notifications.update").map(q => JSON.stringify(q.detail)).join(" "); T.PUSH.reg = {getNotifications:() => Promise.resolve([ring("moved", 1), ring("chat", 1), ring("moved", 2)])}; T.go("rides"); await h.until(() => !!$('#ridesList .moved [data-act="timeOk"]')); R.newAtFirst = open() === "1,2,3";
      $('#ridesList .moved [data-act="timeOk"]').click(); R.answered = await h.until(() => open() === "2,3"); await h.wait(50); R.onThePhone = gone.join() === "moved1"; R.toldTheServer = /\[1\]/.test(told()) && !/2|3/.test(told());
      ["pools", "pool_members"].forEach(net.off); T.leavePool(T.findPool(id(1))); $("#confirmLeave").click(); R.left = await h.until(() => open() === "3"); await h.wait(50); R.allOfItOnThePhone = gone.includes("chat1") && !gone.includes("moved2"); R.toldThatToo = /\[2\]/.test(told()) && !/3/.test(told());
      if (!R.toldTheServer || !R.toldThatToo) R.why = told();
    }
  };
  /* The host moves the pool in the very moment someone joins: the time their page showed goes along, and they're asked about the new one. */
  L.joinWhileMoving = {
    before(net){ signedIn(net); student(net, [theirs(1, 5)], []); net.on("db_features", V20); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting()); const p = T.findPool(id(1)), was = p.time.toISOString(), to = later(was, 60);
      net.on("pool_members.insert", () => { const now = withMe(1, 5, {departs_at:to, moves:[{at:iso(0), was:was}], riders:[rider(AMAN, "Aman K.", to), rider(ME.id, "Riya S.", was)]}); student(net, [now], [now]); net.on("db_features", V20); return null; });
      T.joinPool(p); $("#confirmJoin").click(); R.saysSo = await h.until(() => /You’re in, but the host has just changed the time/.test(text("#toasts"))); const sentIt = asks(net, "pool_members.insert"); R.whatThePageShowed = sentIt.length === 1 && sentIt[0].detail.find(o => o[0] === "insert")[1][0].time_ok === was; R.asked = T.state.view === "board" && !!$("#chatLog .moved");
    }
  };
  /* A tapped message opens its chat (app.html#chat=ID): also while a fare plan waits there, over whatever box is open, and after signing in. */
  const chatLink = n => "#chat=" + id(n), startsAt = hash => history.replaceState(null, "", location.pathname + location.search + hash);
  L.openChatLink = {
    before(net){ startsAt(chatLink(1)); signedIn(net); const mine = [withMe(1, 5, PLAN), withMe(2, 8, PLAN)]; student(net, mine, mine); },
    async run(T, R, h, net){
      const shows = n => T.state.view === "board" && T.state.boardPool === id(n) && !!$("#chatInput") && $("#chatInput").offsetParent !== null && !$("#dlg").open; R.itsChat = await h.until(() => shows(1)); R.addressClean = !/chat=/.test(location.hash);
      T.openContacts(T.findPool(id(1))); R.boxOpen = $("#dlg").open; location.hash = chatLink(2); R.overABox = await h.until(() => shows(2)); location.hash = "#pool=" + id(1); R.aPlanStillOpens = await h.until(() => T.state.boardPool === id(1) && T.state.boardTab === "split");
    }
  };
  L.openChatLinkVisitor = {
    before(net){ startsAt(chatLink(1)); visitors(net, [row(2, 9)]); net.on("signInWithOtp", {}); net.on("verifyOtp", {user:ME}); },
    async run(T, R, h, net){
      R.saysWhatFor = await h.until(() => $("#dlgSignin").open) && /to open the chat of your pool/.test(text("#siSay")); const p = withMe(1, 5); student(net, [p, theirs(2, 9)], [p]);
      typeInto("#siEmail", ME.email); $("#siEmailForm").requestSubmit(); await h.until(() => !$("#siCodeForm").hidden); typeInto("#siCode", "123456"); R.thenOpens = await h.until(() => T.state.view === "board" && T.state.boardPool === id(1) && !!$("#chatInput"));
    }
  };
  /* The phone had the app in the background, and the pool is newer than its board: the app looks once more before it says that it's gone. */
  L.openNewerPool = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      const connected = () => { const all = Object.values(T.LIVE.rt); return all.length > 0 && all.every(s => s === "SUBSCRIBED"); };   // that refreshes the board as well
      await h.until(() => cards() === 1 && !booting() && connected()); await T.liveRefresh(); const before = net.count("pools"); net.off("pools"); location.hash = "#pool=" + id(1); await h.until(() => net.waiting("pools") === 1); R.looksFirst = !$("#dlg").open;
      net.on("pools", [theirs(1, 5), theirs(2, 9)]); R.opensIt = await h.until(() => $("#dlg").open && !!$('#dlg [data-card="' + id(1) + '"]')); T.closeDialog();
      location.hash = "#pool=" + id(7); R.thenSaysSo = await h.until(() => $("#dlg").open && /isn’t open any more/.test(text("#dlgTitle"))); R.oneLookEach = net.count("pools") === before + 2;
    }
  };
  /* The service worker asks whether a chat is being read, and has the page go to the one that was tapped. What the phone still shows about a
     pool goes once its chat is on the screen, and everything on signing out. */
  L.workerAsks = {
    before(net){ signedIn(net); talk(net); net.on("signOut", {}); net.on("remove_push_subscription", null); },
    async run(T, R, h, net){
      await openChat(T, h, 1); const reads = n => { let said; T.fromWorker({data:{chat:id(n)}, ports:[{postMessage(x){ said = x; }}]}); return said; }, gone = [], ring = n => ({data:{url:"/app.html#pool=" + id(n), chat:id(n)}, close(){ gone.push(n); }});
      R.thisChat = reads(1) === true; R.notAnother = reads(2) === false && reads(9) === false; T.state.boardTab = "split"; T.redraw(); R.notItsPlan = reads(1) === false; T.go("explore"); R.notOnHome = reads(1) === false;
      T.PUSH.reg = {getNotifications:() => Promise.resolve([ring(1), ring(2)])}; T.state.boardTab = "chat"; T.go("board"); await h.wait(50); R.itsOwnGo = gone.length > 0 && gone.every(n => n === 1); T.fromWorker({data:{go:"#chat=" + id(2)}, ports:[]}); R.goesThere = await h.until(() => T.state.view === "board" && T.state.boardPool === id(2));
      gone.length = 0; T.PUSH.sub = {endpoint:"https://push.example/1", unsubscribe:() => Promise.resolve(true)}; visitors(net, [row(2, 9)]); await T.liveSignOut(); R.allGoOnSigningOut = gone.includes(1) && gone.includes(2);
    }
  };
  /* The switch for messages stands there only while this phone has notifications on, and only once the server can ring for them. */
  L.chatSwitchSaves = {
    before(net){ Object.defineProperty(window, "Notification", {value:{permission:"granted"}, configurable:true}); signedIn(net); student(net, [theirs(2, 9)], []); net.on("profile_private", {email:ME.email, gender:"other", phone:"+91 90000 00000", share_default:false, push_messages:false}); net.on("db_features", Object.assign({}, V20, {chatPush:false})); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !booting() && !!T.LIVE.features); T.go("profile"); await h.wait(50); const box = () => $("#prChats"); R.notWhileOff = !box(); T.PUSH.sub = {endpoint:"https://push.example/1"}; T.redraw(); R.notBeforeTheServerCan = !box() && !!$("#pushTest");
      T.LIVE.features = V20; T.redraw(); R.asSaved = !!box() && !box().checked; net.on("profile_private.update", LOST); box().click(); R.goesBack = await h.until(() => /Can’t reach the server/.test(text("#toasts"))) && !box().checked; net.on("profile_private.update", null); box().click();
      R.saves = await h.until(() => /tells you when a co-rider writes/.test(text("#toasts"))) && box().checked && asks(net, "profile_private.update").every(q => JSON.stringify(q.detail.find(o => o[0] === "update")[1][0]) === '{"push_messages":true}');
    }
  };
  /* What the notices of a move say in one line, and when they say nothing because the page shows it already. */
  L.movedNews = {
    before(net){ signedIn(net); const mine = [withMe(1, 5, moved()), withMe(2, 30)]; student(net, mine, mine); net.on("db_features", V20); net.on("notifications.update", null); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride") && !booting()); const way = "Bidholi campus → ISBT Dehradun", list = [], comes = async (kind, body, pool) => { $("#news").textContent = ""; list.unshift({id:list.length + 1, kind:kind, body:body, pool_id:id(pool), read:false, created_at:iso(0)}); net.on("notifications", list.slice()); await T.liveRefresh(); await h.still(); return all("#news .toast").map(t => t.firstChild.textContent).join("|"); };
      const NEW = "Aman K. moved the pool " + way + " to 5:15 pm (Thu 24 Dec). It was 4:30 pm. Does that still work for you?"; R.notOverTheTicket = await comes("moved", NEW, 1) === ""; T.go("find"); await h.still(); R.moved = await comes("moved", NEW, 1) === "Aman K. moved your pool to 5:15 pm."; R.whole = T.state.notifs[0].text === NEW;
      R.otherDay = await comes("moved", "Aman K. moved the pool " + way + " to 12:35 am (Fri 25 Dec). It was 11:50 pm (Thu 24 Dec). Does that still work for you?", 1) === "Aman K. moved your pool to 12:35 am, Fri 25 Dec.";
      R.allSaidYes = await comes("agreed", "Everyone in your pool " + way + " (Thu 24 Dec, 05:15 PM) is fine with the new time.", 2) === "Everyone in your pool is fine with the new time."; R.oneSaidYes = await comes("agreed", "Dev P. in your pool " + way + " (Thu 24 Dec, 05:15 PM) is fine with the new time.", 2) === "Dev P. is fine with the new time.";
      const SOON = "Your pool to ISBT Dehradun leaves at 4:30 pm from Bidholi campus, with Riya, Dev and Noor."; R.reminder = await comes("reminder", SOON, 1) === "Your pool to ISBT Dehradun leaves at 4:30 pm."; T.go("explore"); await h.still(); R.notOverItsTicket = await comes("reminder", SOON, 1) === "";
      T.state.boardPool = id(1); T.go("board"); await h.still(); R.notOverTheQuestion = await comes("moved", NEW, 1) === "" && !!$("#chatLog .moved"); R.clock = !!$("#bellBtn") && T.state.notifs.length === list.length;
    }
  };

  /* ---------- without signal (v59) ---------- */
  /* The phone knows that it has no internet, and nothing gets through. */
  const noSignal = (net, off) => { net.dead = off; Object.defineProperty(navigator, "onLine", {value:!off, configurable:true}); if (window.__ts) window.dispatchEvent(new Event(off ? "offline" : "online")); };
  const tokenOf = who => localStorage.setItem("sb-test-auth-token", JSON.stringify({user:who})), inBrowser = k => { try { return JSON.parse(localStorage.getItem(k)); } catch(e){ return "damaged"; } };
  const wrote = (n, who, words, h) => ({id:n, user_id:who, body:words, created_at:iso(h)}), PHONE = "+91 98765 43210";
  /* My ride with Aman as the phone kept it an hour ago (keepRide, 425; the check savedKeeps compares the two), and the two pools on that board. */
  const rideKept = (h, more, top) => { const mine = withMe(1, h, Object.assign({from_address:"UPES Bidholi, main gate", note:"White Dzire, I have the front seat", messages:[wrote(11, AMAN, "I’m at the shop by the gate", -2)]}, more));
    return Object.assign({v:1, uid:ME.id, at:Date.now() - 3600000, me:{name:"Riya S.", campus:"bidholi", gender:"other", phone:"+91 90000 00000", emergency:{name:"Meera", phone:"+91 90000 00009"}}, blocked:[], got:{pools:[theirs(2, 9)], mine:[mine], names:{[AMAN]:"Aman K.", [ME.id]:"Riya S."}},
      numbers:{[id(1)]:{at:Date.now() - 3600000, who:AMAN + ",me", sharing:true, rows:[{id:AMAN, phone:PHONE, shares:true}]}}}, top); };
  const saves = (net, kept) => { signedIn(net); tokenOf(ME); localStorage.setItem("ts-saved", JSON.stringify(kept)); };
  const onPage = () => Array.from(document.body.children).filter(e => e.tagName !== "SCRIPT").map(e => e.textContent + Array.from(e.querySelectorAll("input, textarea")).map(i => i.value).join(" ")).join(" ");
  const ticket = () => text("#homeSide .next-ride"), kinds = x => x === null ? "null" : Array.isArray(x) ? "[" + (x.length ? kinds(x[0]) : "") + "]" : typeof x === "object" ? "{" + Object.keys(x).sort().map(k => k + ":" + kinds(x[k])).join() + "}" : typeof x;

  /* No internet when the app opens: the ride, its chat and the numbers are there at once, and the page says from when they are. What
     the student writes goes out once there's a connection, and then the board takes over. */
  L.savedOpens = {
    before(net){ noSignal(net, true); net.library = ["/lib/missing.js", "/lib/missing.js?2"]; saves(net, rideKept(5)); },
    async run(T, R, h, net){
      window.__same = true; R.atOnce = await h.until(() => !!$("#homeSide .next-ride"), 3000) && cards() === 1 && !booting(); const at = new Date(Date.now() - 3600000), clock = (at.getHours() % 12 || 12) + ":" + String(at.getMinutes()).padStart(2, "0");
      R.saysFromWhen = note().indexOf("No connection. You see what your ") === 0 && note().indexOf(clock) > 0 && text("#homeAsOf").indexOf(clock) > 0 && !$("#homeAsOf").hidden;
      R.whereToMeet = /Pickup: UPES Bidholi, main gate/.test(ticket()) && /White Dzire/.test(ticket()) && /Aman is hosting/.test(ticket()); R.callsWithoutInternet = $("#homeSide .nr-call a").getAttribute("href") === "tel:+919876543210";
      R.nobodyCanJoin = all("#exploreGrid .btn").filter(b => /Join/.test(b.textContent)).every(b => b.getAttribute("aria-disabled") === "true" && +getComputedStyle(b).opacity < .6) && /Join/.test(text("#exploreGrid")); $('#exploreGrid [data-act="join"]').click(); R.andSaysWhy = /You can join once you’re back online/.test(text("#toasts")) && !$("#dlg").open; T.go("find"); await h.wait(50); R.searchSaysIt = text("#findSub").indexOf(clock) > 0 && !$("#findSub").hidden;
      T.go("rides"); await h.wait(50); R.inMyRides = all("#ridesList .ride").length === 1; T.go("board"); await h.wait(50); R.theChat = /I’m at the shop by the gate/.test(text("#chatLog"));
      $('#sbBar [data-act="contacts"]').click(); R.contacts = $("#dlg").open && text("#dlgBody").indexOf(PHONE) > 0 && /saved at/.test(text("#dlgBody")) && !$("#dlg .ghost"); T.closeDialog();
      $('#sbBar [data-act="safety"]').click(); R.emergency = all("#dlgBody .sos-calls a").map(a => a.getAttribute("href")).join() === "tel:112,tel:181,tel:+919000000009";
      $("#rpText").value = "He shouted at us"; $("#rpSend").click(); R.reportStays = await h.until(() => /Report not sent/.test(text("#toasts"))) && $("#dlg").open && $("#rpText").value === "He shouted at us" && !$("#rpSend").disabled; T.closeDialog();
      typeInto("#chatInput", "On my way"); $("#composer").requestSubmit(); R.itWaits = await h.until(() => !!$("#chatLog .msg.out.later")); R.keptOnThePhone = (inBrowser("ts-waiting") || {out:[]}).out.map(o => o.text).join() === "On my way";
      R.stillTrying = T.LIVE.mode === "stale" && !/Back online/.test(text("#toasts")); const now = rideKept(5).got.mine[0]; net.library[0] = "/lib/here.js"; student(net, [now, theirs(2, 9), theirs(3, 12)], [now]); let sent = null; net.on("messages.insert", q => { sent = q.detail.find(o => o[0] === "insert")[1][0]; now.messages.push(wrote(12, ME.id, sent.body, 0)); return null; }); net.on("pool_contacts", []); net.on("mark_read", null);
      noSignal(net, false); R.theBoardTakesOver = await h.until(() => T.LIVE.mode === "live" && T.pools.length === 3, 9000) && !note() && window.__same; R.goesOutOnce = await h.until(() => !!sent && !T.CHAT.out.length) && net.count("messages.insert") === 1 && sent.body === "On my way" && !!sent.ref && !localStorage.getItem("ts-waiting");
    }
  };
  /* The phone knows that it has no connection: the ride is there before anything was tried, also when nothing ever answers. */
  L.savedAtOnce = {
    before(net){ noSignal(net, true); net.library = ["/lib/never.js", "/lib/never.js?2"]; saves(net, rideKept(5)); },
    async run(T, R, h){ R.atOnce = await h.until(() => !!$("#homeSide .next-ride"), 3000) && !booting() && /^No connection\./.test(note()) && /Aman is hosting/.test(ticket()); }
  };
  /* What's kept, and when it goes: the ride with its chat and numbers, nothing that could sign anybody in, no email address; the numbers
     are asked for again when somebody joins, not every time; without a ride, and after signing out here or in another tab, nothing. */
  L.savedKeeps = {
    before(net){ signedIn(net); tokenOf(ME); },
    async run(T, R, h, net){
      const kept = () => inBrowser("ts-saved"), mine = rideKept(5).got.mine[0], contacts = [{user_id:AMAN, name:"Aman K.", phone:PHONE, shares:true}], has = (...rides) => { student(net, rides.concat(theirs(2, 9)), rides); net.on("pool_members", q => single(q) ? {share_phone:true} : rides.map(p => ({pools:p}))); };
      net.on("pool_contacts", contacts); net.on("signOut", {}); has(mine); R.kept = await h.until(() => !!kept() && !!kept().numbers[id(1)]); const k = kept(), like = rideKept(5, {cut:false}); like.me = k.me;
      R.asTheChecksHaveIt = kinds(k) === kinds(like) && JSON.stringify(k.numbers[id(1)].rows) === JSON.stringify(like.numbers[id(1)].rows) && k.numbers[id(1)].who === like.numbers[id(1)].who && k.got.mine[0].messages[0].body === mine.messages[0].body && Math.abs(k.at - Date.now()) < 9000 && k.me.phone === "+91 90000 00000";
      R.nothingToSignInWith = !/token|sb-|@/.test(localStorage.getItem("ts-saved")); const asked = net.count("pool_contacts"); await T.liveRefresh(); await h.wait(700); R.numbersNotEveryTime = asked === 1 && net.count("pool_contacts") === 1;
      const DEV = "cccccccc-0000-4000-8000-000000000003", three = Object.assign({}, mine, {members_count:3, riders:mine.riders.concat({user_id:DEV, joined_at:iso(0), who:{name:"Dev P."}})}); net.on("pool_contacts", contacts.concat({user_id:DEV, name:"Dev P.", phone:"", shares:false})); has(three); await T.liveRefresh(); R.newRiderNewNumbers = await h.until(() => (kept().numbers[id(1)] || {rows:[]}).rows.length === 2) && net.count("pool_contacts") === 2 && kept().got.names[DEV] === "Dev P.";
      student(net, [theirs(2, 9)], []); await T.liveRefresh(); R.goesWithTheRide = await h.until(() => !kept()); has(mine); await T.liveRefresh(); await h.until(() => !!kept()); localStorage.removeItem("sb-test-auth-token"); localStorage.removeItem("ts-saved"); await T.liveRefresh(); await h.wait(700); R.notAfterAnotherTabSignedOut = !kept();
      tokenOf(ME); await T.liveRefresh(); R.andAgain = await h.until(() => !!kept()); visitors(net, [row(2, 9)]); await T.liveSignOut(); await h.wait(700); R.goesOnSigningOut = !kept() && !localStorage.getItem("ts-waiting");
    }
  };
  /* A line that doesn't answer: after five seconds the ride is there, "Still connecting", and the board follows without a word. */
  L.savedSlow = {
    before(net){ performance.now = () => 4600; saves(net, rideKept(5)); },
    async run(T, R, h, net){
      R.waitsFirst = !$("#homeSide .next-ride"); R.thenTheRide = await h.until(() => !!$("#homeSide .next-ride"), 1500) && /^Still connecting\. You see what your/.test(note()) && /Saved on this/.test(ticket());
      const mine = [withMe(1, 5)]; net.on("pool_contacts", []); student(net, mine.concat(theirs(2, 9)), mine); R.board = await h.until(() => T.LIVE.mode === "live") && !note() && !/Saved on this/.test(ticket()) && !/Back online/.test(text("#toasts"));
    }
  };
  /* The saved ride is thrown away when it's over, belongs to somebody else or can't be read. */
  L.savedThrownAway = {
    before(net){ noSignal(net, true); saves(net, rideKept(-2.1)); },
    async run(T, R, h, net){
      R.saysCantConnect = await h.until(() => /Can’t connect right now/.test(text("#exploreGrid"))) && !$("#homeSide .next-ride") && !localStorage.getItem("ts-saved") && !T.me;
      const good = k => { localStorage.setItem("ts-saved", typeof k === "string" ? k : JSON.stringify(k)); const got = !!T.savedRide(); return got === !!localStorage.getItem("ts-saved") && got; };
      R.goodOne = good(rideKept(5)) && good(rideKept(-1.9)); R.over = !good(rideKept(-2.1)); R.nobodyJoined = !good(rideKept(-0.1, {riders:[{user_id:ME.id, joined_at:iso(-8)}]})); R.somebodyElses = !good(rideKept(5, {}, {uid:AMAN})); R.newerApp = !good(rideKept(5, {}, {v:2})); R.damaged = !good('{"v":1,') && !good("[]") && !good('{"v":1}');
      localStorage.removeItem("sb-test-auth-token"); R.signedOut = !good(rideKept(5));
    }
  };
  /* The ride is on the page, and then it turns out that the sign-in is over: nothing of the student stays. */
  L.savedSignInOver = {
    before(net){ noSignal(net, true); saves(net, rideKept(5)); },
    async run(T, R, h, net){
      R.rideFirst = await h.until(() => /Aman is hosting/.test(ticket())); net.session = null; visitors(net, [row(2, 9)]); noSignal(net, false);
      R.asAVisitor = await h.until(() => T.LIVE.mode === "live" && cards() === 1, 6000) && !T.me && !$("#homeSide .next-ride") && !!$("#signInTop"); R.nothingStays = !/Aman|Riya|98765/.test(onPage()) && !localStorage.getItem("ts-saved") && !T.savedNumber({id:id(1), time:new Date(Date.now() + 9e6)}, AMAN);
    }
  };
  /* Signing out without a connection: nothing of the student stays on the page or in the browser, and the page doesn't claim to show an old board. */
  L.savedSignOut = {
    before(net){ noSignal(net, true); saves(net, rideKept(5)); },
    async run(T, R, h, net){
      await h.until(() => !!$("#homeSide .next-ride")); T.sendMsg(T.findPool(id(1)), "Wait for me"); await h.until(() => !!localStorage.getItem("ts-waiting")); net.session = null; await T.liveSignOut(); await h.wait(60); const tries = net.count("messages.insert");
      R.gone = !T.me && !/Aman|Riya|98765/.test(onPage()) && !["ts-saved", "ts-waiting", "ts-ride", "sb-test-auth-token"].some(k => localStorage.getItem(k)); R.cantConnect = /Can’t connect right now/.test(text("#exploreGrid")) && /^Can’t reach the Travel Saathi server/.test(note()); R.signInAgain = !!$("#signInTop");
      visitors(net, [row(2, 9)]); noSignal(net, false); R.visitorsBoard = await h.until(() => T.LIVE.mode === "live" && cards() === 1, 6000) && !T.me && net.count("messages.insert") === tries;
    }
  };
  /* "Sign out" was tapped and the app closed at once, still without a connection: the next time it opens, all of it goes. */
  L.savedLeaving = {
    before(net){ noSignal(net, true); saves(net, rideKept(5)); localStorage.setItem("ts-leaving", "1"); localStorage.setItem("ts-waiting", JSON.stringify({uid:ME.id, out:[{pool:id(1), text:"Two bags", at:Date.now() - 600000, after:0, ref:"r-1", no:false}]})); },
    async run(T, R, h){
      R.cantConnect = await h.until(() => /Can’t connect right now/.test(text("#exploreGrid"))) && !T.me; R.nothingOnThePage = !/Aman|Riya|98765|Two bags/.test(onPage()); const left = ["ts-saved", "ts-waiting", "ts-leaving", "sb-test-auth-token"].filter(k => localStorage.getItem(k)); R.nothingKept = !left.length; if (left.length) R.left = left.join();
    }
  };
  /* A tapped notification without a connection opens the chat of the saved ride. A link to another pool waits, instead of saying that it's gone. */
  L.savedLink = {
    before(net){ noSignal(net, true); saves(net, rideKept(5)); startsAt(chatLink(1)); },
    async run(T, R, h, net){
      R.opensTheChat = await h.until(() => T.state.view === "board" && /I’m at the shop by the gate/.test(text("#chatLog"))) && !$("#dlg").open; location.hash = "#pool=" + id(2); await h.wait(200); R.notAnOldCard = !$("#dlg").open && T.sharedPool === id(2); location.hash = "#pool=" + id(3); await h.wait(300); R.anotherOneWaits = !$("#dlg").open && T.sharedPool === id(3);
      const mine = [withMe(1, 5)]; net.on("pool_contacts", []); student(net, mine.concat(theirs(3, 12)), mine); noSignal(net, false); R.andOpensLater = await h.until(() => $("#dlg").open && !!$("#dlg .pcard"), 6000);
    }
  };
  /* The phone loses the connection while the app is open: said after a moment, and not at all when it was only for a moment. "Try again" keeps
     the ride on the page. What waited when the app was closed, in this tab or another one, goes out as well. */
  L.signalLost = {
    before(net){ signedIn(net); tokenOf(ME); const mine = [withMe(1, 0.5)]; student(net, mine.concat(theirs(2, 9)), mine); net.on("pool_contacts", []); net.on("mark_read", null); localStorage.setItem("ts-waiting", JSON.stringify({uid:ME.id, out:[{pool:id(1), text:"Two bags", at:Date.now() - 600000, after:0, ref:"r-1", no:false}, {pool:id(1), text:"Old news", at:Date.now() - 90000000, after:0, ref:"r-2", no:false}]})); },
    async run(T, R, h, net){
      const sent = []; await h.until(() => !!$("#homeSide .next-ride") && !booting()); const real = net.count("messages.insert"); net.on("messages.insert", q => { sent.push(q.detail.find(o => o[0] === "insert")[1][0]); return null; }); R.whatWaitedGoesOut = await h.until(() => sent.length === 1, 6000) && sent[0].body === "Two bags" && sent[0].ref === "r-1" && real <= 1; await h.until(() => !localStorage.getItem("ts-waiting")); R.andIsForgotten = !localStorage.getItem("ts-waiting");
      const inSight = () => $("#netNote").getBoundingClientRect().top >= $("header").getBoundingClientRect().bottom - 1; noSignal(net, true); await h.wait(300); const early = note(); noSignal(net, false); await h.wait(2600); R.onlyAMoment = !early && !note(); scrollTo(0, 30); await h.still(); noSignal(net, true); R.saysSo = await h.until(() => /^No connection\. You see what your/.test(note()), 4000) && /Saved on this/.test(ticket()); R.inSight = await h.until(inSight);
      R.imHereWaits = !!$('#homeSide [data-act="imHere"]'); $('#homeSide [data-act="imHere"]').click(); R.andSaysSo = await h.until(() => /goes out by itself once you’re online/.test(ticket())); T.retry(); await h.wait(50); R.tryAgainKeepsIt = !!$("#homeSide .next-ride") && !!note();
      localStorage.setItem("ts-waiting", JSON.stringify({uid:ME.id, out:inBrowser("ts-waiting").out.concat({pool:id(1), text:"From another tab", at:Date.now(), after:0, ref:"r-9", no:false})})); T.sendMsg(T.findPool(id(1)), "And one more"); await h.wait(60); R.leavesTheOtherTabAlone = inBrowser("ts-waiting").out.map(o => o.ref).includes("r-9") && inBrowser("ts-waiting").out.length === 3;
      noSignal(net, false); R.back = await h.until(() => T.LIVE.mode === "live" && !note()) && /Back online/.test(text("#toasts")); R.hereGoesOut = await h.until(() => sent.some(m => /pickup point/.test(m.body)), 6000);
    }
  };

  /* A phone without signal may not have the picture of ARIS (v60): the words get its room, nobody sees a broken icon, and it comes back with the
     signal, in the same place. */
  L.arisGone = {
    before(net){ net.dead = true; },
    async run(T, R, h, net){
      await h.until(() => T.LIVE.mode === "down"); T.go("rides"); const at = s => $("#ridesBody .empty-state " + s), place = s => at(s).getBoundingClientRect(), seen = i => i.getClientRects().length > 0;
      await h.until(() => at("img") && at("img").naturalWidth); await h.font(); await h.still(); const img = at("img"), before = place("p").width;
      img.src = "aris-gone.webp"; R.noBrokenIcon = await h.until(() => img.complete && !img.naturalWidth && !seen(img)); R.wordsGetItsRoom = place("p").width > before + 60 && place("h2").left === place("p").left && place("h2").width === place("p").width;
      img.setAttribute("src", "aris-pointing.webp"); await h.wait(100); R.waitsForSignal = !seen(img);
      net.dead = false; visitors(net, [row(1, 5)]); $("#exploreGrid [data-act=retry]").click(); const back = await h.until(() => T.LIVE.mode === "live" && seen(img) && img.naturalWidth > 0, 6000); await h.still(); R.comesBack = back && img === at("img") && place("p").width === before;
      if (!R.comesBack) R.saw = [T.LIVE.mode, img.hidden, img.naturalWidth, img.src, img.isConnected, img === at("img"), place("p").width, before].join(" ");
      at("[data-act=signin]").click(); const hello = $(".si-aris img"); await h.until(() => seen(hello)); hello.src = "aris-gone.webp"; R.signInToo = await h.until(() => !seen(hello));
    }
  };

  /* ---------- how many students are waiting for a trip (v61) ---------- */
  const WAITS = "students_waiting", SPOT = {bidholi:{name:"Bidholi campus", addr:"", lat:30.4160, lng:77.9680}, isbt:{name:"ISBT Dehradun", addr:"", lat:30.2880, lng:77.9990}, airport:{name:"Jolly Grant Airport", addr:"", lat:30.1897, lng:78.1806}};
  const trip = (T, to, from) => { T.startForm.from = Object.assign({}, SPOT[from || "bidholi"]); T.startForm.to = to ? Object.assign({}, SPOT[to]) : null; T.renderView(); };
  const evening = new Date(Date.now() + 2 * 86400000); evening.setHours(18, 10, 0, 0);
  const onStart = async (T, h) => { T.go("start"); await h.until(() => T.state.view === "start" && !!$("#sDate").value); typeInto("#sDate", evening.getFullYear() + "-" + two(evening.getMonth() + 1) + "-" + two(evening.getDate())); typeInto("#sTime", "18:10"); };
  const waitNote = () => text("#sWait"), pale = () => !!waitNote() && $("#sWait").classList.contains("old"), give = (q, n) => { q.done = true; q.yes(n); };
  const waitsFor = (net, gender) => { signedIn(net); student(net, [theirs(2, 9)], [], gender); net.on("db_features", {version:21, waiting:true}); }, ready = (T, h) => h.until(() => cards() === 1 && !!T.LIVE.features && !!T.me);
  /* Whoever starts a pool sees how many students are waiting for that trip: asked once it's complete, and again when it becomes another one. The answer
     for an earlier trip counts no more, however late it comes. Nobody waiting, or no answer: nothing shows. */
  L.waitingCounts = {
    before(net){ waitsFor(net); },
    async run(T, R, h, net){
      const n = () => net.count(WAITS), last = () => asks(net, WAITS).pop(); await ready(T, h); await onStart(T, h); trip(T, null); await h.wait(400); R.notBeforeItsComplete = !n();
      trip(T, "isbt"); R.asks = await h.until(() => n() === 1) && JSON.stringify(last().detail) === JSON.stringify({p_from_lat:30.416, p_from_lng:77.968, p_to_lat:30.288, p_to_lng:77.999, p_at:evening.toISOString(), p_women:false}); R.nothingYet = !waitNote();
      net.on(WAITS, 6); R.saysHowMany = await h.until(() => /^6 students are waiting for this trip/.test(waitNote())) && /They get a notice the moment you publish\.$/.test(waitNote()) && !pale(); net.off(WAITS);
      typeInto("#sTime", "18:40"); typeInto("#sNote", "At the gate"); await h.wait(400); R.sameTripOnce = n() === 1; typeInto("#sTime", "09:00"); R.oldOnePaler = await h.until(() => n() === 2) && /^6/.test(waitNote()) && pale(); const morning = last();
      typeInto("#sTime", "18:10"); await h.until(() => n() === 3); give(last(), 7); await h.until(() => /^7 students are/.test(waitNote())); give(morning, 2); await h.wait(60); R.lateAnswerIgnored = /^7 students are/.test(waitNote()) && !pale();
      net.on(WAITS, 1); trip(T, "airport"); R.one = await h.until(() => /^1 student is waiting for this trip/.test(waitNote())); net.on(WAITS, 0); trip(T, "bidholi", "airport"); R.nobody = await h.until(() => !waitNote());
      net.on(WAITS, 4); trip(T, "isbt"); await h.until(() => /^4/.test(waitNote())); net.on(WAITS, () => { throw new Error("no"); }); trip(T, "airport"); R.noAnswer = await h.until(() => !waitNote()) && !text("#toasts") && $("#startErr").hidden;
    }
  };
  /* A slow line: the number of the trip before goes after three seconds, and the answer still counts when it comes. With the refreshes of the board the
     number is asked for again; it stays meanwhile, also when that fails. */
  L.waitingSlow = {
    before(net){ waitsFor(net); net.on(WAITS, 6); },
    async run(T, R, h, net){
      const n = () => net.count(WAITS); await ready(T, h); await onStart(T, h); trip(T, "isbt"); await h.until(() => /^6/.test(waitNote())); const was = n(); net.off(WAITS);
      trip(T, "airport"); const at = Date.now(); await h.until(() => n() === was + 1); R.paler = pale(); R.goesAfterAWhile = await h.until(() => !waitNote(), 6000) && Date.now() - at > 2500; net.on(WAITS, 2); R.countsWhenItComes = await h.until(() => /^2 students are/.test(waitNote())); net.off(WAITS);
      T.redraw(); await h.wait(400); R.notAtOnce = n() === was + 1; const real = Date.now; Date.now = () => real() + 41000; T.redraw(); R.asksAgain = await h.until(() => n() === was + 2) && /^2 students are/.test(waitNote()) && !pale();
      net.on(WAITS, () => { throw new Error("no"); }); await h.wait(60); R.failureLeavesIt = /^2 students are/.test(waitNote()) && !pale(); Date.now = real;
    }
  };
  /* The page opens at a form that was kept, and the database says only later what it can: the number is asked for then. */
  L.waitingAtOpening = {
    before(net){ waitsFor(net); net.off("db_features"); net.on(WAITS, 3); wasPosting(goesAt); sessionStorage.removeItem("ts-post"); startsAt("#start"); },
    async run(T, R, h, net){
      R.opensThere = await h.until(() => T.state.view === "start" && !!T.startForm.to && !!T.me && !booting()); await h.wait(400); R.notBefore = !net.count(WAITS); net.on("db_features", {version:21, waiting:true}); R.thenAsks = await h.until(() => /^3 students are waiting/.test(waitNote()), 6000);
    }
  };
  /* A women-only pool: how many women. Signing out, also on another page, takes the number along, and an answer that comes later is for nobody. */
  L.waitingWomen = {
    before(net){ waitsFor(net, "woman"); net.on(WAITS, q => q.detail.p_women ? 2 : 6); },
    async run(T, R, h, net){
      await ready(T, h); await onStart(T, h); trip(T, "isbt"); R.everybody = await h.until(() => /^6 students are/.test(waitNote())); $("#sWomen").click(); R.onlyWomen = await h.until(() => /^2 women are waiting for this trip/.test(waitNote()));
      net.on(WAITS, 1); trip(T, "airport"); R.one = await h.until(() => /^1 woman is waiting for this trip/.test(waitNote())); net.off(WAITS); const was = net.count(WAITS); trip(T, "isbt"); await h.until(() => net.count(WAITS) > was); const late = asks(net, WAITS).pop(); T.go("rides"); await h.wait(50); R.staysMeanwhile = !!waitNote();
      net.on("signOut", {}); visitors(net, [row(2, 9)]); await T.liveSignOut(); R.goesAlong = !waitNote(); give(late, 9); await h.wait(60); R.lateForNobody = !waitNote();
      const asked = net.count(WAITS); await onStart(T, h); trip(T, "isbt"); await h.wait(400); R.notForVisitors = !T.me && net.count(WAITS) === asked && !waitNote();
    }
  };
  /* Without database update 21 nothing is asked and nothing promised. Without a connection a new trip shows no number, and gets it once the line is back. */
  L.waitingOlderDatabase = {
    before(net){ waitsFor(net); net.on("db_features", {version:20}); net.on(WAITS, 6); },
    async run(T, R, h, net){
      const box = async () => { T.go("find"); $('[data-view="find"] [data-act="notify"]').click(); await h.until(() => $("#dlg").open); const words = text("#dlgBody .hint"); T.closeDialog(); return words; };
      await ready(T, h); await onStart(T, h); trip(T, "isbt"); await h.wait(400); R.notAsked = !net.count(WAITS) && !waitNote(); R.notPromised = !/waiting/.test(await box());
      T.LIVE.features = {version:21, waiting:true}; R.saidWhereItsSet = /Whoever starts one sees how many students are waiting, never who\.$/.test(await box());
      noSignal(net, true); await h.until(() => !!note(), 4000); T.go("start"); trip(T, "airport"); await h.wait(400); R.notWithoutALine = !net.count(WAITS) && !waitNote(); noSignal(net, false); R.onceItsBack = await h.until(() => /^6 students are/.test(waitNote()), 6000);
    }
  };

  /* ---------- your data (v62, database update 22) ---------- */
  const V22 = {version:22, safety:true, blocks:true, thanks:true, yourData:true}, DEV = "cccccccc-0000-4000-8000-000000000003", WENT = "dddddddd-0000-4000-8000-000000000004", WENT2 = "eeeeeeee-0000-4000-8000-000000000005";
  /* What a download would have saved, without saving anything. */
  const fileKept = () => { const got = {n:0}, click = HTMLAnchorElement.prototype.click; URL.createObjectURL = b => { got.blob = b; got.n++; return "blob:none"; }; HTMLAnchorElement.prototype.click = function(){ if (this.download) got.name = this.download; else click.call(this); }; return got; };
  const card = s => $("#pfData " + (s || ".pf-data")), toProfile = async (T, h) => { await h.until(() => cards() >= 1 && !!T.me && !booting()); T.go("profile"); return h.until(() => !!card()); };
  /* What my_data() answered in the database lab for a student with a bit of everything (previews/local-tools/lab/sample_data.js), and a name with a sign in it. */
  const MY_DATA = {at:"2026-12-24T20:18:01.006+00:00", suspended:null, genders:["2026-12-12T08:00:00+00:00"], profile:{name:"Riya <S>", adult:true, chats:false, email:"riya.s@stu.upes.ac.in", joins:true, phone:"+91 90000 00000", share:false, since:"2026-09-01T10:00:00+00:00", alerts:true, campus:"bidholi", gender:"woman", reminders:true, emergencyName:"Mom", emergencyPhone:"+91 90000 00009"},
    signs:[{used:"2026-12-24T20:18:00+00:00", since:"2026-12-20T20:18:00+00:00", address:"203.0.113.7", browser:"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"}, {used:null, since:"2026-12-21T20:18:00+00:00", address:null, browser:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"}],
    phones:[{since:"2026-12-24T20:18:01+00:00", through:"fcm.googleapis.com"}], pools:[{at:"2026-12-26T12:18:00+00:00", from:"Bidholi campus", to:"ISBT Dehradun", cab:"suv", bags:"one", fare:900, host:true, left:null, note:"One <b>blue</b> suitcase", trip:"12055", seats:6, share:true, stops:["Clock Tower"], women:true, joined:"2026-12-24T20:18:00+00:00", posted:"2026-12-24T20:18:00+00:00", cancelled:false, toAddress:"ISBT Dehradun", fromAddress:"UPES Bidholi, Gate 2"},
      {at:"2026-12-26T00:18:00+00:00", from:"Bidholi campus", to:"Railway station", host:false, left:"2026-12-24T21:18:00+00:00", share:null, joined:"2026-12-24T20:18:00+00:00", cancelled:false}, {at:"2026-12-23T18:18:00+00:00", from:"Kandoli campus", to:"ISBT Dehradun", host:false, left:null, share:false, joined:"2026-12-24T20:18:00+00:00", cancelled:true}],
    messages:[{at:"2026-12-24T20:18:00+00:00", to:"ISBT Dehradun", ride:"2026-12-26T12:18:00+00:00", text:"<img src=x onerror=alert(1)> & waiting"}], plans:[{to:"ISBT Dehradun", mine:false, ride:"2026-12-26T00:18:00+00:00", share:300, total:900, agreed:true}], rides:[{at:"2026-12-23T18:18:00+00:00", from:"Bidholi campus", to:"ISBT Dehradun", cab:"suv", fare:null, host:false, women:false, riders:3}, {at:"2026-12-03T18:18:00+00:00", from:"Bidholi campus", to:"ISBT Dehradun", cab:"auto", fare:1200, host:true, women:false, riders:1}],
    thanked:[{ride:"2026-12-23T18:18:00+00:00", kinds:["on_time", "friendly"]}], thanks:[{ride:"2026-12-23T18:18:00+00:00", kinds:[]}], alerts:[{from:"Bidholi campus", to:"ISBT Dehradun", day:"2026-12-27", set:"2026-12-24T20:18:00+00:00", slot:"evening", until:"2026-12-27T18:30:00+00:00"}], notices:[{at:"2026-12-24T20:18:00+00:00", text:"Meher D. joined your pool."}], blocks:[{name:"Dev P.", since:"2026-12-24T20:18:00+00:00"}], reports:[{at:"2026-12-24T20:18:00+00:00", reason:"Didn’t show up", details:"He came an hour late"}]};
  /* "Download my data": one page that says everything the database answered, in plain words, with nothing in it that runs or comes from outside. */
  L.yourDataLive = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); net.on("db_features", Object.assign({moveEmails:true}, V22)); },
    async run(T, R, h, net){
      const got = fileKept(); R.cardThere = await toProfile(T, h); R.cardFirst = $("#pfApp").nextElementSibling === $("#pfData") && all("#pfData button").map(b => b.textContent).join() === "Download my data,Delete my account";
      card("#dataGet").click(); await h.wait(30); R.saysWhatItDoes = /^Collecting/.test(text("#dataGet")) && card("#dataGet").disabled && card("#dataDelete").disabled && net.count("my_data") === 1; await T.liveRefresh(); T.redraw(); R.alsoAfterARefresh = /^Collecting/.test(text("#dataGet"));
      net.on("my_data", MY_DATA); R.fileComes = await h.until(() => !!got.blob) && /^travel-saathi-my-data-\d{4}-\d\d-\d\d\.html$/.test(got.name) && /text\/html/.test(got.blob.type); R.buttonsBack = await h.until(() => !card("#dataGet").disabled && text("#dataGet") === "Download my data"); R.says = await h.until(() => /Saved in your downloads/.test(text("#toasts")));
      const html = await got.blob.text(), page = new DOMParser().parseFromString(html, "text/html"), words = page.body.textContent.replace(/\s+/g, " "), missing = ["Riya <S>", "riya.s@stu.upes.ac.in", "Woman", "+91 90000 00000", "Mom, +91 90000 00009", "1 Sept 2026", "12 Dec 2026", "Bidholi campus → ISBT Dehradun", "You started this pool on", "Your number was shared", "SUV, 6 seats, ₹900 in total, 1 bag each, women only, stops: Clock Tower, train or flight 12055",
        "Pickup: UPES Bidholi, Gate 2", "“One <b>blue</b> suitcase”", "Bidholi campus → Railway station", "and left on", "It was cancelled.", "“<img src=x onerror=alert(1)> & waiting”", "Total ₹900, your share ₹300. You agreed to it.", "SUV, 3 riders, you joined", "Auto, nobody joined, ₹1,200 in total, you hosted", "On time, Friendly", "For 27 Dec 2026, evening", "Meher D. joined your pool.", "Dev P.", "Didn’t show up", "“He came an hour late”",
        "Chrome on Android", "Safari on an iPhone", "Internet address 203.0.113.7", "Through Google", "Email me when someone joins my pool", "and when one is cancelled or moved", "a report about you, or who has blocked you"].filter(w => words.indexOf(w) < 0);
      R.everythingInIt = !missing.length; if (missing.length) R.missing = missing.join(" / "); R.nothingUnread = !/undefined|null|NaN|\[object/.test(words); R.nothingRuns = !page.querySelector("img, script, iframe, link, b b, li b b") && !/ on\w+="/.test(html) && !/src=|url\(|@import/.test(html.replace(/&lt;.*?&gt;/g, ""));
      R.settingsRight = Array.from(page.querySelectorAll("dl div")).filter(d => /ring on my phone|Share my number/.test(d.textContent)).every(d => /Off$/.test(d.textContent)) && /matching poolsOn/.test(words);
      got.blob = null; net.on("my_data", LOST); $("#toasts").textContent = ""; card("#dataGet").click(); R.saysWhenItFails = await h.until(() => /Your data didn’t load/.test(text("#toasts"))) && !got.blob && !card("#dataGet").disabled; net.on("my_data", null); $("#toasts").textContent = ""; card("#dataGet").click(); R.alsoWhenItsEmpty = await h.until(() => /Your data didn’t load/.test(text("#toasts"))) && !got.blob;
      noSignal(net, true); R.restsWithoutALine = await h.until(() => card("#dataGet").getAttribute("aria-disabled") === "true" && card("#dataDelete").getAttribute("aria-disabled") === "true", 4000); const n = net.count("my_data"); card("#dataGet").click(); card("#dataDelete").click(); await h.wait(50); R.saysWhy = /back online/.test(text("#toasts")) && net.count("my_data") === n && !$("#dlg").open;
    }
  };
  /* On an iPhone the student says where the file goes, and only a tap of its own may ask that. */
  L.yourDataIphone = {
    before(net){ Object.defineProperty(navigator, "userAgent", {value:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1", configurable:true}); signedIn(net); student(net, [theirs(2, 9)], []); net.on("db_features", V22); net.on("my_data", MY_DATA); },
    async run(T, R, h){
      const got = fileKept(), shared = []; let end = null; navigator.canShare = x => !!x.files; navigator.share = x => { shared.push(x.files[0]); return new Promise((yes, no) => { end = {yes, no}; }); };
      await toProfile(T, h); card("#dataGet").click(); R.boxComes = await h.until(() => $("#dlg").open && /Your data is ready/.test(text("#dlgTitle"))); R.waitsForATap = !shared.length && !got.n; $("#dataSave").click(); R.givesTheFile = shared.length === 1 && /^travel-saathi-my-data-.*\.html$/.test(shared[0].name) && shared[0].size > 2000;
      end.no(Object.assign(new Error("closed"), {name:"AbortError"})); await h.wait(30); R.staysWhenClosed = $("#dlg").open && !got.n; $("#dataSave").click(); end.yes(); R.goesWhenSaved = await h.until(() => !$("#dlg").open) && !got.n;
      card("#dataGet").click(); await h.until(() => $("#dlg").open); $("#dataSave").click(); end.no(Object.assign(new Error("not allowed"), {name:"NotAllowedError"})); R.elseADownload = await h.until(() => got.n === 1 && !$("#dlg").open);
    }
  };
  /* Deleting the account: the database's answer decides. Then this browser forgets the student for good, and nobody is asked to finish signing up. */
  L.accountDeleted = {
    before(net){ signedIn(net); const mine = [withMe(1, 5), withMe(3, 7, {host_id:ME.id, host:{name:"Riya S."}, members_count:2})]; student(net, mine, mine); net.on("db_features", V22); ["ts-read-" + ME.id, "ts-phone-ask-" + ME.id].forEach(k => localStorage.setItem(k, "{}")); localStorage.setItem("ts-look", "classic"); localStorage.setItem("ts-look-told", "1"); localStorage.setItem("ts-theme", "dark"); },
    async run(T, R, h, net){
      const GO = "delete_my_account", say = w => { $("#delWord").value = w; $("#delForm").requestSubmit(); }, about = () => Object.keys(localStorage).filter(k => k.indexOf(ME.id) >= 0 || /^sb-/.test(k) || /^ts-(docs|look|look-told|saved|ride|waiting|leaving)$/.test(k)).join();
      await toProfile(T, h); R.sample = !!localStorage.getItem("ts-read-" + ME.id); card("#dataDelete").click(); const goes = all("#dlgBody .goes li").map(e => e.textContent); R.saysWhatGoes = goes.length === 4 && goes[1] === "The pool you host is cancelled, and its riders get a notice" && goes[2] === "Your seat in another pool becomes free"; if (!R.saysWhatGoes) R.saw = goes.join(" / ");
      say("yes"); R.wrongWord = /Type the word DELETE/.test(text("#delWord-error")) && !net.count(GO); say(" delete "); await h.wait(30); const b = $('#delForm button[type="submit"]'); R.saysDeleting = /^Deleting/.test(b.textContent) && b.disabled && net.count(GO) === 1;
      net.on(GO, fault("P0001", "You’re on a ride with others right now. You can delete your account from 9:30 pm.")); R.saysWhyNot = await h.until(() => boxError() === "You’re on a ride with others right now. You can delete your account from 9:30 pm.") && !b.disabled && !!T.me; net.on(GO, LOST); say("DELETE"); R.lostAnswer = await h.until(() => /connection|reach/i.test(boxError())) && !b.disabled && !!T.me;
      net.on(GO, null); net.on("signOut", {}); net.on("profiles", q => single(q) ? null : []); visitors(net, [row(2, 9)]); say("DELETE"); R.signedOut = await h.until(() => !T.me && !T.LIVE.uid && !!$("#signInTop")) && T.state.view === "explore" && !$("#dlg").open; R.saysSo = await h.until(() => text("#toasts").indexOf("Your account is deleted. Safe travels!") >= 0) && !/Signed out/.test(text("#toasts"));
      R.nothingLeft = await h.until(() => !about()); if (!R.nothingLeft) R.left = about(); R.coloursStay = localStorage.getItem("ts-theme") === "dark"; R.visitorsBoard = await h.until(() => cards() === 1); await h.wait(300); R.notAskedToSignUp = !$("#dlgSignin").open;
    }
  };
  /* Some accounts can't go in the app, and the box says so before anything is asked: during a ride with others, and the site owner's. */
  L.accountStays = {
    before(net){ signedIn(net); const mine = [withMe(1, -0.5), withMe(2, 8)]; student(net, mine, mine); net.on("db_features", V22); },
    async run(T, R, h, net){
      await h.until(() => !!T.me && !booting()); T.go("profile"); await h.until(() => !!card()); card("#dataDelete").click(); const from = new Date(Date.now() + 1.5 * 3600000), at = (from.getHours() % 12 || 12) + ":" + String(from.getMinutes()).padStart(2, "0") + (from.getHours() < 12 ? " am" : " pm");
      R.duringARide = text("#dlgBody").indexOf("You can delete your account from " + at + ".") > 0 && !$("#delForm"); if (!R.duringARide) R.saw = text("#dlgBody"); T.closeDialog(); T.state.isAdmin = true; card("#dataDelete").click(); R.theOwners = /run from this account/.test(text("#dlgBody")) && !$("#delForm"); R.nothingAsked = !net.count("delete_my_account");
    }
  };
  /* The account was deleted on another phone, or by hand: this one is still signed in and finds out when it starts. A sign-in that was never finished is asked to go on, as before. */
  const NO_USER = fault("user_not_found", "User from sub claim in JWT does not exist");
  L.accountGoneElsewhere = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); net.on("profiles", q => single(q) ? null : []); net.on("db_features", V22); net.off("getUser"); net.on("signOut", {}); net.on("visitor_pools", () => { net.boardGiven = true; return [row(2, 9), row(3, 10)]; }); localStorage.setItem("ts-read-" + ME.id, "{}"); localStorage.setItem("ts-look", "blush"); },
    async run(T, R, h, net){
      R.asksTheServer = await h.until(() => net.waiting("getUser") === 1); net.on("getUser", NO_USER); R.visitor = await h.until(() => cards() === 2 && !booting()) && !T.me && !T.LIVE.uid && !!$("#signInTop"); R.saysWhy = await h.until(() => /signed out, because this account was deleted/.test(text("#toasts")));
      await h.wait(300); R.notAskedToSignUp = !$("#dlgSignin").open; R.forgotten = !Object.keys(localStorage).some(k => k.indexOf(ME.id) >= 0 || /^sb-/.test(k)) && !localStorage.getItem("ts-look"); R.canSignIn = !T.SESSION.shut;
    }
  };
  L.signUpNotFinished = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); net.on("profiles", q => single(q) ? null : []); net.on("db_features", V22); net.on("getUser", LOST); net.on("visitor_pools", () => { net.boardGiven = true; return [row(2, 9)]; }); },
    async run(T, R, h){ R.goesOn = await h.until(() => $("#dlgSignin").open && !$("#siProfileForm").hidden); R.stillSignedIn = T.LIVE.uid === ME.id && !/deleted/.test(text("#toasts")); }
  };
  /* Rides with somebody who has deleted their account since: the ride, its number of riders and the fare plan stay, without a name. Nobody waits for them, calls or thanks them. */
  const TWO = [{user_id:ME.id, joined_at:iso(-8), who:{name:"Riya S."}}, {user_id:DEV, joined_at:iso(-7), who:{name:"Dev P."}}], NO_HOST = {host_id:null, host:null, riders:TWO}, said = (n, who, name, words, h) => ({id:n, user_id:who, body:words, created_at:iso(h), who:{name:name}});
  const goneRides = net => { const mine = [withMe(1, -0.5, Object.assign({}, NO_HOST, {members_count:3, messages:[said(1, DEV, "Dev P.", "I’m here.", -0.7)], fare_plans:{total:600, amounts:{[WENT]:200, [ME.id]:200, [DEV]:200}, accepted:[ME.id, DEV], proposed_by:null, version:1}})),
      withMe(2, 20, Object.assign({}, NO_HOST, {members_count:3, cancelled:true, to_name:"Railway station", to_lat:30.31, to_lng:78.03})),
      withMe(3, -26, {members_count:5, riders:[{user_id:AMAN, joined_at:iso(-40), who:{name:"Aman K."}}].concat(TWO), messages:[said(3, AMAN, "Aman K.", "See you all!", -28)], fare_plans:{total:600, amounts:{[AMAN]:120, [ME.id]:120, [DEV]:120, [WENT]:120, [WENT2]:120}, accepted:[AMAN, ME.id], proposed_by:AMAN, version:1}}), withMe(5, -50, {members_count:2, host_id:null, host:null, riders:[TWO[0]]})];
    signedIn(net); student(net, [], mine); net.on("db_features", V22); net.on("pool_members", q => single(q) ? {share_phone:true} : mine.map(p => ({pools:p}))); };
  const inChat = async (T, h, n, tab) => { T.state.boardPool = id(n); T.state.boardTab = tab || "chat"; T.go("board"); T.redraw(); await h.wait(60); return text('[data-view="board"]'); };
  L.goneRiders = {
    before:goneRides,
    async run(T, R, h, net){
      await h.until(() => !!$(".next-ride") && !booting()); const p = n => T.pools.find(x => x.id === id(n)), names = n => p(n).members.map(m => m === "me" ? "me" : T.users[m].name).join();
      R.stillCounted = p(1).members.length === 3 && p(3).members.length === 5 && names(3) === "Aman K.,me,Dev P.,Deleted\u00a0account,Deleted\u00a0account" && T.users[p(1).host].gone && p(3).host === AMAN; R.nobodyWaits = T.rideDay(p(1)).crew.map(c => c.id).join() === DEV + ",me" && !/Deleted/.test(text(".next-ride"));
      T.go("rides"); await h.wait(60); const list = text("#ridesList"); R.myRides = /Hosted by a deleted account/.test(list) && /With Dev P and a deleted account/.test(list); R.cancelled = /This pool was cancelled\. Its host has deleted their account\. You still need a ride\?/.test(list); if (!R.myRides || !R.cancelled) R.list = list.slice(0, 700);
      let t = await inChat(T, h, 1); R.saysItOnce = t.split("The host has deleted their account, so their messages are gone.").length === 2; t = await inChat(T, h, 3); R.two = /2 people have deleted their accounts, so their messages are gone\./.test(t);
      t = await inChat(T, h, 1, "split"); R.planAgreed = /Everyone agreed to this plan/.test(t); t = await inChat(T, h, 3, "split"); R.planAsksTheRest = /Agreed so far: 2 of 3\./.test(t); t = await inChat(T, h, 1, "trip"); R.trip = /Deleted\u00a0account \(host\)\s*Started this pool/.test($('[data-view="board"]').textContent) && !/Numbers show if both share/.test(t);
      const strip = document.createElement("div"); strip.innerHTML = T.thanksStrip(p(3)); R.heartsWithoutThem = Array.from(strip.querySelectorAll(".heart")).map(b => b.dataset.thank).join() === AMAN + "," + DEV; R.thanksWithoutThem = T.canThank(p(3)) !== false && !/Deleted/.test((T.openSafety(p(3)), text("#dlgBody").replace("Someone who has deleted their account", ""))); T.closeDialog(); R.nobodyLeftToThank = !T.canThank(p(5)); net.on("pool_contacts", []); T.openContacts(p(5)); R.contacts = await h.until(() => /Everyone else on this ride has deleted their account/.test(text("#dlgBody")));
      R.historyRight = (T.go("rides"), await h.wait(30), true); const kept = JSON.stringify(T.pools.map(x => x.members.length)); await T.liveRefresh(); R.sameAfterARefresh = JSON.stringify(T.pools.map(x => x.members.length)) === kept;
    }
  };
  /* A report about somebody who has deleted their account goes to the site owner without a person: the admin page knows who it can be. */
  L.goneReport = {
    before:goneRides,
    async run(T, R, h, net){
      await h.until(() => !!$(".next-ride") && !booting()); T.openSafety(T.pools.find(x => x.id === id(3))); const who = $("#rpWho"); R.offered = Array.from(who.options).map(o => o.textContent).join() === "No specific person,Aman K.,Dev P.,Someone who has deleted their account"; who.value = "gone"; $("#rpReason").value = "Overcharging"; $("#rpText").value = "Asked for more";
      net.on("reports.insert", null); $("#rpSend").click(); await h.until(() => net.count("reports.insert") === 1); const s = sent(asks(net, "reports.insert")[0]); R.withoutAPerson = s.about_id === null && s.pool_id === id(3) && s.reason === "Overcharging (deleted account)" && s.details === "Asked for more"; if (!R.withoutAPerson) R.saw = JSON.stringify(s);
    }
  };
  /* Before the owner has run update 22 nothing is offered that wouldn't work; once the database has it, the card comes by itself. */
  L.yourDataOlderDatabase = {
    before(net){ signedIn(net); student(net, [theirs(2, 9)], []); net.on("db_features", {version:21}); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !!T.me && !booting()); T.go("profile"); await h.wait(60); R.noCard = !card() && !!$("#pfLooks").textContent; T.go("delete"); await h.wait(60); R.pageByEmail = !$("#delOpen") && !$("#delSignIn") && /We delete your account within 30 days/.test(text("#deleteBody"));
      T.LIVE.features = null; net.on("db_features", V22); await T.liveRefresh(); R.thenTheButton = await h.until(() => !!$("#delOpen")); T.go("profile"); R.thenTheCard = await h.until(() => !!card());
    }
  };

  /* ---------- the install page (v63): what the browser itself does ---------- */
  const PHONE_CHROME = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36", PHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1";
  const pretend = (o, k, v) => Object.defineProperty(o, k, {value:v, configurable:true}), pace = how => { const real = window.setTimeout; window.setTimeout = (f, t, ...a) => real(f, t in how ? how[t] : t, ...a); };
  /* This browser under another name. What it can do comes from the check alone: canAskNow() = it says that it can ask, net.choose() = the student's answer. */
  const asBrowser = (net, ua, hash) => { pretend(navigator, "userAgent", ua); ["install", "getInstalledRelatedApps"].forEach(k => pretend(navigator, k, undefined)); window.onbeforeinstallprompt = null; net.prompted = 0; if (hash) startsAt(hash); };
  const canAskNow = net => { const e = new Event("beforeinstallprompt", {cancelable:true}); e.prompt = () => { net.prompted++; return Promise.resolve(); }; e.userChoice = new Promise(yes => { net.choose = how => yes({outcome:how}); }); window.dispatchEvent(e); return e; };
  const way = () => $("#installBody").className.replace("in-page in-", ""), title = () => text("#installTitle"), tap = () => $('#installBody [data-in="install"]'), view = (T, h, v) => h.until(() => T.state.view === v), arrived = () => window.dispatchEvent(new Event("appinstalled"));
  /* Android: the address as Instagram hands it on, a tap before Chrome is ready, "no", "yes", and the app on the phone. */
  L.installTap = {
    before(net){ asBrowser(net, PHONE_CHROME, "#install?fbclid=IwZXh0bgNhZW0"); pace({3500:60000}); visitors(net, [row(1, 5)]);
      new MutationObserver((list, o) => { if (document.body){ net.bare = document.documentElement.classList.contains("bare"); o.disconnect(); } }).observe(document.documentElement, {childList:true}); },
    async run(T, R, h, net){
      R.cleanAddress = location.hash === "#install" && T.state.view === "install"; R.noMenuFromTheStart = net.bare === true; await h.until(() => !booting()); const b = tap(); R.page = way() === "android" && b.textContent === "Install" && /Look around first/.test(text("#inMore")) && !$(".in-demo");
      b.click(); R.saysWait = b.textContent === "One moment…" && b.disabled; R.noHintOfItsOwn = canAskNow(net).defaultPrevented; R.thenAsks = await h.until(() => net.prompted === 1) && b.disabled; net.choose("dismissed"); await h.until(() => !b.disabled); R.noChangesNothing = way() === "android" && tap() === b && b.textContent === "Install" && !text("#toasts");
      canAskNow(net); b.click(); await h.until(() => net.prompted === 2); net.choose("accepted"); R.almost = await h.until(() => /^Almost there/.test(title())) && document.activeElement === $("#installTitle") && !tap(); await T.liveRefresh(); R.stays = /^Almost there/.test(title());
      arrived(); R.onThePhone = /^It’s on your phone/.test(title()) && !!$(".in-qr") && !text("#toasts"); T.go("explore"); await view(T, h, "explore"); R.itsHintElsewhere = !canAskNow(net).defaultPrevented; T.go("install"); await view(T, h, "install"); R.removedAgain = way() === "android";
    }
  };
  /* Nothing to ask with: Chrome gets the way by hand, another browser the way to Chrome. Then the newer question, navigator.install(): no, can't, yes. */
  L.installByHand = {
    before(net){ asBrowser(net, PHONE_CHROME, "#install"); pace({3500:40}); visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){
      const again = async () => { T.go("explore"); await view(T, h, "explore"); T.go("install"); await view(T, h, "install"); return way() === "android"; }; let answer = null; const tapAsks = () => { answer = null; tap().click(); return h.until(() => !!answer); };
      await h.until(() => !booting()); tap().click(); R.byHand = await h.until(() => way() === "hand") && all(".in-steps li").length === 3 && document.activeElement === $("#installTitle"); await T.liveRefresh(); R.stays = way() === "hand"; R.nextVisitTheButton = await again();
      pretend(navigator, "userAgent", PHONE_CHROME.replace("Chrome/158", "SamsungBrowser/29.0 Chrome/136")); tap().click(); R.elsewhereToChrome = await h.until(() => way() === "other") && /^intent:/.test($('[data-in="chrome"]').getAttribute("href")); pretend(navigator, "userAgent", PHONE_CHROME); await again();
      pretend(navigator, "install", () => new Promise((yes, no) => { answer = {yes, no:name => no(Object.assign(new Error(name), {name}))}; })); R.newerWay = await tapAsks(); answer.no("AbortError"); await h.until(() => !tap().disabled); R.no = way() === "android"; await tapAsks(); answer.no("DataError"); R.cant = await h.until(() => way() === "hand");
      await again(); await tapAsks(); answer.yes({}); R.yes = await h.until(() => /^Almost there/.test(title()));
    }
  };
  /* A laptop: the button for this computer comes once the browser can ask. */
  L.installHereLaptop = {
    before(net){ asBrowser(net, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36", "#install"); visitors(net, [row(1, 5)]); },
    async run(T, R, h, net){
      await h.until(() => !booting()); const seen = () => getComputedStyle(tap()).visibility === "visible"; R.page = way() === "laptop" && !seen(); canAskNow(net); R.canNow = seen(); tap().click(); await h.until(() => net.prompted === 1); net.choose("accepted"); R.hereNow = await h.until(() => /It’s on this computer, too/.test(text("#inHere"))) && way() === "laptop" && !tap();
    }
  };
  /* The card in Profile leads to the page, or asks right there once the browser can. It goes when the app is on the phone. */
  L.installCard = {
    before(net){ asBrowser(net, PHONE_CHROME); signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      const app = () => text("#pfApp"), b = () => $("#pfApp button"), ends = async (n, how) => { b().click(); await h.until(() => net.prompted === n); net.choose(how); }; await h.until(() => cards() === 1 && !!T.me && !booting()); T.go("profile"); await h.until(() => !!app());
      R.card = /^Get the app/.test(app()) && /without the Play Store/.test(app()) && $("#pfTab").firstElementChild === $("#pfApp") && !b(); $("#pfApp a").click(); await view(T, h, "install"); R.wayBack = text("#inMore") === "Not now? Go back"; $("#inMore a").click(); R.back = await view(T, h, "profile");
      canAskNow(net); R.asksHere = !!b() && !$("#pfApp a"); await ends(1, "dismissed"); await h.until(() => !b().disabled); R.noStays = T.state.view === "profile" && b().textContent === "Install"; canAskNow(net).prompt = () => Promise.reject(new Error("not now")); b().click(); R.elseTheSteps = await view(T, h, "install") && way() === "hand"; T.go("profile"); await view(T, h, "profile");
      canAskNow(net); await ends(2, "accepted"); R.onItsWay = await h.until(() => /is putting it on your Home Screen/.test(app())) && !b(); arrived(); R.gone = !app() && /Travel Saathi is on your Home Screen/.test(text("#toasts")); await T.liveRefresh(); R.staysGone = !app();
    }
  };
  /* The app is here already, and Chrome knows: nobody is asked to install it again. Looked up only where it matters, and once. */
  L.installedAlready = {
    before(net){ asBrowser(net, PHONE_CHROME); net.looked = 0; pretend(navigator, "getInstalledRelatedApps", () => { net.looked++; return Promise.resolve([{platform:"webapp", url:"/manifest.webmanifest"}]); }); signedIn(net); student(net, [theirs(2, 9)], []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 1 && !!T.me && !booting()); R.notAtTheStart = net.looked === 0; T.go("profile"); R.noCard = await h.until(() => net.looked === 1 && !text("#pfApp")); T.go("install"); await view(T, h, "install"); R.page = /^It’s on your phone/.test(title());
      canAskNow(net); R.theBrowserKnowsBetter = way() === "android"; T.go("profile"); await view(T, h, "profile"); R.lookedOnce = net.looked === 1 && /^Get the app/.test(text("#pfApp"));
    }
  };
  /* An iPhone rings only from its Home Screen. Right after joining or starting a pool, when a message can come any moment, the app says so: once a week at most,
     never over another box, and not where it can't work. */
  const onIphone = (net, soon) => { asBrowser(net, PHONE_SAFARI); delete window.PushManager; delete window.Notification; pace({2500:soon}); signedIn(net); askedAgo(null); };
  const askedAgo = days => { const k = "ts-push-ask-" + ME.id; if (days == null) localStorage.removeItem(k); else localStorage.setItem(k, String(Date.now() - days * 86400000)); }, shouldRing = () => $("#dlg").open && /Should your iPhone ring/.test(text("#dlgTitle"));
  const ridesOf = (net, list) => { const mine = list.map(n => withMe(n, 4 * n)); student(net, [1, 2, 3, 4].map(n => list.indexOf(n) < 0 ? theirs(n, 4 * n) : withMe(n, 4 * n)), mine); }, joins = async (T, h, net, n) => { net.on("pool_members.insert", () => { ridesOf(net, Array.from({length:n}, (_, i) => i + 1)); return null; }); T.joinPool(T.findPool(id(n))); $("#confirmJoin").click(); return h.until(() => T.state.view === "board" && T.state.boardPool === id(n)); };
  L.iphoneRings = {
    before(net){ onIphone(net, 100); ridesOf(net, []); },
    async run(T, R, h, net){
      await h.until(() => cards() === 4 && !!T.me && !booting()); await h.wait(300); R.notAtTheStart = !$("#dlg").open; await joins(T, h, net, 1); R.afterJoining = await h.until(shouldRing) && /has to be on your Home Screen/.test(text("#dlgBody")); $('#dlg a[href="#install"]').click(); R.showsHow = await view(T, h, "install") && !$("#dlg").open && way() === "iphone" && all(".in-steps li").length === 4;
      $("#inMore a").click(); R.backToTheChat = await view(T, h, "board"); await joins(T, h, net, 2); await h.wait(400); R.onceAWeek = !$("#dlg").open; askedAgo(8); pretend(navigator, "userAgent", PHONE_SAFARI.replace("27.0", "15.6").replace("18_7", "15_6")); await joins(T, h, net, 3); await h.wait(400); R.notWhereItCant = !$("#dlg").open; T.go("profile"); await h.until(() => !!text("#pushBox")); R.saysWhy = /They need iOS 16\.4 or newer/.test(text("#pushBox")) && !$("#pushBox a");
      pretend(navigator, "userAgent", PHONE_SAFARI); T.renderProfile(); R.cardToo = /once Travel Saathi is on your Home Screen/.test(text("#pushBox")) && $("#pushBox a").getAttribute("href") === "#install" && /without the App Store/.test(text("#pfApp")); T.go("explore"); await view(T, h, "explore"); await joins(T, h, net, 4); R.aWeekLater = await h.until(shouldRing);
    }
  };
  L.iphoneRingsHost = {
    before(net){ onIphone(net, 700); student(net, [], []); },   // later than the box to share, which comes at 450
    async run(T, R, h, net){
      await h.until(() => !booting() && !!T.me); await fill(T, h, 9); net.on("pools.insert", q => { const p = mineLike(3, q, 0); net.on("pools", [p]); myBoard(net, [p]); return {id:id(3)}; }); post(); R.sharesFirst = await h.until(() => $("#dlg").open) && /Share it/.test(text("#dlgTitle")); await h.wait(900); R.waitsItsTurn = $("#dlg").open && !shouldRing(); T.closeDialog(); R.thenAsks = await h.until(shouldRing);
      $("#dlg [data-close].btn").click(); await h.wait(100); R.notNow = !$("#dlg").open && T.state.view === "board";
    }
  };
  /* One job on that page: the box for a missing number, like everything that opens by itself, waits for another one. */
  L.installQuiet = {
    before(net){ asBrowser(net, PHONE_CHROME, "#install"); net.due = 0; const real = window.setTimeout; window.setTimeout = (f, t, ...a) => t === 1200 && /askPhone/.test(f) ? real(() => { f(); net.due++; }, 40) : real(f, t, ...a);
      signedIn(net); student(net, [theirs(2, 9)], []); net.on("profile_private", {email:ME.email, gender:"other", phone:null, share_default:false}); },
    async run(T, R, h, net){ R.itsTurnCame = await h.until(() => net.due === 1); R.butNotHere = !$("#dlg").open && T.state.view === "install" && !localStorage.getItem("ts-phone-ask-" + ME.id); R.wayBack = text("#inMore") === "Not now? Go back" && $("#inMore a").getAttribute("href") === "#explore"; }
  };

  /* ---------- pay your share (v65) ---------- */
  /* A ride that left 40 minutes ago, with Aman and me. */
  let c7; const rideDone = (net, chat, more) => { signedIn(net); c7 = talk(net, chat, Object.assign({departs_at:iso(-.67)}, more)); net.on("messages.insert", c7.got); };
  const upiKept = () => localStorage.getItem("ts-upi-" + ME.id), payForm = (fare, upi) => { if (fare) typeInto("#payTotal", fare); if (upi) typeInto("#payUpi", upi); $('#payForm button[type="submit"]').click(); };
  const openPay = async (T, h) => { await h.until(() => !booting() && T.LIVE.mode === "live"); T.state.boardPool = id(1); T.state.boardTab = "split"; T.go("board"); await h.wait(80); };
  /* Whoever paid tells the group with one message. This browser remembers the ID until they sign out. Without a connection it waits, and goes out once. */
  L.payPaidLive = {
    before(net){ rideDone(net); },
    async run(T, R, h, net){
      await openPay(T, h); const card = () => text(".pay-card"), sent = () => c7.chat.filter(m => m.user_id === ME.id).map(m => m.body).join("|"), ask = () => $('#boardTabBody [data-pay="ask"]').click(); R.asks = /^Did you pay for the cab\?/.test(card()); ask(); await h.wait(40); R.nothingYet = $("#payUpi").value === "" && upiKept() === null; payForm("640", "riya@okaxis");
      R.oneMessage = await h.until(() => /^You paid ₹640 for the cab ?Your co-riders see their share here, with your UPI ID riya@okaxis/.test(card())) && sent() === "I paid ₹640 for the cab: ₹320 each. My UPI ID: riya@okaxis" && net.count("messages.insert") === 1 && !net.count("propose_fare_plan"); R.remembersTheId = upiKept() === "riya@okaxis"; R.whoHas = /Aman K\. ?No word yet ?₹320/.test(text(".pay-list"));
      c7.from(AMAN, "I’ve paid my share: ₹320\u00a0✅"); await T.liveRefresh(); await h.wait(60); R.hearsOfIt = /Says they’ve paid/.test(text(".pay-list")) && /Everyone says they’ve paid/.test(card());
      // the connection is lost: the page says so, the message waits and goes out by itself, once
      net.on("messages.insert", LOST); $('#boardTabBody [data-pay="ask"]').click(); await h.wait(40); payForm("700"); R.waits = await h.until(() => /^You paid ₹700 for the cab ?It goes out by itself once you’re online\./.test(card())) && !/700/.test(sent()); net.on("messages.insert", c7.got); await T.liveRefresh();
      R.goesOut = await h.until(() => /₹700/.test(sent()) && !T.CHAT.busy && /with your UPI ID riya@okaxis/.test(card())) && sent().split("₹700").length === 2 && /₹30 to go/.test(text(".pay-list"));
      visitors(net, [row(2, 9)]); net.on("signOut", {}); await T.liveSignOut(); R.signOutForgets = upiKept() === null && !/riya@okaxis/.test(document.body.innerHTML + JSON.stringify(Object.assign({}, localStorage, sessionStorage)));
    }
  };
  /* Shares that differ go into the fare plan first. When that fails the box says so and stays, and nobody is told anything. */
  L.payUnevenLive = {
    before(net){ rideDone(net); localStorage.setItem("ts-upi-" + ME.id, "riya@okaxis"); },
    async run(T, R, h, net){
      await openPay(T, h); const share = v => typeInto('[data-share="' + AMAN + '"]', v), said = () => { const e = all("#payForm .error").find(x => !x.hidden); return e ? e.textContent : ""; }, three = "cccccccc-0000-4000-8000-000000000003"; $('#boardTabBody [data-pay="ask"]').click(); await h.wait(40); R.idIsThere = $("#payUpi").value === "riya@okaxis";
      const third = {members_count:3, riders:withMe(1, 1).riders.concat({user_id:three, joined_at:iso(-7), who:{name:"Dev P."}})}; T.closeDialog(); Object.assign(c7.more, third); await T.liveRefresh(); await h.wait(60); $('#boardTabBody [data-pay="ask"]').click(); await h.wait(40); typeInto("#payTotal", "600"); $("#payUneven").click(); share("100"); R.shares = all("[data-share]").map(e => e.value).join() === "100,250,250";
      net.on("propose_fare_plan", fault("P0001", "A fare plan can be changed until 7 days after the ride.")); payForm(); R.saysWhy = await h.until(() => /A fare plan can be changed until 7 days after the ride\./.test(said())) && $("#dlg").open && !net.count("messages.insert"); R.canTryAgain = !$('#payForm button[type="submit"]').disabled && $("#payTotal").value === "600" && all("[data-share]").map(e => e.value).join() === "100,250,250";
      net.on("propose_fare_plan", q => { c7.more.fare_plans = {total:q.detail.p_total, amounts:q.detail.p_amounts, proposed_by:ME.id, accepted:[ME.id], version:1}; return null; }); payForm(); R.planThenMessage = await h.until(() => net.count("messages.insert") === 1 && !$("#dlg").open) && net.asked.map(q => q.what).lastIndexOf("propose_fare_plan") < net.asked.map(q => q.what).indexOf("messages.insert");
      const p = c7.more.fare_plans; R.rightShares = p.total === 600 && p.amounts[AMAN] === 100 && p.amounts[ME.id] === 250 && p.amounts[three] === 250; R.saysWhere = c7.chat[c7.chat.length - 1].body === "I paid ₹600 for the cab. Your share is in the fare plan. My UPI ID: riya@okaxis"; await T.liveRefresh(); await h.wait(60); R.list = /Aman K\. ?No word yet ?₹100/.test(text(".pay-list")) && /Dev P\. ?No word yet ?₹250/.test(text(".pay-list"));
    }
  };
  /* From the other side: Aman paid. His message leads to the amount, and "I've paid" is a message like any other. */
  L.payShareLive = {
    before(net){ rideDone(net, [{id:1, user_id:AMAN, body:"I paid ₹640 for the cab: ₹320 each. My UPI ID: aman.k@ybl", created_at:iso(-.1)}]); },
    async run(T, R, h, net){
      R.onTheTicket = await h.until(() => /Aman paid for the cab\. Your share is ₹320\./.test(text("#homeSide"))); $('#homeSide [data-act="split"]').click(); await h.wait(80); R.toPay = /You pay Aman, who paid for the cab ?₹320 ?UPI ID aman\.k@ybl/.test(text(".pay-card")) && /^upi:\/\/pay\?pa=aman\.k@ybl&pn=Aman%20K\.&am=320\.00&cu=INR&/.test($(".pay-code").dataset.upi);
      $('#boardTabBody [data-pay="done"]').click(); R.saidOnce = await h.until(() => /^You’ve paid Aman ₹320/.test(text(".pay-card"))) && c7.chat.filter(m => m.user_id === ME.id).map(m => m.body).join() === "I’ve paid my share: ₹320\u00a0✅"; await T.liveRefresh(); await h.wait(60); R.notTwice = /^You’ve paid Aman ₹320/.test(text(".pay-card")) && !/too much/.test(text(".pay-list")) && net.count("messages.insert") === 1; R.noIdOfMine = upiKept() === null;
      T.go("explore"); await h.wait(60); R.ticketAsBefore = !/paid for the cab/.test(text("#homeSide")) && !!$("#homeSide .next-ride");
    }
  };

  /* ---------- the start of the check ---------- */
  const mine = L[new URLSearchParams(location.search).get("s")];
  localStorage.clear(); sessionStorage.clear();
  if (mine) mine.before(net);
})();
