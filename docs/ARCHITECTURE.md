# How Travel Saathi works

## The big picture

```mermaid
flowchart LR
  subgraph Browser["Student's browser or phone"]
    home["index.html<br/>home page"]
    app["app.html<br/>the app"]
    sw["sw.js<br/>shows notifications"]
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
- **`app.html`, the app.** Everything else, in one page with "hash" addresses: `#explore`, `#find`, `#start`, `#rides`, `#board` (pool chat), `#profile`, `#privacy`, `#terms` and `#contact`. A shared pool link is `app.html#pool=ID`. Built from `src/app/`.

## Inside the app

**Building.** `src/app/shell.html` holds the page: header, empty sections for each view, the dialogs. The code is one script made of the pieces in `src/app/js`, joined in file-name order inside a single function, so all pieces share one scope. The styles are `src/app/css`, joined the same way. `tools/build.py` writes the result to `site/app.html`.

**State.** A few shared objects hold everything on screen:

| object | what it holds |
| --- | --- |
| `state` | which view is open, the Find filters, the open pool chat, the profile tab, women-only mode |
| `me` | the signed-in student's profile and preferences (`null` when signed out) |
| `pools` | the pools on the board, with members, messages and fare plans |
| `LIVE` | the connection: `mode` (`demo`, `live`, `stale` or `down`), the Supabase client, the student's id and the installed database features |

**Drawing.** Each view has a `render…()` function (`renderExplore`, `renderFind`, `renderProfile`, …) that writes the view's HTML. Anything a student typed goes through `esc()`. Buttons carry `data-act="…"` and one listener handles them (`300-global-actions`). The router (`070-router`) shows a view when the address changes.

**Two looks.** A signed-in student whose profile says Woman gets the blush look (soft pink page, berry panels, coral buttons); everyone else, and visitors, get the usual one. `paintLook()` (`345-look`) runs first in `renderTop()`, so the look follows every sign-in, sign-out, start-up and Profile save. It only sets `data-look="blush"` on `<html>`; the styling is in `175-blush`. The device remembers it (`ts-look`), so the page already opens in the right look while the profile loads. She can switch to Classic in Profile, and the first time a message offers it. The gender itself is in `profile_private`, which only the student can read.

**Pop-ups.** There is one shared dialog box. Each opening gets a ticket, so a flow that waited for the network only touches the box if it is still its own (`dialogIs`). `dialogBusy()` says whether anything is on screen, including the sign-in box, Saathi Wrapped and ARIS's "Pool full!", so nothing opens on top of something else.

**Demo or live.** On start (`490-live-startup`), the app connects to Supabase, reads `db_features()` to learn which database updates are installed, restores the session and loads the board. If Supabase can't be reached, the live site shows a notice. Preview copies, tests and `tools/serve.py` instead use sample data (`LIVE_FALLBACK = "demo"`): sample pools, co-riders and rides, with no network calls. Features that need a database update check `featureKnown("flag")` first, so the site works before and after the owner runs it; once the update is installed, the check comes out again (v50 removed those for updates 2 to 14).

**Signing in.** After the email code (`410-live-signin`), and on start with a saved session, the app loads the student's profile, trying up to three times. Only the database saying there is none shows the sign-up step. A profile that didn't load is never taken as "no profile" (`authState()` is then `"unknown"`): the app says so, and Sign in loads it again. Before v53 those students were asked to sign up a second time and the database refused the second profile ("duplicate key ... profiles_pkey"); a sign-up that finds a profile already there now signs the student in with it. Every connection to the database is made by `makeClient()` (`400-live-state`), which keeps the sign-in out of links: with the library's own setting, a doctored travelsaathi.site link could sign whoever opened it in to someone else's account.

**Signing out.** The library asks the server first and keeps the sign-in when that fails. So the app keeps it in its own storage object (`SESSION`, `400-live-state`): the server gets a few seconds, then the sign-in is removed from the device in any case, and nothing in the page can read it or save it again. A mark (`ts-leaving`) lets the next start finish a sign-out that was cut short. `forgetStudent()` (`290-sign-in`) empties the hidden screens, the pop-up box and the forms, and `liveListen()` (`430-live-realtime`) starts the live connection again as a visitor.

**Visitors.** Signed-out visitors read the board through `visitor_pools()` (updates 14 and 18): the pools still to come, without exact addresses, notes, train or flight numbers or hosts, without women-only pools, and with map points rounded to about 1 km. Pool cards check `me` before showing those details and `visible()` hides women-only pools, so demo previews look the same as the live site. A shared link to a pool a visitor can't see asks them to sign in, then opens it (`200-shared-links`).

