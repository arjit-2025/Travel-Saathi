# How Travel Saathi works

## The big picture

```mermaid
flowchart LR
  subgraph Browser["Student's browser or phone"]
    home["index.html<br/>home page"]
    app["app.html<br/>the app"]
    sw["sw.js<br/>shows notifications,<br/>keeps a copy of the app's page"]
  end
  subgraph Supabase
    auth["Auth<br/>UPES email codes"]
    db[("Postgres<br/>row-level security")]
    rt["Realtime<br/>live changes"]
    cron["pg_cron timers"]
    fe["Edge Functions<br/>send-emails, send-push"]
  end
  vercel["Vercel<br/>serves site/"] --> home & app
  app <--> auth & db
  rt --> app
  cron --> fe
  fe <--> db
  fe --> resend["Resend<br/>emails"] & push["Google / Apple / Mozilla<br/>push services"]
  push --> sw
  app <--> osm["OpenStreetMap<br/>Photon search, map tiles"]
```

- **Vercel** serves the `site/` folder of this repository. Every push to `main` goes live in about 10 seconds. There is no server code of our own: the pages talk to Supabase directly, with the public key.
- **Supabase** keeps everything safe with row-level security and database functions. [`supabase/SCHEMA.md`](../supabase/SCHEMA.md) lists every table, rule, function, trigger and timer.

## The two pages

- **`index.html`, the home page.** A static page: a hero with a route search (its Search button opens the app at `app.html#find-FROM-TO`, plus `-today` or `-tomorrow`), how it works (a scroll story where a cab drives from UPES to the city), safety, popular routes, FAQ and contact. Built from `src/landing/`.
- **`app.html`, the app.** Everything else, in one page with "hash" addresses: `#explore`, `#find`, `#start`, `#rides`, `#board` (pool chat), `#profile`, `#privacy`, `#terms`, `#contact` and `#delete`. A shared pool link is `app.html#pool=ID`, and a message that rang on the phone leads to `app.html#chat=ID`. Built from `src/app/`.

Beside them in `site/`: `404.html`, which Vercel shows for an address that doesn't exist, and `robots.txt` and `sitemap.xml` for search engines. `/app` leads to `/app.html`. `www.travelsaathi.site` shows the same pages, but a browser keeps a separate sign-in for it, so both pages send whoever isn't signed in there on to the main address.

## Inside the app

**Building.** `src/app/shell.html` holds the page: header, empty sections for each view, the dialogs. The code is one script made of the pieces in `src/app/js`, joined in file-name order inside a single function, so all pieces share one scope. The styles are `src/app/css`, joined the same way. `tools/build.py` writes the result to `site/app.html`.

**State.** A few shared objects hold everything on screen:

| object | what it holds |
| --- | --- |
| `state` | which view is open, the Find filters, the open pool chat, the profile tab, women-only mode |
| `me` | the signed-in student's profile and preferences (`null` when signed out) |
| `pools` | the pools on the board, with members, messages and fare plans |
| `LIVE` | the connection: `mode` (see "Opening the app"), the Supabase client, the student's id and the installed database features |

**Drawing.** Each view has a `render…()` function (`renderExplore`, `renderFind`, `renderProfile`, …). Anything a student typed goes through `esc()`. Buttons carry `data-act="…"` and one listener handles them (`300-global-actions`). The router (`070-router`) shows a view when the address changes. New data calls `redraw()`, which draws the open view again, and a draw changes only what is different: `paint()` skips a piece that hasn't changed, `paintList()` replaces, adds and removes single cards or messages by their key, and the keyboard stays where it was (`035-paint`). So the refresh every 45 seconds never blinks, scrolls or takes away what someone is typing. The form for a new pool isn't touched, apart from the note that says how many students are waiting for that trip. The browser lays out the cards on Search (and, on phones, the lower half of the home page) only when someone scrolls near them (`content-visibility`), so a board with hundreds of pools opens quickly on a slow phone, too.

