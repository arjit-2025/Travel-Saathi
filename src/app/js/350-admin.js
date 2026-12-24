/* ---------- Admin page (v51) ----------
   Only for the site owner. On the live site every number, list and button asks the database, which first checks its
   admin list (update 15); anyone else gets "This page is for the site owner". The demo shows made-up examples.
   Never shown here: pool chats, phone numbers and emergency contacts. A student's email only on "Copy email". */
const ADM = {data:{}, err:{}, ver:{}, rtab:"new", ptab:"up", pq:"", sq:"", built:false, fresh:true, timer:null, demo:null, count:0, counted:0, goTo:null};
const DB_NEWEST = 22;   // the newest database update
const ADM_PARTS = ["overview", "reports", "pools", "students"];
const ADM_DOW = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

function adminAllowed(){ return !!me && (LIVE.on ? !!state.isAdmin : true); }
/* The card in Profile says how many reports wait for the owner (v57); asked at most once in five minutes. */
function admWaiting(){ return LIVE.on ? ADM.count : admDemo().reports.filter(r => r.status === "new").length; }
async function admCount(){
  if (!LIVE.on || Date.now() - ADM.counted < 300000) return;
  ADM.counted = Date.now();
  try { ADM.count = (await liveAdminCall("admin_overview")).reportsNew || 0; } catch(e){ return; }
  if (state.view === "profile" && adminAllowed()) paint($("#pfAdmin"), adminCardHTML());
}
/* To a part of the page: the tiles, the line below them and a report's notice lead there. */
function admTo(id){ const el = document.getElementById(id); ADM.goTo = null; if (el) el.scrollIntoView({block:"start", behavior:reduce ? "auto" : "smooth"}); }
function adminCardHTML(){
  const n = admWaiting();
  return '<a class="toggle-card adm-entry" href="#admin"><div class="adm-ei"><span>'+ic("shield",20)+'</span><div><b>Admin</b>'+
    '<small>'+(n ? '<b class="adm-wants">'+n+(n === 1 ? " report waits" : " reports wait")+' for you.</b> ' : 'Reports, pools, students and numbers. ')+'Only your account sees this.</small></div></div>'+ic("arrow",18)+'</a>';
}
function admAv(id, name){ return '<span class="avatar sm adm-av" style="background:'+colorFor(String(id))+'" aria-hidden="true">'+esc(initials(name))+'</span>'; }
function admWhen(iso){ const d = new Date(iso); return fmtDay(d)+", "+fmt12(d); }
function admShort(iso){ return new Date(iso).toLocaleDateString("en-IN", {day:"numeric", month:"short"}); }
function admNth(n){ return n <= 1 ? "First report about " : (n === 2 ? "2nd" : n === 3 ? "3rd" : n+"th")+" report in 30 days about "; }

