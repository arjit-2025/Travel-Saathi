/* ---------- Thanks after a ride (v52) ----------
   Once a ride is over (isOver, 030), everyone who rode in it can thank each co-rider, the host too, until boardDays (7) days after
   it left: on that ride in My rides, and through one line at the top of its pool chat. Once per person per ride, positive only
   (problems go to Report). The person thanked gets a notice; only they see who thanked them, other signed-in students see just the
   number (join box).
   The demo shows it with made-up students. */
const THANKS_KINDS = [["on_time", "On time"], ["friendly", "Friendly"], ["fair", "Fair with the fare"], ["safe", "Felt safe"]];
const THANKS_WORDS = {on_time:"being on time", friendly:"being friendly", fair:"being fair with the fare", safe:"making the ride feel safe"};
const DEMO_THANKS = {u1:12, u2:9, u3:4, u4:2, u5:7, u6:1, u7:5, u8:6, u9:3, u11:8, u12:2, u13:3, u14:1};

/* On sign-out: the next student on this phone starts with none of the last one's thanks. */
function thanksReset(){ state.thanks = {count:0, kinds:{}, sent:{}, counts:{}, demoBack:false}; }
function thanksCount(id){ return LIVE.on ? (state.thanks.counts[id] || 0) : (DEMO_THANKS[id] || 0); }
function thanksSent(p, id){ return !!state.thanks.sent[p.id + ":" + id]; }
/* Who you can thank on a ride: everyone else who rode, except students you've blocked (the database also refuses thanks
   between a student and someone who blocked them) and accounts that were deleted. */
function thanksPeople(p){ return p.members.filter(m => m !== "me" && !isGone(m) && state.blocked.indexOf(m) < 0); }
function canThank(p){
  return !!me && isMember(p) && !p.cancelled && isOver(p) &&
    Date.now() - p.time.getTime() < timing("boardDays")*86400000 && thanksPeople(p).length > 0;
}
/* The card on a finished ride: every co-rider, the host too, with a Thank button (or "Thanked"). */
function thanksStrip(p){
  if (!canThank(p)) return "";
  const until = fullDay(new Date(p.time.getTime() + timing("boardDays")*86400000));
  return '<div class="thx"><div class="thx-head"><span>'+ic("heart",20)+'</span><div><b>How was the ride?</b>'+
    '<small>Say thanks to your co-riders. You can until '+until+'.</small></div></div>'+thanksList(p)+'</div>';
}
/* In the pool chat the same list is folded into one line (v57): unfolded it took half of a phone's screen from the messages. Gone
   once everyone has been thanked. */
function thanksFold(p){
  if (!canThank(p) || thanksPeople(p).every(m => thanksSent(p, m))) return "";
  return '<details class="thx fold" data-pool="'+esc(p.id)+'"><summary>'+ic("heart",18)+'<b>How was the ride?</b><span>Say thanks</span></summary>'+thanksList(p)+'</details>';
}
function thanksList(p){
  return '<ul class="thx-list">'+thanksPeople(p).map(m => '<li>'+avatar(m,"sm")+'<span><b>'+esc(nm(m))+'</b><small>'+(m === p.host ? "Host" : "Co-rider")+'</small></span>'+
      (thanksSent(p, m) ? '<span class="thx-done">'+ic("check",16)+'Thanked</span>'
        : '<button class="btn btn-ghost btn-sm" type="button" data-thank="'+esc(m)+'" data-pool="'+esc(p.id)+'">'+ic("heart",15)+'Thank</button>')+'</li>').join("")+'</ul>';
}
/* Profile: how many thanks, and what for most often. */
function thanksCardHTML(){
  const T = state.thanks; if (T.lost && !T.count) return '<div class="panel"><p class="hint" style="margin:0">Your thanks didn’t load. They show here once the connection is better.</p></div>';
  const top = Object.keys(T.kinds).filter(k => THANKS_WORDS[k] && T.kinds[k] > 0).sort((a, b) => T.kinds[b] - T.kinds[a]).slice(0, 2);
  return '<div class="panel thx-me"><span>'+ic("heart",20)+'</span><div><div class="thx-big">'+T.count+'</div><small>'+
    (T.count ? "Thanks from co-riders"+(top.length ? " · most often for "+top.map(k => THANKS_WORDS[k]).join(" and ") : "")
      : "No thanks yet. After a ride, your co-riders can thank you here.")+'</small></div></div>';
}
/* The join box: a small line other signed-in students see before joining this host's pool. */
function thanksLine(id){
  const n = me ? thanksCount(id) : 0;
  return n ? '<p class="thx-host">'+ic("heart",14)+'Thanked '+n+(n === 1 ? " time" : " times")+' by co-riders</p>' : "";
}

function openThank(p, id){
  const first = nm(id).split(" ")[0];
  const t = openDialog(ic("heart",22)+" Thank "+esc(first)+"?",
    '<div class="thx-who">'+avatar(id)+'<div><b>'+esc(nm(id))+'</b><small>'+(id === p.host ? "Host" : "Co-rider")+' of your ride to '+esc(ends(p)[1].name)+'</small></div></div>'+
    '<p class="thx-ask">What went well? <span>(optional)</span></p>'+
    '<div class="thx-chips" role="group" aria-label="What went well">'+THANKS_KINDS.map(k => '<button class="chip" type="button" data-kind="'+k[0]+'" aria-pressed="false">'+k[1]+'</button>').join("")+'</div>'+
    '<p class="thx-note">'+esc(first)+' gets a notice. Only they see who thanked them.</p>'+
    '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Not now</button><button class="btn btn-primary" type="button" id="thxSend">'+ic("heart",16)+'Send thanks</button></div>',
    box => {
      $$(".thx-chips .chip", box).forEach(c => c.addEventListener("click", () => c.setAttribute("aria-pressed", String(c.getAttribute("aria-pressed") !== "true"))));
      const send = $("#thxSend", box);
      send.addEventListener("click", async () => {
        const kinds = $$('.thx-chips .chip[aria-pressed="true"]', box).map(c => c.dataset.kind);
        if (LIVE.on){ const done = working(send, "Sending…"); if (!(await liveThank(p, id, kinds))){ done(); return; } }
        else demoThank(p, id);
        state.thanks.sent[p.id + ":" + id] = true;
        if (dialogIs(t)) closeDialog();
        toast("Thanks sent to "+first+".");
        renderView();
      });
    });
}
/* The demo: the first thanks you send, a co-rider thanks you back a moment later. */
function demoThank(p, id){
  if (state.thanks.demoBack) return;
  state.thanks.demoBack = true;
  const back = thanksPeople(p).find(m => m !== id) || id;
  setTimeout(() => {
    if (!me || LIVE.on) return;
    state.thanks.count++; state.thanks.kinds.friendly = (state.thanks.kinds.friendly || 0) + 1;
    state.notifs.unshift({text:nm(back)+" thanked you for the ride to "+ends(p)[1].name+": friendly.", at:new Date(), read:false, view:"profile", pool:null, kind:"thanks"});
    renderTop(); if (state.view === "profile") renderView();
  }, 2500);
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-thank]"); if (!b) return;
  const p = findPool(b.dataset.pool); if (!p || !canThank(p) || thanksPeople(p).indexOf(b.dataset.thank) < 0 || dialogBusy()) return;
  openThank(p, b.dataset.thank);
});
