/* ---------- Another time for a pool (v58, update 20) ----------
   The host moves the pool, everyone in it hears of it at once, and each rider says "Yes, that works" or leaves. Only the day and the
   time change, never the way or the fare. The database keeps the rules (change_pool_time): three times at most, an earlier time needs
   two hours' notice while somebody is in the pool, and nothing moves once it has left.
   p.moves: [{at, was}], oldest first. p.okAt: the time that each member agreed to, by joining or with "Yes, that works". Whoever is in a
   pool that never moved since update 20 has none and isn't asked. Compared by the minute, like the database does. */
function sameTime(a, b){ return Math.floor(a / MIN) === Math.floor(b / MIN); }
/* The riders whose answer is still missing. */
function noAnswerYet(p){ return isDeparted(p) ? [] : p.members.filter(m => m !== p.host && p.okAt[m] && !sameTime(p.okAt[m], p.time)); }
function askedMe(p){ return noAnswerYet(p).indexOf("me") >= 0; }
function canMove(p){ return p.host === "me" && !isDeparted(p); }
function moveButton(p, words, cls){ return canMove(p) ? '<button class="btn '+cls+'" type="button" data-act="move" data-id="'+p.id+'">'+words+'</button>' : ""; }
/* "5:15 pm"; with the day when it isn't the one of the other time: "tomorrow, 12:35 am". fixed: "Fri, 25 Dec, 12:35 am", for the chat. */
function movedTime(d, other, fixed){ return (dayKey(d) === dayKey(other) ? "" : (fixed ? fullDay(d) : dayWords(d))+", ")+fmt12(d); }

/* The question to a rider: below the last message of the chat, and on the ride in My rides. The host has a line instead, for as long as
   somebody hasn't answered. "" = nothing is open. */
function movedCard(p){
  const open = noAnswerYet(p); if (!open.length) return "";
  if (p.host === "me") return '<p class="return-line moved-wait" data-moved="'+p.id+'">'+ic("clock",18)+'<span>New time: no answer yet from '+esc(listed(open.map(firstName)))+'.</span></p>';
  if (open.indexOf("me") < 0) return "";
  const was = p.okAt.me, btn = (act, words, cls) => '<button class="btn '+cls+'" type="button" data-act="'+act+'" data-id="'+p.id+'">'+words+'</button>';
  return '<section class="moved" data-moved="'+p.id+'" aria-label="New time"><b>'+esc(firstName(p.host))+' moved this pool to '+movedTime(p.time, was)+'</b><p>It was '+fmt12(was)+', '+dayWords(was)+'. Does that still work for you?</p>'+
    '<div class="moved-btns">'+btn("timeOk", "Yes, that works", "btn-primary")+btn("leave", '<span>Leave<span class="rest"> the pool</span></span>', "btn-ghost")+'</div></section>';
}
/* Every move as a line in the chat, at its moment. */
function moveLines(p){
  return p.moves.map((m, i) => { const to = i + 1 < p.moves.length ? p.moves[i + 1].was : p.time;
    return {type:"sys", moved:true, at:m.at, text:(p.host === "me" ? "You" : firstName(p.host))+" moved the pool from "+movedTime(m.was, to, true)+" to "+movedTime(to, m.was, true)+"."}; });
}
function withMoves(p){ p.messages = p.messages.filter(m => !m.moved).concat(moveLines(p)).sort((a, b) => a.at - b.at); }
/* The new time on this page at once; the next board says the same. */
function moveHere(p, to){
  p.members.forEach(m => { p.okAt[m] = m === p.host ? to : p.okAt[m] || p.time; });
  p.moves = p.moves.concat({at:new Date(), was:p.time}); p.time = to; withMoves(p);
}