/* ---------- the demo's made-up examples (the live site never shows these) ---------- */
function admDemo(){
  if (ADM.demo) return ADM.demo;
  const ago = (d, h) => new Date(Date.now() - d*86400000 - (h||0)*3600000).toISOString();
  ADM.demo = {
    reports:[
      {id:1, created_at:ago(0,5), status:"new", reason:"Didn’t show up", details:"We waited 15 minutes at the gate. He stopped answering in the chat.",
       note:null, about:"u6", about_name:"Kabir N.", about_suspended:false, reporter:"u2", reporter_name:"Riya S.", pool:null,
       from_name:"Bidholi campus", to_name:"Dehradun railway station", departs_at:ago(0,7), nth:2},
      {id:2, created_at:ago(1,2), status:"new", reason:"Overcharging", details:"Asked each of us for ₹150 more than the fare plan we all agreed.",
       note:null, about:"u3", about_name:"Dev P.", about_suspended:false, reporter:"u5", reporter_name:"Meher J.", pool:null,
       from_name:"Jolly Grant Airport", to_name:"Bidholi campus", departs_at:ago(2,1), nth:1}
    ],
    past:[
      {id:"demo-past-1", departs_at:ago(0,7), created_at:ago(3), from_name:"Bidholi campus", to_name:"Dehradun railway station", seats:4, riders_count:3,
       women_only:false, cancelled:false, archived:false, host:"u1", riders:[{id:"u1",name:"Aman K.",host:true},{id:"u2",name:"Riya S."},{id:"u6",name:"Kabir N."}], reports:1},
      {id:"demo-past-2", departs_at:ago(2,1), created_at:ago(4), from_name:"Jolly Grant Airport", to_name:"Bidholi campus", seats:4, riders_count:4,
       women_only:false, cancelled:false, archived:false, host:"u3", riders:[{id:"u3",name:"Dev P.",host:true},{id:"u5",name:"Meher J."},{id:"u7",name:"Tanvi R."},{id:"u8",name:"Nikhil A."}], reports:1},
      {id:"demo-past-3", departs_at:ago(4,3), created_at:ago(6), from_name:"Bidholi campus", to_name:"ISBT Dehradun", seats:4, riders_count:2,
       women_only:false, cancelled:true, archived:false, host:"u10", riders:[{id:"u10",name:"Arjun B.",host:true},{id:"u4",name:"Ishaan T."}], reports:0}
    ],
    suspended:{u12:ago(5)}, removed:{}
  };
  return ADM.demo;
}
function admDemoPart(part){
  const D = admDemo();
  const name = id => id === "me" ? (me ? me.name : "You") : (users[id] ? users[id].name : "Student");
  const asRow = p => ({id:p.id, departs_at:p.time.toISOString(), created_at:null, from_name:p.from.name, to_name:p.to.name, seats:cap(p),
    riders_count:p.members.length, women_only:!!p.women, cancelled:!!p.cancelled || !!D.removed[p.id], archived:false, host:p.host,
    riders:p.members.slice().sort((a, b) => (b === p.host) - (a === p.host)).map(m => ({id:m, name:name(m), host:m === p.host})), reports:0});
  const match = (r, q) => !q || (r.from_name+" "+r.to_name+" "+r.riders.map(x => x.name).join(" ")).toLowerCase().indexOf(q.toLowerCase()) >= 0;
  if (part === "reports") return D.reports.filter(r => r.status === ADM.rtab).map(r => Object.assign({}, r, {about_suspended:!!D.suspended[r.about]}));
  if (part === "pools"){
    if (ADM.ptab === "up") return pools.filter(p => !p.cancelled && !D.removed[p.id] && !isDeparted(p)).sort((a, b) => a.time - b.time).map(asRow).filter(r => match(r, ADM.pq));
    return pools.filter(p => isDeparted(p) || D.removed[p.id]).map(asRow).concat(D.past).filter(r => match(r, ADM.pq))
      .sort((a, b) => new Date(b.departs_at) - new Date(a.departs_at));
  }
  if (part === "students"){
    const ids = Object.keys(users).filter(id => !/^seat|^host-/.test(id));
    return ids.map((id, i) => ({id:id, name:users[id].name, campus:i % 3 ? "bidholi" : "kandholi", created_at:new Date(Date.now() - (9 + i*3)*86400000).toISOString(),
        pools:pools.filter(p => p.members.indexOf(id) >= 0).length + 2, hosted:users[id].hosted || 0,
        reports:D.reports.filter(r => r.about === id).length + (id === "u12" ? 1 : 0), blocked_by:id === "u6" ? 1 : 0, gender_changes:id === "u6" ? 2 : 0, gender_changed_at:id === "u6" ? new Date(Date.now() - 6*86400000).toISOString() : null, suspended_since:D.suspended[id] || null}))
      .filter(s => !ADM.sq || s.name.toLowerCase().indexOf(ADM.sq.toLowerCase()) >= 0)
      .sort((a, b) => (!a.suspended_since - !b.suspended_since) || (b.reports - a.reports) || (new Date(b.created_at) - new Date(a.created_at)));
  }
  const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const clean = new Date(); clean.setHours(3, 0, 0, 0); if (clean > new Date()) clean.setDate(clean.getDate() - 1);
  return {students:214, studentsNew:18, poolsPosted:37, poolsOpen:pools.filter(p => !p.cancelled && !D.removed[p.id] && !isDeparted(p)).length,
    shared:23, riders:71, reportsNew:D.reports.filter(r => r.status === "new").length,
    oldestReport:(D.reports.filter(r => r.status === "new").map(r => r.created_at).sort()[0]) || null,
    weeks:[3,5,8,7,11,14,19,23].map((n, i) => ({week:isoDate(new Date(monday.getTime() - (7 - i)*7*86400000)), shared:n})),
    routesTotal:100, routes:[{from:"Bidholi campus", to:"ISBT Dehradun", pools:38}, {from:"Bidholi campus", to:"Dehradun railway station", pools:24},
      {from:"Jolly Grant Airport", to:"Bidholi campus", pools:14}, {from:"Kandoli campus", to:"ISBT Dehradun", pools:9}],
    busy:[{dow:5, hour:16, pools:11}, {dow:0, hour:16, pools:9}],
    health:{emailsToday:46, emailsFailed:0, pushToday:31, pushFailed:0, devices:58, cleanupAt:clean.toISOString(), unfinished:5, version:DB_NEWEST}};
}