**Two looks.** A signed-in student whose profile says Woman gets the blush look (soft pink page, berry panels, coral buttons); everyone else, and visitors, get the usual one. `paintLook()` (`345-look`) runs first in `renderTop()`, so the look follows every sign-in, sign-out, start-up and Profile save. It only sets `data-look="blush"` on `<html>`; the styling is in `175-blush`. The device remembers it (`ts-look`), so the page already opens in the right look while the profile loads. She can switch to Classic in Profile, and the first time a message offers it. The gender itself is in `profile_private`, which only the student can read.

**Pop-ups.** There is one shared dialog box. Each opening gets a ticket, so a flow that waited for the network only touches the box if it is still its own (`dialogIs`). `dialogBusy()` says whether anything is on screen, including the sign-in box, Saathi Wrapped and ARIS's "Pool full!", so nothing opens on top of something else.

**Opening one pool** (v57). A shared link, a tap on a phone notification (both are `app.html#pool=ID`, or `#chat=ID` for a message), the bell and a sign-in that began at a pool all end in `openPool()` (`200-shared-links`). A pool you're in opens at its chat, also after it has left, or at its fare plan while that waits for your yes; a message always leads to the chat itself. Any other pool shows as a card to join, a full one together with the pools that go the same way. When it's gone, a box says so and leads on. The phone may have had the app in the background for hours, so before that the app looks once more: the pool may be newer than the board on the screen (v58). A box that was open closes: it would hide what was tapped.

**Another time for a pool** (v58, update 20, `237-change-time`, `477-live-change-time`). The host moves a pool with `change_pool_time()`, which keeps the rules: three times at most, two hours' notice for an earlier time while somebody is in the pool, never once it has left. `pools.moves` holds the times it had before, and `pool_members.time_ok` the time each member agreed to: the one they joined for, or the one they said yes to (`agree_to_time()`). Whoever agreed to another time than the pool has now is asked, below the last message of the chat, in My rides and on Home (`askedMe`, `movedCard`), and the host sees who hasn't answered. Joining sends the time the page showed, so someone who joins in the very moment the pool moves is asked, too. Both questions may be asked twice: the same time again changes nothing and tells nobody. Only the day and the time can change. Riders agreed to the way and the fare, and nobody who joined for ISBT may find the pool going to the airport.

**Students waiting for a trip** (v61, update 21, `135-waiting`). Someone who starts a pool sees under the day and the time how many others set an alert for such a trip and have no ride that way on that day yet: a reason to publish. `checkWaiting()` asks `students_waiting()` once the trip is complete, 0.3 seconds after the last change, and again with every refresh of the board. While the number for a changed trip is on its way, the old one stays, paler, for three seconds at most. No answer, nobody waiting, or a visitor: nothing shows. The note comes and goes in the middle of a form that someone may be typing in, so `holdStill()` keeps what they see in its place. The number is made so that it can't give anybody away. Alerts with an address that isn't a common place don't count: asking for one point after another would show where that student lives. And a block makes no difference to it: blocking someone and asking again would show when that person travels. The database therefore has its own list of the common places (`common_place()`), the same as `SPOTS` in `020-data`.

**A ride under way** (v57). For two hours after the planned time, a ride with co-riders stays "your ride" on Home, in My rides and in Chats, with the chat and the numbers one tap away: cabs come late, and that is when someone at the pickup point needs them. The app knows only the planned time, so it says "Planned for 4 min ago", never that the cab left. `underway()`, `isOver()` and `ridesNearest()` (`030-utils`) decide this in one place; `isDeparted()` still says when nobody can join or leave any more.

**Ride day** (v59, `238-ride-day`, `095-next-ride`). From an hour before a ride, Home's ticket and a strip on top of the chat show who's at the pickup, who's running late and whether the cab is there. `rideDay()` reads all of it from the chat: the quick messages, or the same words typed by hand, and the newest one of each person counts. It is what people said, never where they are. "I'm here" sends the ordinary quick message, so it rings on the co-riders' phones and needs nothing new in the database. It's over twenty minutes after everyone is there or the cab is, or an hour after the planned time. On phones the ticket then stands above the search. `ts-ride` holds when the ride is over and when it leaves, so the page is in that order from the first moment (`ticketFirst`, `005-opening`).

