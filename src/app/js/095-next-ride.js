/* ---------- The ticket "Your next ride" on Home ----------
   One ride, with what it needs at that moment. First: when, where, how many seats are left. From an hour before: who's at the pickup, and
   "I'm here" in one tap (rideDay, 238). Without a connection: what this phone has saved, so where to meet, whom to call and the chat
   (087, 425). From an hour and a half before it leaves until it's over the co-riders' numbers are one tap away (v57), and once somebody
   has paid for the cab, what my share is (242). The app knows the planned time, never whether the cab came: it says only that. */
function ticketHTML(p){
  const e = ends(p), f = free(p), now = underway(p), near = leavesIn(p), asked = askedMe(p), off = offline(), day = rideDay(p), pay = now && !off ? payState(p) : {}, owe = pay.by && pay.me && pay.me.owes;
  const kick = now ? "Planned for "+ago(p.time).replace("just ", "") : near && (off || !day) ? "Leaves "+near : "Your next ride";
  const tag = off ? "Saved on this "+device() : day && day.cab ? "Cab’s here" : now ? "Now" : day ? "Leaves "+near : f === 0 ? "Full" : f+(f === 1 ? " seat" : " seats")+" left";
  const act = (name, words, cls) => '<button class="btn btn-sm '+cls+'" type="button" data-act="'+name+'" data-id="'+p.id+'">'+words+'</button>';
  const chat = (words, cls) => '<a class="btn btn-sm '+cls+'" href="#board" data-board="'+p.id+'">'+words+'</a>';
  const here = () => act("imHere", ic("pin",16)+"I’m here", "nr-light");
  let body;
  if (off) body = savedTicket(p)+'<div class="nr-acts">'+(day && day.me.is !== "here" ? here()+chat("Read the chat", "nr-ghost") : chat(ic("chat",16)+"Read the chat", "nr-ghost wide"))+'</div>';
  else if (day) body = (day.cab && day.me.is !== "here" ? '<span class="nr-moved">'+esc(firstName(day.cab))+' says the cab is here.</span>' : '')+crewHTML(day)+
    '<div class="nr-acts">'+(day.me.is !== "here" ? here()+act("imLate", "Running late", "nr-ghost") : day.cab ? '' : act("cabHere", ic("car",17)+"Cab’s here", "nr-light wide"))+
      chat("Chat", day.me.is === "here" && day.cab ? "nr-light" : "nr-ghost")+act("contacts", "Contacts", "nr-ghost")+'</div>';
  else body = (owe ? '<span class="nr-moved">'+esc(firstName(pay.by))+' paid for the cab.'+(pay.me.left ? " Your share is "+rupees(pay.me.left)+"." : "")+'</span>' : '')+'<div class="nr-foot"><span class="stack">'+p.members.slice(0,4).map(m => avatar(m,"sm")).join("")+'</span>'+
    '<span class="nr-btns">'+(owe ? chat("Open chat", "nr-ghost")+act("split", "Pay", "nr-light") : (now || near && p.members.length > 1 ? act("contacts", "Contacts", "nr-ghost") : '<a class="btn btn-sm nr-ghost" href="#rides">Details</a>')+chat(ic("chat",15)+(asked ? "Answer" : "Open chat"), "nr-light"))+'</span></div>';
  return '<div class="next-ride"><div class="nr-top"><span class="nr-kick">'+kick+'</span><span class="nr-tag'+(off ? " calm" : "")+'">'+tag+'</span></div>'+
    '<b class="nr-when">'+fmtDay(p.time)+', '+fmt12(p.time)+'</b>'+
    (asked ? '<span class="nr-moved" data-moved="'+p.id+'">'+esc(firstName(p.host))+' moved it from '+movedTime(p.okAt.me, p.time)+'. Does that still work?</span>' : '')+
    '<span class="nr-route">'+esc(e[0].name)+' → '+esc(e[1].name)+'</span>'+body+
    (day && day.me.wait === "later" ? '<p class="nr-wait">Your message goes out by itself once you’re online.</p>' : '')+'</div>';
}
/* Without a connection: the exact pickup and the host's note, and a call button for everybody whose number is on this phone. Calls need
   no internet. */
function savedTicket(p){
  const at = p.from.addr && p.from.addr !== p.from.name ? p.from.addr : "", others = p.members.filter(m => m !== "me" && !isGone(m)), none = others.filter(m => !savedNumber(p, m)).map(firstName);
  return '<div class="nr-saved">'+(at ? '<p class="nr-meet">'+ic("pin",17)+'<span>Pickup: '+esc(at)+'</span></p>' : '')+(p.note ? '<p class="nr-meet">'+ic("chat",17)+'<span>“'+esc(p.note)+'”</span></p>' : '')+
    others.filter(m => savedNumber(p, m)).map(m => '<div class="nr-call">'+avatar(m,"sm")+'<span><b>'+esc(firstName(m))+'</b>'+(m === p.host ? " is hosting" : "")+'</span>'+callButton(m, savedNumber(p, m))+'</div>').join("")+
    (!none.length ? '' : '<p class="nr-none">'+(none.length < others.length ? 'No number from '+esc(listed(none))+'.' : whyNoNumbers(p))+'</p>')+'</div>';
}
function callButton(m, number){
  const words = ic("phone",15)+"Call", label = ' aria-label="Call '+esc(firstName(m))+'"';
  return LIVE.on ? '<a class="btn btn-sm nr-light" href="tel:'+esc(number.replace(/[^+\d]/g, ""))+'"'+label+'>'+words+'</a>' : '<button class="btn btn-sm nr-light" type="button" data-demo-call="'+esc(m)+'"'+label+'>'+words+'</button>';
}