/* ---------- loading: each part on its own, the newest answer wins ---------- */
async function admGet(part){
  if (!LIVE.on) return admDemoPart(part);
  if (part === "overview") return liveAdminCall("admin_overview");
  if (part === "reports") return liveAdminCall("admin_reports", {p_status:ADM.rtab});
  if (part === "pools") return liveAdminCall("admin_pools", {p_tab:ADM.ptab, p_search:ADM.pq});
  return liveAdminCall("admin_students", {p_search:ADM.sq});
}
function admLoad(parts){
  (parts || ADM_PARTS).forEach(async part => {
    const v = ADM.ver[part] = (ADM.ver[part] || 0) + 1;
    try { const d = await admGet(part); if (v !== ADM.ver[part]) return; ADM.data[part] = d || (part === "overview" ? {} : []); ADM.err[part] = null; if (part === "overview") ADM.count = ADM.data.overview.reportsNew || 0; }
    catch(e){ if (v !== ADM.ver[part]) return; ADM.err[part] = liveErr(e); }
    if (state.view === "admin" && adminAllowed() && ADM.built){ admFill([part]); if (ADM.goTo && ADM.data.overview && ADM.data.reports) admTo(ADM.goTo); }
  });
}
/* The router calls this each time the page is opened: fresh numbers every visit. */
function adminEnter(){ ADM.built = false; ADM.fresh = true; }

/* ---------- drawing ---------- */
function renderAdmin(){
  const body = $("#adminBody");
  $("#admOnly").hidden = !adminAllowed();
  if (!adminAllowed()){
    ADM.built = false;
    body.innerHTML = waitForMe() || (LIVE.on && me && state.isAdmin == null ? ghostPanels() : '') || '<div class="empty-state"><img class="empty-aris" src="aris-pointing.webp" alt="" width="170" height="162" loading="lazy" decoding="async">'+
      '<h2>This page is for the site owner</h2><p>Nothing here is sent to your phone. If something went wrong on a ride, use Report in your pool chat.</p>'+
      '<div class="cta-row"><a class="btn btn-primary btn-sm" href="#explore">Back to Home</a></div></div>';
    return;
  }
  if (ADM.fresh){ ADM.fresh = false; ADM.data = {}; ADM.err = {}; admLoad(); }
  if (!ADM.built || !$("#admGlance")){
    body.innerHTML =
      (LIVE.on ? '' : '<p class="adm-sample">Demo: every number and name here is a made-up example.</p>')+
      '<div class="stats" id="admGlance"></div><div id="admOk"></div>'+
      '<div class="adm-cols"><div class="adm-col">'+
        '<div class="sec-head" id="admReports"><div><h2 class="sec-title">Reports to check</h2><p class="sec-sub">Newest first. Mark each one when you’ve handled it.</p></div>'+
          '<div class="seg" role="group" aria-label="Show reports" id="admRTabs"></div></div>'+
        '<div id="admReportList"></div>'+
        '<div class="sec-head" id="admPools"><div><h2 class="sec-title">All pools</h2><p class="sec-sub">Who hosted each pool and who joined it.</p></div></div>'+
        '<div class="panel"><div class="adm-poolsbar"><div class="seg" role="group" aria-label="Show pools" id="admPTabs"></div>'+
          '<label class="adm-search">'+ic("search",18)+'<span class="sr">Search pools</span><input class="inp" id="admPoolQ" autocomplete="off" placeholder="Search a place or a student"></label></div>'+
          '<div id="admPoolRows"></div></div>'+
      '</div><div class="adm-col">'+
        '<div class="sec-head" id="admWeeks"><div><h2 class="sec-title">Cabs shared each week</h2><p class="sec-sub">Pools that left with 2 or more riders.</p></div></div>'+
        '<div class="panel" id="admChart"></div>'+
        '<div class="sec-head"><div><h2 class="sec-title">Popular this month</h2><p class="sec-sub">Where students go, by pools posted.</p></div></div>'+
        '<div class="panel" id="admPopular"></div>'+
        '<div class="sec-head" id="admStudents"><div><h2 class="sec-title">Students</h2><p class="sec-sub">Find anyone by name or email.</p></div></div>'+
        '<div class="panel"><label class="adm-search">'+ic("search",18)+'<span class="sr">Search students</span><input class="inp" id="admStudentQ" autocomplete="off" placeholder="Search by name or email"></label>'+
          '<div id="admStudentRows"></div></div>'+
        '<div class="sec-head" id="admHealth"><div><h2 class="sec-title">Is everything working?</h2><p class="sec-sub">Checked when you open this page.</p></div></div>'+
        '<div class="panel" id="admHealthList"></div>'+
      '</div></div>'+
      '<p class="adm-never">'+ic("shield",18)+'Never shown here: pool chats, phone numbers and emergency contacts.</p>';
    $("#admPoolQ").value = ADM.pq; $("#admStudentQ").value = ADM.sq;
    ADM.built = true;
  }
  admFill(ADM_PARTS);
}
function admWait(part){ return ADM.err[part] ? '<p class="adm-err">Couldn’t load this part: '+esc(ADM.err[part])+' <button class="btn btn-ghost btn-sm" type="button" data-adm="retry" data-part="'+part+'">Try again</button></p>'
  : '<p class="adm-wait">Loading…</p>'; }