**Who sees which pools and names** (update 18). Signed-in students read the `pools` table, whose rule gives them every pool they're in, and the pools still to come unless someone in it blocked them or was blocked by them. Names come from `profiles`, for the hosts on their board, people they ride with and people they blocked. The Safety centre also lists people who left the pool (`riders_who_left()`), so someone who joins, reads the chat and leaves can still be reported and blocked.

**Admin page.** `#admin` (`350-admin`, `485-live-admin`, update 15) is only for the site owner. Signed in as usual, the app asks `is_admin()`; for an admin, Profile shows an Admin card. The page shows numbers for the last 7 days, reports to check, every pool with its host and riders (coming up from `pools`, past ones also from `ride_history`), students, and a health check. Every number and button calls an `admin_*` function that checks the private admin list first, so anyone else who opens the page gets "This page is for the site owner" and nothing more. The owner can mark reports, keep notes, copy a student’s email, remove a pool (its riders get a notice) and suspend a student (their upcoming pools are cancelled, they leave the ones they joined, and until it’s lifted they see only their own rides). Students lists how often someone changed their gender, never what it was. It never shows pool chats, phone numbers or emergency contacts. The demo shows made-up examples.

**Thanks after a ride.** `245-thanks` and `475-live-thanks` (update 17). After a pool leaves, its riders can thank each other until `boardDays` (7) days later, while the ride is still in My rides: a card on that ride and at the top of its pool chat. `thank_rider()` checks both rode in the pool, that it has left and isn’t cancelled, the time limit, and once per person per ride, then adds a `thanks` notice (bell and phone, never email). `my_thanks()` gives your count, what for, and whom you’ve thanked lately; `thanks_counts()` gives signed-in students the number for each host, shown in the join box. The `thanks` table itself can’t be read from the app; the nightly clean-up deletes thanks after 400 days.

**Staying up to date.** The app listens to Supabase Realtime for changes to pools, messages, fare plans and notifications, and reloads the board shortly after. Pool members aren't watched: Supabase sends every deleted row's key to everyone listening, and a pool's member count changes anyway. It also refreshes every 45 seconds (every 15 if the live connection drops) and whenever the tab comes back into view. That matters for a pool that is cancelled: Supabase tells only the people who may still see it (update 18), so it leaves other students’ open screens at the next refresh, and tapping Join before that says “This pool was cancelled”.

## Notifications

1. Something happens in the database (someone joins, a pool is cancelled, a new pool matches an alert, …), and a trigger adds a row to `notifications`.
2. The bell in the app shows it straight away (Realtime).
3. A timer runs every minute and wakes the Edge Functions only when something is waiting:
   - `send-emails` sends alert, reminder and join emails through Resend.
   - `send-push` sends phone notifications with Web Push. The phone's `sw.js` shows them.
4. A failed email or notification goes back in the queue and is tried up to 3 times.

## Other parts

- **Places and maps** (`110-places-maps`): address search with Photon and a draggable pin on an OpenStreetMap map (Leaflet), loaded only when needed. If they're unreachable, students pick from a list of common places.
- **Pictures for sharing** (`150-story-image`, `180-wrapped`): story-sized images drawn on a canvas in the browser, with a QR code that opens the pool or the site.
- **Saathi Wrapped** (`180-wrapped`): each student's year in shared rides, from the `my_rides()` database function, which only returns the student's own rides.
- **Home page story** (`src/landing/js/story.js`): the cab follows the scroll. On phones it drives down a road beside the steps. With animations off, the finished picture shows.

## Security

- Sign-in uses one-time codes sent to UPES student emails only, checked in the app and in the database. Once a site key is set (`TURNSTILE_SITE_KEY`), each code request also carries a Cloudflare Turnstile token, which Supabase checks when CAPTCHA protection is on (`415-live-botcheck`).
- Sign-ins can't come from a link, and signing out always works, also without a connection (see "Signing in" and "Signing out").
- Row-level security on every table, and private data only through functions that check who is asking. The admin page’s functions all check the private admin list (`is_admin()`), which only the owner can change, in Supabase.
- Security headers in [`site/vercel.json`](../site/vercel.json): a content security policy that allows only the services above, no framing, no sniffing. Scripts are listed one by one: the outside libraries by their full address, and the pages' own scripts by their fingerprint, which `tools/build.py` fills in. A script that someone manages to slip into a page doesn't run, and neither do `onclick="…"` attributes: use `addEventListener`.

## Checks

- `tools/check.py`: the built pages match their pieces, `site/vercel.json` fits the pages, and there are no syntax errors in any script, function or SQL file.
- `tools/test.py`: browser checks in headless Chrome or Edge with sample data (`tools/tests/app-scenarios.js`; `readableText`, `readableBlush` and `readableLaptop` look for words too faint to read in either look), plus checks of the home page story on a laptop, a phone and with animations off, and of both pages served with the real security headers (`headersApp`, `headersHome`).
- GitHub runs both on every push and pull request (`.github/workflows/checks.yml`).