**Without signal** (v59). There are dead spots on the road and at the station, and that's where a student needs the ride. Three parts work together:

- *The page.* `site/sw.js` keeps one copy of `app.html`. With a connection the page always comes fresh from the server; the copy shows when the server can't be reached, answers with a fault of its own or says nothing for four seconds, and it's renewed when the server's `ETag` is a new one. Everything that isn't a page goes past the worker.
- *The ride.* After every board that loaded, `425-saved-ride` keeps the student's rides that aren't over in the browser (`ts-saved`): the server's own answer, only shorter, with the newest 100 messages, the numbers that co-riders share with them, their profile and the pools that leave next. `showSaved()` puts it on the page like any other board: at once when the phone knows that it has no connection, after the first try that failed, or when nothing has come for five seconds. The tries go on, and the real board takes its place. The copy goes when the ride is over, when the sign-in it belongs to is gone, and on signing out.
- *What the page says.* While `offline()` (`087-no-signal`), a band under the top bar says from when everything is, "Join" is grey, and the ticket has the pickup, a call button for each number, and the chat. Messages wait in the browser (`ts-waiting`), also when the app is closed meanwhile: they go out by themselves for up to an hour, and after that with a tap, for a day at most.

**What's wrong in a form** (v57). `fieldError()` writes it between the label and its field, which gets the cursor; it goes as soon as the field changes. Only what the server says stands by the button. `liveErr()` turns errors into sentences: the database's own words reach students only when a function wrote them for students (`raise exception`), everything else becomes one plain sentence with a short code.

**Opening the app** (v56). Connections in the hills are slow, so nothing waits for anything it doesn't need:

1. A small script in the page's head (`005-opening`) sets the colours this device had last time, sees whether a sign-in is saved, and asks for everything slow at once while the rest of the page is still downloading: the font, the Supabase library (from jsDelivr, or from unpkg when that takes over 4 seconds), the installed database features and, for a visitor, the board. Only on a line the browser calls 2G or 3G do the font and the library wait for a visitor's page: they are bigger than the page, the board needs neither, and its pools show about a third sooner. A student's board needs the library, so with a sign-in saved nothing waits, and the browser is told that the library matters.
2. The page shows straight away, with grey placeholders where the pools will come (`085-placeholders`).
3. `490-live-startup` picks the answers up. A visitor's board shows as soon as it's here, with or without the library. For a saved sign-in, the profile and the board are asked for together; the board comes as one question that brings each pool's riders, names, messages and fare plan with it (`420-live-load`).
4. When something fails, the app tries again by itself, after 1.5 seconds and then less and less often, and at once when the connection is back. It never reloads the page.