function admFill(parts){
  const O = ADM.data.overview;
  if (parts.indexOf("overview") >= 0){
    if (!O){ $("#admGlance").innerHTML = admWait("overview"); ["#admOk", "#admChart", "#admPopular", "#admHealthList"].forEach(s => { $(s).innerHTML = ""; }); }
    else {
      const st = (icon, n, label, sub, to, cls) => '<button type="button" class="stat '+(cls||"")+'" data-adm="to" data-v="'+to+'"><span class="si">'+ic(icon,20)+'</span><b>'+n+'</b><small>'+label+'</small><em>'+sub+'</em></button>';
      $("#admGlance").innerHTML =
        st("users", O.students || 0, "Students signed up", "+"+(O.studentsNew || 0)+" this week", "admStudents")+
        st("car", O.poolsPosted || 0, "Pools posted, last 7 days", (O.poolsOpen || 0)+" open right now", "admPools")+
        st("check", O.shared || 0, "Cabs shared, last 7 days", (O.riders || 0)+" students rode", "admWeeks", "c-gold")+
        st("flag", O.reportsNew || 0, "Reports waiting for you", O.reportsNew ? "Oldest: "+ago(new Date(O.oldestReport)) : "Nothing waiting", "admReports", O.reportsNew ? "adm-hot" : "");
      const weeks = O.weeks || [], max = Math.max.apply(null, weeks.map(w => w.shared).concat([1]));
      $("#admChart").innerHTML = '<div class="adm-chart" role="img" aria-label="Cabs shared each week: '+esc(weeks.map(w => w.shared).join(", "))+'">'+weeks.map(w =>
        '<div><b>'+w.shared+'</b><span style="height:'+Math.max(4, Math.round(w.shared / max * 84))+'px"></span><small>'+esc(admShort(w.week+"T12:00:00"))+'</small></div>').join("")+'</div>';
      const total = O.routesTotal || 0, routes = O.routes || [], top = routes.reduce((t, r) => t + r.pools, 0);
      const bar = (label, n) => '<div class="adm-bar"><span>'+label+'</span><b>'+Math.round(n / total * 100)+'%</b><i><span style="width:'+Math.round(n / total * 100)+'%"></span></i></div>';
      const busy = (O.busy || []).map(b => ADM_DOW[b.dow]+" "+fmt12(new Date(2000, 0, 1, b.hour)).replace(":00", "")+" to "+fmt12(new Date(2000, 0, 1, (b.hour + 4) % 24)).replace(":00", ""));
      $("#admPopular").innerHTML = total ? '<div class="adm-bars">'+routes.map(r => bar(esc(r.from)+" → "+esc(r.to), r.pools)).join("")+
          (total > top ? bar("Everything else", total - top) : "")+'</div>'+(busy.length ? '<p class="adm-busy">Busiest: '+busy.join(" and ")+'.</p>' : '')
        : '<p class="adm-wait">No pools in the last 30 days yet.</p>';
      const H = O.health || {}, today = new Date(); today.setHours(0, 0, 0, 0);
      const clean = H.cleanupAt ? new Date(H.cleanupAt) : null, cleanOk = clean && Date.now() - clean.getTime() < 26*3600000;
      const old = name => !!LIVE.features && LIVE.features[name] === false, oldMail = old("moveEmails"), oldPush = old("chatPush");   // update 20 is there, the function that goes with it isn't
      const bad = [], row = (ok, title, text) => { if (!ok) bad.push(title); return '<li><span class="adm-dot '+(ok ? "ok" : "warn")+'"></span><div><b>'+title+'</b><small>'+text+'</small></div></li>'; };
      $("#admHealthList").innerHTML = '<ul class="adm-health">'+
        row(!H.emailsFailed && !oldMail, "Emails", (H.emailsToday || 0)+" sent today, "+(H.emailsFailed ? H.emailsFailed+" failed. They’re tried again 3 times." : "none failed.")+
          (oldMail ? " Riders get no email yet when a host changes the time: put the newest send-emails.ts into Supabase, Edge Functions." : ""))+
        row(!H.pushFailed && !oldPush, "Phone notifications", (H.pushToday || 0)+" sent today"+(H.pushFailed ? ", "+H.pushFailed+" failed" : "")+". "+(H.devices || 0)+" phones have them on."+
          (oldPush ? " Messages don’t ring yet: put the newest send-push.ts into Supabase, Edge Functions." : ""))+
        row(cleanOk, "Nightly clean-up", clean ? "Last ran "+(clean >= today ? "today" : fmtDay(clean))+" at "+fmt12(clean)+"." : "No record of a run yet.")+
        row((H.unfinished || 0) < 10, "Unfinished sign-ups", (H.unfinished || 0)+" in the last 7 days. They’re deleted after "+timing("unfinishedSignupDays")+" days"+((H.unfinished || 0) >= 10 ? "; this many can mean bots." : "."))+
        row((H.version || 0) >= DB_NEWEST, "Database", "Update "+(H.version || "?")+((H.version || 0) >= DB_NEWEST ? ", every feature on." : ": run update "+DB_NEWEST+" in Supabase."))+
        '<li><span class="adm-dot '+(TURNSTILE_SITE_KEY ? "ok" : "")+'"></span><div><b>Bot check at sign-in</b><small>'+(TURNSTILE_SITE_KEY ? "On." : "Off. It needs a free key from Cloudflare.")+'</small></div></li></ul>';
      // right under the numbers, so that nobody has to scroll past every pool to see that an email failed
      $("#admOk").innerHTML = bad.length ? '<button class="adm-ok warn" type="button" data-adm="to" data-v="admHealth">'+ic("alert",18)+'<span>Needs a look: <b>'+bad.join(", ")+'</b></span></button>' : '<p class="adm-ok">'+ic("check",18)+'<span>Emails, notifications, clean-up and database: everything works.</span></p>';
    }
    $("#admRTabs").innerHTML = [["new", "New"+(O && O.reportsNew ? " ("+O.reportsNew+")" : "")], ["reviewed", "Reviewed"], ["resolved", "Resolved"]].map(t =>
      '<button type="button" data-adm="rtab" data-v="'+t[0]+'" aria-pressed="'+(ADM.rtab === t[0])+'">'+t[1]+'</button>').join("");
    $("#admPTabs").innerHTML = [["up", "Coming up"+(O && O.poolsOpen ? " ("+O.poolsOpen+")" : "")], ["past", "Past"]].map(t =>
      '<button type="button" data-adm="ptab" data-v="'+t[0]+'" aria-pressed="'+(ADM.ptab === t[0])+'">'+t[1]+'</button>').join("");
  }
  if (parts.indexOf("reports") >= 0){
    const R = ADM.data.reports;
    $("#admReportList").innerHTML = !R ? admWait("reports") : !R.length ?
      '<div class="panel adm-none">'+(ADM.rtab === "new" ? "No reports waiting. Nice." : "Nothing here yet.")+'</div>' :
      R.map(r => {
        const who = r.about_name ? esc(r.about_name) : "";
        const first = who ? esc(r.about_name.split(" ")[0]) : "";
        // of a deleted account the name and email are kept for a while (update 22): they can be written to, and suspended in case they come back
        const act = (id, name, off, gone) => { const f = name ? esc(name.split(" ")[0]) : ""; return '<button class="btn btn-ghost btn-sm" type="button" data-adm="email" data-user="'+esc(id)+'" data-name="'+esc(name || "")+'">'+ic("mail",15)+'Copy '+(f ? f+"’s" : "their")+' email</button>'+
          '<button class="btn '+(off ? "btn-ghost" : "btn-danger")+' btn-sm" type="button" data-adm="suspend" data-user="'+esc(id)+'" data-name="'+esc(name || "")+'" data-v="'+(off ? "off" : "on")+'"'+(gone ? ' data-gone="1"' : '')+'>'+(off ? "Lift suspension" : ic("ban",15)+"Suspend "+f)+'</button>'; };
        const left = r.pool_gone || [];
        const acts = r.status === "new" ?
          '<button class="btn btn-primary btn-sm" type="button" data-adm="status" data-id="'+r.id+'" data-v="reviewed">Mark reviewed</button><button class="btn btn-ghost btn-sm" type="button" data-adm="status" data-id="'+r.id+'" data-v="resolved">Resolved</button>' :
          r.status === "reviewed" ? '<button class="btn btn-primary btn-sm" type="button" data-adm="status" data-id="'+r.id+'" data-v="resolved">Resolved</button>' :
          '<button class="btn btn-ghost btn-sm" type="button" data-adm="status" data-id="'+r.id+'" data-v="new">Open again</button>';
        return '<article class="panel adm-report"><div class="adm-rhead"><span class="adm-reason'+(/charg|fare|pay/i.test(r.reason) ? " money" : "")+'">'+ic("flag",15)+esc(r.reason)+'</span>'+
          '<span class="adm-when">'+esc(ago(new Date(r.created_at)))+'</span></div>'+
          '<p class="adm-about">About '+(who ? '<b>'+who+'</b>'+(r.about_gone ? ' <span class="adm-gone">Account deleted</span>' : '')+(r.about_suspended ? ' <span class="adm-susp">Suspended</span>' : '') : '<b>the pool</b>')+'</p>'+
          (left.length ? '<p class="adm-trip">'+ic("user",15)+'<span>Deleted their account since: '+listed(left.map(g => '<b>'+esc(g.name)+'</b>'+(g.suspended ? ' <span class="adm-susp">Suspended</span>' : '')))+'</span></p>' : '')+
          (r.from_name ? '<p class="adm-trip">'+ic("pin",15)+'<span>'+esc(r.from_name)+' → '+esc(r.to_name)+(r.departs_at ? ' · '+esc(admWhen(r.departs_at)) : '')+'</span></p>' : '')+
          (r.details ? '<blockquote>“'+esc(r.details)+'”</blockquote>' : '')+
          '<p class="adm-meta">Reported by '+(r.reporter ? esc(r.reporter_name || "a student") : "a student who has deleted their account")+(who ? ' · <span class="'+(r.nth > 1 ? "adm-repeat" : "")+'">'+admNth(r.nth)+first+'</span>' : '')+'</p>'+
          (r.note ? '<p class="adm-note"><b>Your note:</b> '+esc(r.note)+'</p>' : '')+
          '<div class="adm-actions">'+acts+'<button class="btn btn-ghost btn-sm" type="button" data-adm="note" data-id="'+r.id+'">'+(r.note ? "Edit note" : "Add a note")+'</button>'+
          (r.reporter ? '<button class="btn btn-ghost btn-sm" type="button" data-adm="email" data-user="'+esc(r.reporter)+'" data-name="'+esc(r.reporter_name || "")+'">'+ic("mail",15)+'Copy '+(r.reporter_name ? esc(r.reporter_name.split(" ")[0])+"’s" : "the reporter’s")+' email</button>' : '')+
          (r.about ? act(r.about, r.about_name, r.about_suspended, r.about_gone) : left.map(g => act(g.id, g.name, g.suspended, true)).join(""))+'</div></article>';
      }).join("");
  }
  if (parts.indexOf("pools") >= 0){
    const P = ADM.data.pools;
    $("#admPoolRows").innerHTML = !P ? admWait("pools") : (!P.length ? '<p class="adm-wait">'+(ADM.pq ? "No pools match that." : ADM.ptab === "up" ? "No pools coming up." : "No past pools yet.")+'</p>' :
      P.map(p => {
        const d = new Date(p.departs_at), riders = p.riders || [], host = riders.find(r => r.host);
        const n = p.riders_count || riders.length;
        const stt = p.cancelled ? ["cancelled", "Cancelled"] : ADM.ptab === "up" ? (p.seats && n >= p.seats ? ["full", "Full"] : ["open", n+" of "+(p.seats || "?")+" seats"]) : ["left", "Left with "+n+(n === 1 ? " rider" : " riders")];
        return '<article class="adm-pool"><div class="adm-ptime"><b>'+fmt12(d)+'</b><small>'+esc(fmtDay(d))+'</small></div><div class="adm-pmain">'+
          '<div class="adm-ptop"><b class="adm-proute">'+esc(p.from_name || "?")+' → '+esc(p.to_name || "?")+'</b><span class="adm-pstate '+stt[0]+'">'+stt[1]+'</span></div>'+
          '<p class="adm-phost">Hosted by <b>'+esc(host ? host.name : "a deleted account")+'</b>'+(p.created_at ? ' · posted '+esc(fmtDay(new Date(p.created_at))) : '')+
            (p.women_only ? ' · <span class="adm-women">Women only</span>' : '')+'</p>'+
          '<ul class="adm-riders" aria-label="Riders">'+riders.map(r => '<li class="'+(r.host ? "host" : "")+'">'+admAv(r.id, r.name)+'<span>'+esc(r.name)+
            (r.host || r.gone ? ' <small>'+[r.host && "host", r.gone && "account deleted"].filter(Boolean).join(", ")+'</small>' : r.joined ? ' <small>joined '+esc(admShort(r.joined))+'</small>' : '')+'</span></li>').join("")+'</ul>'+
          (ADM.ptab === "up" ? '<div class="adm-pfoot"><button class="btn btn-ghost btn-sm" type="button" data-adm="remove" data-id="'+esc(p.id)+'" data-route="'+esc((p.from_name || "")+" → "+(p.to_name || ""))+'">Remove pool</button></div>'
            : p.reports ? '<div class="adm-pfoot"><span class="adm-replink">'+ic("flag",15)+p.reports+(p.reports === 1 ? " report" : " reports")+' about this ride</span></div>' : '')+
          '</div></article>';
      }).join("")) +
      (ADM.ptab === "up" ? '' : '<p class="adm-keep">Past pools go back a year: who hosted and who rode stay in each student’s ride history. Cancelled pools show for '+timing("cleanupDays")+' days.</p>');
  }
  if (parts.indexOf("students") >= 0){
    const S = ADM.data.students;
    $("#admStudentRows").innerHTML = !S ? admWait("students") : !S.length ? '<p class="adm-wait">No students match that.</p>' :
      S.map(s => '<div class="adm-person">'+admAv(s.id, s.name)+'<div><b>'+esc(s.name)+'</b><small>'+esc((PLACES[s.campus] ? PLACES[s.campus].en.replace(" campus", "") : "UPES")+" · joined "+admShort(s.created_at))+'</small>'+
        '<small>'+s.pools+(s.pools === 1 ? " pool" : " pools")+(s.hosted ? ", "+s.hosted+" as host" : "")+' · '+(s.reports ? s.reports+(s.reports === 1 ? " report" : " reports") : "no reports")+
        (s.blocked_by ? ' · blocked by '+s.blocked_by+(s.blocked_by === 1 ? " student" : " students") : '')+
        // someone who becomes a woman for one women-only pool and changes back (v55, update 18): how often, never what it was
        (s.gender_changes ? ' · gender changed '+(s.gender_changes === 1 ? "once" : s.gender_changes === 2 ? "twice" : s.gender_changes+" times")+", last "+esc(admShort(s.gender_changed_at)) : '')+
        (s.suspended_since ? ' · <span class="adm-susp">Suspended since '+esc(admShort(s.suspended_since))+'</span>' : '')+'</small></div>'+
        '<button class="btn '+(s.suspended_since ? "btn-ghost" : "btn-danger")+' btn-sm" type="button" data-adm="suspend" data-user="'+esc(s.id)+'" data-name="'+esc(s.name)+'" data-v="'+(s.suspended_since ? "off" : "on")+'">'+
        (s.suspended_since ? "Lift suspension" : "Suspend")+'</button></div>').join("");
  }
}

