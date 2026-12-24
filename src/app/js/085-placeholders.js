/* ---------- While the board is on its way (v56) ----------
   The page shows straight away; where pools will come there are grey placeholders, or "Can't connect" with a button when the
   server doesn't answer. The first ones are written into shell.html, so they show before this code has arrived. */
/* "" = draw the page as usual, "wait" = still loading, "down" = the server can't be reached. */
function notYet(){ return !LIVE.blank ? "" : LIVE.down || LIVE.fails > 0 ? "down" : "wait"; }
/* A sign-in is saved on this device, but the app can't tell yet whose: no "Sign in" button in the meantime. */
function waitingForMe(){ return !me && OPENING.saved; }
function ghostLines(n){ return [1, 2, 3, 4].slice(0, n).map(i => '<i class="g'+i+'"></i>').join(""); }
function ghostCards(n){ return ('<div class="pcard ghost" aria-hidden="true">'+ghostLines(4)+'</div>').repeat(n)+'<p class="sr" role="status">Loading the pools…</p>'; }
/* Rows on their way inside a pop-up box, which opens at the tap and fills in when the server has answered. */
function ghostRows(n){ return '<p class="sr" role="status">Loading…</p><div class="ghost rows" aria-hidden="true">'+'<i></i>'.repeat(n)+'</div>'; }
function ghostPanels(){ return '<p class="sr" role="status">Loading…</p>'+('<div class="panel ghost" aria-hidden="true">'+ghostLines(3)+'</div>').repeat(2); }
function noConnection(){
  return emptyState("Can’t connect right now", "Check your internet connection. We’ll keep trying, and this page fills in by itself.", '<button class="btn btn-primary btn-sm" type="button" data-act="retry">Try again</button>');
}
/* The pools' place on Home and Search: "" = the pools are here. */
function waitForBoard(){ const w = notYet(); return !w ? "" : w === "wait" ? ghostCards(4) : '<div class="grid-all">'+noConnection()+'</div>'; }
/* My rides and chats right after signing in (v57): the board on the page is still the visitors' one, which doesn't say who is in
   what, so "No rides coming up" would be wrong. "" = the student's own is here. */
function waitForMine(){ return !LIVE.waitMine ? "" : LIVE.fails > 0 || LIVE.down ? noConnection() : ghostPanels(); }
/* A page that needs the student, while the app is still finding out who that is: "" = it knows. */
function waitForMe(){ return !waitingForMe() ? "" : LIVE.down ? noConnection() : ghostPanels(); }