/* ---------- the host's box ---------- */
function openMove(p){
  const riders = p.members.filter(m => m !== "me").map(firstName), left = timing("maxTimeChanges") - p.moves.length, hours = timing("timeNoticeHours");
  const lateOnly = riders.length && p.time - Date.now() <= hours*3600000, e = ends(p);
  if (left < 1){
    openDialog("Change the time", '<p style="margin:0">This pool has moved '+p.moves.length+' times already, and that’s the limit. If '+fmt12(p.time)+' doesn’t work any more, cancel it and start a new one.</p>'+
      '<div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Keep '+fmt12(p.time)+'</button><button class="btn btn-danger" type="button" data-act="leave" data-id="'+p.id+'">Cancel this pool</button></div>');
    return;
  }
  const ticket = openDialog("Change the time", '<form id="moveForm" novalidate><p class="hint move-now">'+esc(e[0].name+" to "+e[1].name)+', '+dayWords(p.time)+'. Now at <b>'+fmt12(p.time)+'</b>.'+
      (lateOnly ? ' It leaves in less than '+hours+' hours, so it can only move later.' : '')+(left === 1 ? ' It can move once more.' : '')+'</p>'+
    '<div class="field"><label class="flabel" for="mvTime">New time</label><input class="inp" id="mvTime" type="time" value="'+fmt24(p.time)+'"></div>'+
    '<div class="field" id="mvDayBox" hidden><label class="flabel" for="mvDay">Day</label><input class="inp" id="mvDay" type="date" min="'+dayIso(0)+'"></div>'+
    '<button class="link-btn" type="button" id="mvOther">Another day</button>'+
    (riders.length ? '<p class="join-warn">'+ic("bell",18)+'<span>'+esc(listed(riders))+(riders.length > 1 ? " hear" : " hears")+' about it at once: on the phone, by email and in the chat. Whoever can’t make it leaves, and the seat opens up again.</span></p>'
      : '<p class="hint">Nobody has joined yet, so nobody has to be told.</p>')+
    '<p class="error" role="alert" hidden></p><div class="dlg-foot"><button class="btn btn-ghost" type="button" data-close>Keep '+fmt12(p.time)+'</button><button class="btn btn-primary" type="submit"></button></div></form>',
    body => {
      const form = $("#moveForm", body), go = $('button[type="submit"]', form);
      const words = () => { const to = moveTo(p); go.textContent = to && !sameTime(to, p.time) ? "Move to "+movedTime(to, p.time) : "Move the pool"; };
      $("#mvOther", form).addEventListener("click", e => { $("#mvDay").value = isoDate(moveTo(p) || p.time); $("#mvDayBox").hidden = false; e.currentTarget.hidden = true; words(); $("#mvDay").focus(); });
      form.addEventListener("input", words); form.addEventListener("change", words); words();
      form.addEventListener("submit", e => {
        e.preventDefault(); formOk(form); const to = moveTo(p), no = moveProblem(p, to);
        if (no){ fieldError(!to && $("#mvTime").value ? $("#mvDay") : $("#mvTime"), no); return; }
        if (LIVE.on){ liveMove(p, to, ticket, go); return; }
        closeDialog(); moveHere(p, to); redraw(); movedToast(p); simulateYes(p);
      });
    });
}
/* The day and time in the box, null while one is missing. The day is the pool's own until "Another day" is tapped, except just over
   midnight: a pool at 11:50 pm that moves to 12:35 am leaves the next day. The button says which day it is. */
function moveTo(p){
  const t = $("#mvTime").value.split(":"), d = $("#mvDayBox").hidden ? null : $("#mvDay").value.split("-");
  if (t.length < 2 || d && d.length < 3) return null;
  if (d) return new Date(+d[0], d[1] - 1, +d[2], +t[0], +t[1]);
  const at = days => new Date(p.time.getFullYear(), p.time.getMonth(), p.time.getDate() + days, +t[0], +t[1]);
  return [at(-1), at(1)].find(x => Math.abs(x - p.time) <= 6*3600000) || at(0);
}
/* What's wrong with it, said at the field; the database checks all of it again. */
function moveProblem(p, to){
  const hours = timing("timeNoticeHours"), late = hours*3600000;
  if (!to) return $("#mvTime").value ? "Pick the day." : "Pick the new time.";
  if (sameTime(to, p.time)) return "That’s the time it has now. Pick another one.";
  if (to <= Date.now()) return "That time has passed. Pick a later one.";
  if (p.members.length < 2 || to > p.time || to - Date.now() >= late) return "";
  return p.time - Date.now() <= late ? "It leaves in less than "+hours+" hours, so it can only move later. Nobody should miss the cab." : "An earlier time needs "+hours+" hours’ notice, so that nobody misses the cab.";
}
function movedToast(p){
  const riders = p.members.filter(m => m !== "me").map(firstName);
  toast("Moved to "+movedTime(p.time, p.moves[p.moves.length - 1].was)+"."+(riders.length ? " "+listed(riders)+(riders.length > 1 ? " are told." : " is told.") : ""));
}
/* A rider's yes. */
function timeWorks(p, btn){
  if (LIVE.on){ liveTimeWorks(p, btn); return; }
  p.okAt.me = p.time; noticesOver(p, "moved"); redraw(); yesToast(p);
}
function yesToast(p){ toast("Good. "+firstName(p.host)+" sees that it works for you."); }