`LIVE.mode` is `starting`, `slow` (still starting after 8 seconds), `live`, `stale` (a board shows, but refreshing it fails) or `down` (nothing loaded yet, the server can't be reached). In `slow`, `stale` and `down` a line under the top bar says so. A sign-in that is saved but not read yet never shows "Sign in", and something tapped meanwhile is done as soon as the app knows who it is (`whenStarted`).

A phone can show signal and still get nothing through. So every question to the database ends after 20 seconds with an error (`fetchInTime`, `400-live-state`), and the button that asked can be tapped again. The answer may only have got lost on its way back, so asking twice must do no harm: joining, leaving, blocking or thanking a second time changes nothing, and before a message or a new pool goes out again the app looks whether it's there already (`lookAgain`, `460-live-actions`). Since update 19 each also carries a number of its own, which the database takes only once.

One rule holds for everything whose answer is missing, a pool (`postTry`), a host's reason for cancelling (`whyTry`) and a message (`CHAT.out`): the try is kept until it's settled, the next one looks first and carries the same number, and signing out forgets it. A pool and a message are kept in the tab too (`ts-post`, `ts-unsent`), because phones close pages. When the form was changed after a try that did arrive, the student says which pool counts (`keepWhich`); when it wasn't changed and the pool turns up on the board by itself, the page says so and empties the form (`postHere`); a pool that replaces another goes up first, and the old one is cancelled after it (`settle`). A reason that has arrived isn't sent again, however often the cancelling has to be tried.

**Demo.** Preview copies, tests and `tools/serve.py` use sample data instead (`LIVE_FALLBACK = "demo"`): sample pools, co-riders and rides, with no network calls. Features that need a new database update check `featureKnown("flag")` first (or `hasFeature("flag")`, which is also true in the demo), so the site works before and after the owner runs it; once the update is installed, the check comes out again.

**Signing in.** After the email code (`410-live-signin`), and on start with a saved session, the app loads the student's profile, trying up to three times. Only the database saying there is none shows the sign-up step. A profile that didn't load is never taken as "no profile" (`authState()` is then `"unknown"`): the app says so, and Sign in loads it again. Before v53 those students were asked to sign up a second time and the database refused the second profile ("duplicate key ... profiles_pkey"); a sign-up that finds a profile already there now signs the student in with it. Phones close a page while its student looks for the code in the mail app. So the open tab remembers the email address and what the sign-in was for (`ts-code`), and a pool being filled in (`ts-start`): opened again within ten minutes, the box is back at the code and goes on from there (`reopenCode()`, v57). Every connection to the database is made by `makeClient()` (`400-live-state`), which keeps the sign-in out of links: with the library's own setting, a doctored travelsaathi.site link could sign whoever opened it in to someone else's account.

**Signing out.** The library asks the server first and keeps the sign-in when that fails. So the app keeps it in its own storage object (`SESSION`, `400-live-state`): the server gets a few seconds, then the sign-in is removed from the device in any case, and nothing in the page can read it or save it again. A mark (`ts-leaving`) lets the next start finish a sign-out that was cut short. `forgetStudent()` (`290-sign-in`) empties the hidden screens, the pop-up box and the forms, and `liveListen()` (`430-live-realtime`) closes the live connection.

**Visitors.** Signed-out visitors read the board through `visitor_pools()` (updates 14 and 18): the pools still to come, without exact addresses, notes, train or flight numbers or hosts, without women-only pools, and with map points rounded to about 1 km. Pool cards check `me` before showing those details and `visible()` hides women-only pools, so demo previews look the same as the live site. A shared link to a pool a visitor can't see says that it isn't on the open board, shows the way to the open pools, and offers to sign in (`200-shared-links`).

**Who sees which pools and names** (updates 18 and 19). Signed-in students read the `pools` table, whose rule gives them every pool they're in, and the pools still to come unless someone in it blocked them or was blocked by them. Women-only pools show only to students whose profile says Woman. Names come from `profiles`, for the hosts on their board, people they ride with and people they blocked. The Safety centre also lists people who left the pool (`riders_who_left()`), so someone who joins, reads the chat and leaves can still be reported and blocked.

**Admin page.** `#admin` (`350-admin`, `485-live-admin`, update 15) is only for the site owner. Signed in as usual, the app asks `is_admin()`; for an admin, Profile shows an Admin card. The page shows numbers for the last 7 days, reports to check, every pool with its host and riders (coming up from `pools`, past ones also from `ride_history`), students, and a health check. Every number and button calls an `admin_*` function that checks the private admin list first, so anyone else who opens the page gets "This page is for the site owner" and nothing more. The owner can mark reports, keep notes, copy a student’s email, remove a pool (its riders get a notice) and suspend a student (their upcoming pools are cancelled, they leave the ones they joined, and until it’s lifted they see only their own rides). Students lists how often someone changed their gender, never what it was. It never shows pool chats, phone numbers or emergency contacts. The demo shows made-up examples.

**Thanks after a ride.** `245-thanks` and `475-live-thanks` (update 17). Once a ride is over, its riders can thank each other until `boardDays` (7) days after it left, while the ride is still in My rides: a card on that ride, and one line to unfold at the top of its pool chat. `thank_rider()` checks both rode in the pool, that it has left and isn’t cancelled, the time limit, and once per person per ride, then adds a `thanks` notice (bell and phone, never email). `my_thanks()` gives your count, what for, and whom you’ve thanked lately; `thanks_counts()` gives signed-in students the number for each host, shown in the join box. The `thanks` table itself can’t be read from the app; the nightly clean-up deletes thanks after 400 days.

**Your data** (v62, update 22, `265-your-data`, `325-delete-page`, `482-live-your-data`). At the top of Profile > Settings a student can download what the site keeps about them and delete their account. `my_data()` collects the one, and `dataPage()` makes a single page of it that opens in any browser, with nothing in it that others wrote. `delete_my_account()` does the other: it refuses while a ride with others is under way, then removes the sign-in, and everything else follows from that. The trigger `before_account_deleted()` runs first, also when the owner deletes an account by hand in Supabase. Pools still to come are cancelled or their seats become free. Rides that have left stay with the co-riders, without the name, the messages, the note and exact addresses: a place of the host's that isn't a common one loses its house number, and its point on the map is rounded to about 1 km, in the co-riders' ride history as well. `private.deleted_accounts` keeps the little that others may still need: the name and the email for `cleanupDays` (30) days, or as long as a report about them is there, so that a co-rider can still report something; and for `reportKeepDays` (a year) a scrambled copy of the email and the gender with the blocks, so that signing up again doesn't undo a block, a suspension or the rule for women-only pools. The nightly clean-up lets all of it go. In the app, whoever is missing from a ride is a stand-in named "Deleted account" (`isGone`): they count as riders, but nobody waits for them, calls or thanks them. A browser that still holds the sign-in of a deleted account finds out at its next start (`accountGone`) and forgets it. The page `#delete` tells all this to people without a sign-in, as the app stores ask.

**Pool chat** (`240-pool-chat`). A message shows at once as "Sending…" and goes to the server in the order it was written, one at a time (`liveSendAll`, `460-live-actions`). One without an answer goes out by itself once the connection is back, for up to an hour (`sendLate`, v57); one that the server refused says "Not sent. Tap to try again"; and in a pool that was cancelled meanwhile it says so. Because an answer can get lost after the message has arrived, the app first looks at the chat again before it sends anything twice.

**When the privacy policy or the terms change.** `320-policies` holds their dates and what's new. A signed-in student who hasn't seen the newest texts on this device gets one line under the top bar with a link to what changed, until it's tapped (`docsCheck`, `ts-docs`).

**Staying up to date.** For a signed-in student, the app listens to Supabase Realtime for changes to pools, messages, fare plans and notifications, and reloads the board shortly after. Visitors don't listen (v56): the database shows them pools only through `visitor_pools()`, so nothing would arrive, and every open page would use one of the live connections that Supabase allows at the same time (200 on the free plan). Pool members aren't watched: Supabase sends every deleted row's key to everyone listening, and a pool's member count changes anyway. Every open page also refreshes every 45 seconds (a student's every 15 if the live connection drops) and whenever the tab comes back into view. That matters for a pool that is cancelled: Supabase tells only the people who may still see it (update 18), so it leaves other students’ open screens at the next refresh, and tapping Join before that says “This pool was cancelled”.

## Notifications

1. Something happens in the database (someone joins, a pool is cancelled, a new pool matches an alert, …), and a trigger adds a row to `notifications`.
2. The bell in the app shows it straight away (Realtime). Opening the bell marks everything in it as read (v57), and each notice leads to its own pool. A new one also shows for a few seconds in one line under the top bar (`tellNews`, `050-notifications`), unless a box is open or the page already shows what it says.
3. A timer runs every minute and wakes the Edge Functions only when something is waiting:
   - `send-emails` sends alert, reminder and join emails through Resend, and one when a ride is off (update 19) or moves to another time (update 20). It tells the database its version, which hands out only what that version can send.
   - `send-push` sends phone notifications with Web Push. The phone's `sw.js` shows them. It tells its version, too.
4. A failed email or notification goes back in the queue and is tried up to 3 times.

**Messages on the phone** (v58, update 20). A message never becomes a row in `notifications`: the bell counts unread chats by itself. A trigger notes in `private.chat_rings` when each co-rider's phone is due: four seconds after the message, but at least five minutes after the last ring, except from an hour before the ride until two hours after its time. `send-push` then takes what that student hasn't read yet and sends it as one notification for the pool, which takes the place of the last one. What was read meanwhile never rings, and neither does what a blocked student wrote. Before `sw.js` shows a message, it asks every page of the site that can be seen whether that chat is on the screen (`fromWorker`, `160-push`); if so it shows nothing, or on Apple's phones shows it silently, because Apple takes the permission away from a site that shows nothing. A tap goes to `#chat=ID` in the page that's already open. What the phone still shows about a pool goes once its chat is on the screen (`ringsOver`). The switch in Profile is `push_messages`.

## Other parts

- **Places and maps** (`110-places-maps`): address search with Photon and a draggable pin on an OpenStreetMap map (Leaflet), loaded only when needed. If they're unreachable, students pick from a list of common places.
- **Pictures for sharing** (`150-story-image`, `180-wrapped`): story-sized images drawn on a canvas in the browser, with a QR code that opens the pool or the site.
- **Saathi Wrapped** (`180-wrapped`): each student's year in shared rides, from the `my_rides()` database function, which only returns the student's own rides.
- **Home page story** (`src/landing/js/story.js`): the cab follows the scroll. On phones it drives down a road beside the steps. With animations off, the finished picture shows.

## Security

- Sign-in uses one-time codes sent to UPES student emails only, checked in the app and in the database. Once a site key is set (`TURNSTILE_SITE_KEY`), each code request also carries a Cloudflare Turnstile token, which Supabase checks when CAPTCHA protection is on (`415-live-botcheck`).
- Sign-ins can't come from a link, and signing out always works, also without a connection (see "Signing in" and "Signing out").
- Row-level security on every table, and private data only through functions that check who is asking. The admin page’s functions all check the private admin list (`is_admin()`), which only the owner can change, in Supabase.
- Security headers in [`site/vercel.json`](../site/vercel.json): a content security policy that allows only the services above, no framing, no sniffing. Scripts are listed one by one: the outside libraries by their full address, and the pages' own scripts by their fingerprint, which `tools/build.py` fills in. The same file tells browsers to keep the pictures and icons for a week, so a changed picture needs a new name. A script that someone manages to slip into a page doesn't run, and neither do `onclick="…"` attributes: use `addEventListener`.

## Checks

- `tools/check.py`: the built pages match their pieces, `site/vercel.json` and `sitemap.xml` fit the pages, no file from another site holds a page up, no two functions of the app share a name, and there are no syntax errors in any script, function or SQL file.
- `tools/test.py`: browser checks in headless Chrome or Edge; `tools/test.py 2/3` runs the second third of them.
  - `tools/tests/app-scenarios.js`: the app with sample data. Among them, `readableText`, `readableBlush` and `readableLaptop` look for words too faint to read in either look, `pagesNarrow` for anything that doesn't fit on phones of 320 and 360 px, and `tapTargets` for buttons too small for a thumb.
  - `tools/tests/live-scenarios.js`: how the app opens and behaves on the real site, with a pretend database whose every answer the check holds back and releases. That way each moment of a slow, broken or half-finished connection can be looked at.
  - In `tools/test.py` itself: the home page's story on a laptop, a phone and with animations off, its size and buttons on phones of 320 and 360 px (`homeNarrow`), both pages served with the real security headers (`headersApp`, `headersHome`), wrong addresses, and the move from `www` to the main address.
- GitHub runs both on every push and pull request, the browser checks in three parts side by side (`.github/workflows/checks.yml`).