/* ---------- what the buttons do ---------- */
async function admAct(fn, args, demo){
  if (!LIVE.on){ demo(); return true; }
  try { await liveAdminCall(fn, args); return true; } catch(e){ toast(liveErr(e)); return false; }
}
function admReport(id){ return (ADM.data.reports || []).find(r => String(r.id) === String(id)); }
$("#adminBody").addEventListener("click", async e => {
  const b = e.target.closest("[data-adm]"); if (!b || !adminAllowed()) return;
  const a = b.dataset.adm;
  if (a === "to") admTo(b.dataset.v);
  else if (a === "retry"){ ADM.err[b.dataset.part] = null; admFill([b.dataset.part]); admLoad([b.dataset.part]); }
  else if (a === "rtab"){ ADM.rtab = b.dataset.v; ADM.data.reports = null; admFill(["overview", "reports"]); admLoad(["reports"]); }
  else if (a === "ptab"){ ADM.ptab = b.dataset.v; ADM.data.pools = null; admFill(["overview", "pools"]); admLoad(["pools"]); }
  else if (a === "status"){
    const id = b.dataset.id, v = b.dataset.v, done = working(b, "Saving…");
    const ok = await admAct("admin_set_report", {p_id:+id, p_status:v, p_note:null}, () => { admReport(id) && (admDemo().reports.find(r => String(r.id) === String(id)).status = v); });
    if (ok){ toast(v === "new" ? "Report opened again." : v === "reviewed" ? "Marked reviewed." : "Marked resolved."); admLoad(["reports", "overview"]); } else done();
  }
  else if (a === "note"){
    const r = admReport(b.dataset.id); if (!r) return;
    const t = openDialog(ic("edit",22)+" Note on this report",
      '<p class="hint" style="margin:0 0 12px">Only you see this note.</p><div class="field"><label class="flabel" for="admNoteText">Note</label>'+
      '<textarea class="inp" id="admNoteText" rows="4" maxlength="500" style="height:auto;padding:12px 14px">'+esc(r.note || "")+'</textarea></div>'+
      '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="button" id="admNoteSave">Save note</button></div>',
      box => $("#admNoteSave", box).addEventListener("click", async ev => {
        const note = $("#admNoteText", box).value.trim(), done = working(ev.currentTarget, "Saving…");
        const ok = await admAct("admin_set_report", {p_id:+r.id, p_status:null, p_note:note}, () => { admDemo().reports.find(x => x.id === r.id).note = note || null; });
        if (!ok){ done(); return; }
        if (dialogIs(t)) closeDialog(); toast("Note saved."); admLoad(["reports"]);
      }));
  }
  else if (a === "email"){
    const name = b.dataset.name || "this student";
    if (!LIVE.on){ toast("In the demo these are made-up students, with no real email."); return; }
    let email = ""; const done = working(b, "Copying…");
    try { email = await liveAdminCall("admin_email", {p_user:b.dataset.user}) || ""; } catch(err){ toast(liveErr(err)); return; } finally { done(); }
    if (!email){ toast("No email found for "+name+"."); return; }
    const show = () => openDialog(ic("mail",22)+" "+esc(name)+"’s email", '<input class="inp" id="admEmailBox" readonly value="'+esc(email)+'">'+
      '<div class="dlg-foot"><button class="btn btn-primary" type="button" data-close>Done</button></div>', box => { const i = $("#admEmailBox", box); i.focus(); i.select(); });
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(email).then(() => toast("Copied "+name+"’s email."), show);
    else show();
  }
  else if (a === "suspend"){
    const on = b.dataset.v === "on", name = b.dataset.name || "this student", user = b.dataset.user, gone = !!b.dataset.gone;
    const t = openDialog(ic(on ? "ban" : "check",22)+" "+(on ? "Suspend " : "Lift the suspension of ")+esc(name)+"?",
      '<p style="margin:0 0 12px">'+(gone ? esc(name)+" has deleted that account. "+(on ? "If they sign up again with the same email, the new account is suspended from the start." : "If they sign up again, they can use Travel Saathi like everyone else.") : on ? "Their upcoming pools are cancelled and they leave the ones they joined; everyone in those pools is told. Until you lift it, "+esc(name)+" can sign in and see the rides they were in, but can’t see other pools, start or join one, or write in chats." :
        esc(name)+" will be able to see, start and join pools and write in pool chats again. Pools that were cancelled stay cancelled.")+'</p>'+
      '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn '+(on ? "btn-danger" : "btn-primary")+'" type="button" id="admSuspendGo">'+(on ? "Suspend" : "Lift suspension")+'</button></div>',
      box => $("#admSuspendGo", box).addEventListener("click", async ev => {
        const done = working(ev.currentTarget, "Saving…");
        const ok = await admAct("admin_suspend", {p_user:user, p_on:on}, () => { const D = admDemo(); if (!on){ delete D.suspended[user]; return; }
          D.suspended[user] = new Date().toISOString();   // and, like the database, out of every pool still to come
          pools.filter(p => !p.cancelled && !isDeparted(p) && p.members.indexOf(user) >= 0).forEach(p => {
            if (p.host === user){ D.removed[p.id] = true; p.cancelled = true; } else p.members = p.members.filter(m => m !== user); }); });
        if (!ok){ done(); return; }
        if (dialogIs(t)) closeDialog(); toast(on ? name+(gone ? " stays suspended when they come back." : " is suspended.") : name+" can use pools again."); admLoad(on ? ["students", "reports", "pools", "overview"] : ["students", "reports"]);
        if (LIVE.on) liveRefresh();
      }));
  }
  else if (a === "remove"){
    const id = b.dataset.id, route = b.dataset.route;
    const t = openDialog(ic("ban",22)+" Remove this pool?",
      '<p style="margin:0 0 12px"><b>'+esc(route)+'</b> will be cancelled. Its riders, the host too, get a notice that Travel Saathi removed it.</p>'+
      '<div class="field"><label class="flabel" for="admRemoveWhy">Reason in the notice (optional)</label><input class="inp" id="admRemoveWhy" maxlength="140" placeholder="e.g. the fare was far too high"></div>'+
      '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-danger" type="button" id="admRemoveGo">Remove pool</button></div>',
      box => $("#admRemoveGo", box).addEventListener("click", async ev => {
        const done = working(ev.currentTarget, "Removing…");
        const ok = await admAct("admin_remove_pool", {p_pool:id, p_reason:$("#admRemoveWhy", box).value.trim()}, () => {
          admDemo().removed[id] = true; const p = findPool(id); if (p) p.cancelled = true; });
        if (!ok){ done(); return; }
        if (dialogIs(t)) closeDialog(); toast("Pool removed. Its riders were told."); admLoad(["pools", "overview"]);
        if (LIVE.on) liveRefresh();
      }));
  }
});
$("#adminBody").addEventListener("input", e => {
  if (e.target.id !== "admPoolQ" && e.target.id !== "admStudentQ") return;
  const pool = e.target.id === "admPoolQ";
  if (pool) ADM.pq = e.target.value.trim(); else ADM.sq = e.target.value.trim();
  clearTimeout(ADM.timer); ADM.timer = setTimeout(() => admLoad([pool ? "pools" : "students"]), 300);
});
