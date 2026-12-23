# Travel Saathi: project map

Read this first. It says where everything is, so a change needs only the few files it touches. (`CLAUDE.local.md`, if present, holds the owner's personal workflow and isn't in the repository.)

## What this is
- A cab-pooling site for UPES Dehradun students, live at https://travelsaathi.site: the home page (`index.html`) and the app (`app.html`).
- Plain static files: no framework, no npm, no paid tools. Vercel serves `site/` from GitHub `arjit-2025/Travel-Saathi` (branch `main`, Root Directory `site`, live about 10 seconds after a push).
- Backend: Supabase (Postgres with row security, Realtime, pg_cron timers, Edge Functions `send-emails` and `send-push`).
- Explain changes in plain words, and prefer free options.

## Folders
```
CLAUDE.md, README.md
src/app/    the app in pieces: shell.html (page skeleton and all markup), css/*.css, js/*.js, MAP.md (index of every piece)
src/landing/ the home page in pieces: shell.html (all text), css/*.css, js/page.js, js/story.js, MAP.md
site/       what Vercel serves. app.html and index.html are BUILT: never edit them by hand. Edit the rest directly:
            vercel.json (security headers; build.py fills in the fingerprints of the pages' own scripts), sw.js (shows notifications, no caching), manifest, icons, ARIS pictures, preview.png
supabase/   SCHEMA.md (the database today, made by tools/schema.py), updates/ (setup + update 1..N, never edit old ones),
            functions/ (send-emails.ts, send-push.ts)
tools/      build.py, check.py, test.py, serve.py, schema.py, preview_image.py, tests/app-scenarios.js, requirements.txt; .venv/ is local
docs/       ARCHITECTURE.md (how it works), SETUP.md (the owner's hosting and database guide)
.github/    CONTRIBUTING.md, SECURITY.md, workflows/checks.yml (build check, check, test on every push and pull request), issue and pull request forms
```
Not in the repository (local only): `archive/`, `previews/`, `releases/`, `tools/.venv/`, `tools/vendor/`, `CLAUDE.local.md`.

## How to make a change
`py` below is `tools\.venv\Scripts\python` on Windows or `tools/.venv/bin/python` elsewhere (set up as in .github/CONTRIBUTING.md).
1. **Find the piece** in the table below or in `src/app/MAP.md` (every file with its functions and variables). Search `src/app/js` for a name. Don't read whole folders.
2. **Edit only the pieces.** A new feature gets new files with a free number in the right place (e.g. `src/app/js/185-badges.js` + `src/app/css/155-badges.css`).
3. `py tools/build.py` builds `site/app.html` and `site/index.html`, refreshes both MAP.md files and writes the fingerprints of the pages' own scripts into `site/vercel.json`. Always commit that file together with the pages: with old fingerprints the live page stays empty.
4. `py tools/check.py` finds syntax errors in every piece, page, preview, function and SQL file, and catches hand edits to built files.
5. `py tools/test.py` runs the browser checks (headless Chrome or Edge, sample data). Add a scenario for new behaviour to `tools/tests/app-scenarios.js`; run one with `py tools/test.py <name>`; one whose name ends in `Laptop` runs at 1280 px, the others on a phone; `--shots` saves screenshots in both looks.
6. `py tools/serve.py` runs the site at http://localhost:8000 with sample data (`--live` uses the real database).
7. Database changes: read `supabase/SCHEMA.md` (steps at the top), add a new update file, then `py tools/schema.py`. Owner-facing setup steps go in `docs/SETUP.md`.
8. Changed the home page's look? `py tools/preview_image.py` redraws `site/preview.png`, the picture shown when someone shares a travelsaathi.site link.

## Where things are in the app (`src/app/js`, joined in this order)
| what | files |
| --- | --- |
| Settings (Supabase address and public key, demo fallback, maps on/off), start-up | `000-config`, `490-live-startup` (also the test hook `window.__ts`), `990-boot` |
| Icons, places and distance helpers, small utilities (`esc`, `cap`, `free`, `featureKnown`, `isDeparted`) | `010-icons`, `020-data`, `030-utils` |
| Toasts and confetti, the in-app bell | `040-toasts`, `050-notifications` |
| Top bar and tabs, router (`go`, `route`, `show`: pages are `#explore`, `#find`, …) | `060-topbar-nav`, `070-router` |
| Pool card, Home page of the app (search, your next ride, Leaving soon) | `080-pool-card`, `090-explore` |
| Address search and maps (Photon and Leaflet, free) | `110-places-maps` |
| Find a pool, Start a pool | `120-find`, `130-start` |
| **The one shared pop-up box** (`openDialog`, `closeDialog`, tickets, `dialogBusy`), join, leave, share | `140-join-leave-share` |
| Story image for Instagram with QR, phone notifications (Web Push) | `150-story-image`, `160-push` |
| Saathi Wrapped and ride history loading, ARIS "Pool full!" | `180-wrapped`, `190-aris` |
| Shared pool links (`#pool=ID`), return trip, demo co-riders | `200-shared-links`, `210-return-trip`, `220-demo-coriders` |
| My rides, pool chat and fare plan, contacts and SOS | `230-my-rides`, `240-pool-chat`, `250-contacts-safety` |
| Profile (preferences and history tabs), "Get notified" alerts, CO2 method | `260-profile`, `270-notify-alerts`, `280-co2` |
| Thanks after a ride (card on a finished ride and its chat, Profile count, join box line) and its database calls | `245-thanks`, `475-live-thanks` (CSS `105-thanks`) |
| Sign-in box, page-wide click actions, women-only check, privacy policy and terms text, contact, theme, the blush look women see | `290-sign-in`, `300-global-actions`, `310-women-check`, `320-policies`, `330-contact`, `340-theme`, `345-look` (CSS `175-blush`) |
| Admin page, only for the site owner (`#admin`, the card in Profile; made-up examples in the demo), and its database calls | `350-admin`, `485-live-admin` (CSS `155-admin`) |
| Live data (Supabase): state and modes, sign-in and phone ask, bot check at sign-in (Cloudflare Turnstile), loading the board, realtime, phone numbers, alerts, actions (join, leave, start, …), blocking, settings | `400-live-state`, `410-live-signin`, `415-live-botcheck`, `420-live-load`, `430-live-realtime`, `440-live-contacts`, `450-live-alerts`, `460-live-actions`, `470-live-blocking`, `480-live-settings` |

CSS in `src/app/css` uses the same names (`140-aris`, `150-wrapped`, …). `000-tokens-base` holds the design tokens (colours, fonts, corners, light and dark) that every other file uses; `050-home` is the app's Home page; `170-look` adds the outlines, hard shadows, the marker, the dark-mode list of light boxes and the motion; `175-blush` (loaded last) holds the softer colours women see. The home page's `src/landing/css/120-look.css` does the same there. Markup (header, page sections, dialogs, sign-in form) is in `src/app/shell.html`.

Home page: the text is all in `src/landing/shell.html`, the styles in `src/landing/css`, plus `src/landing/js/page.js` (theme switch, the hero search links, copy email) and `src/landing/js/story.js` (the "How it works" scroll story).

## Know before editing
- **One shared scope.** All app pieces run inside one function in `app.html`, joined in file-name order. Code may call anything at run time; code that runs straight away must come after what it uses.
- **Demo or live.** `LIVE.on` is false with sample data (previews, tests, serve.py) and true on the live site. A feature that needs the database checks `featureKnown("flag")`, which is true only once `db_features()` reports that flag; once the owner has run that update, remove the check and any fallback.
- **Who sees what** (update 18). A signed-in student gets every pool they're in, and the pools still to come unless someone in it blocked them or was blocked by them (`pool_on_my_board`); names only of hosts on that board, co-riders and people they blocked (`can_see_name`); numbers only while the pool's chat is open.
- **Visitors.** Signed out, the board comes from `visitor_pools()` (updates 14 and 18): only pools still to come, no women-only ones, no exact addresses, notes, train or flight numbers or hosts. Anything new that shows pool details to visitors must follow the same rule (pool cards check `me`).
- **Admin page.** Only the database decides who is an admin (`private.admins`, update 15): every `admin_*` function checks `is_admin()`, and the Admin card is only a convenience. Never put the owner’s email in the repository; they add themselves with the one line in `docs/SETUP.md`. The admin page never shows pool chats, phone numbers or emergency contacts.
- **Database triggers.** A trigger function used on several tables must not name a column that one of them lacks: PL/pgSQL fails on it even in a branch that isn't taken (update 15 broke starting, joining and chatting this way; update 16 fixed it). Read `to_jsonb(new)` instead, or write one function per table. The browser checks use a pretend database, so they can't catch this.
- **A failed load isn't "nothing there".** Tell a database error apart from an empty answer: taking a profile that didn't load as "no profile" asked students to sign up a second time, and the database refused it (fixed in v53, `authState()` "unknown").
- **Signing in and out.** Only `makeClient()` (`400-live-state`) connects to the database; a second `createClient` could let a link sign people in again. Signing out goes through `endSession()`, which removes the saved sign-in even when the server doesn't answer, and `forgetStudent()` (`290-sign-in`), which empties the page: anything new that remembers a student, in a variable or on a screen, must be cleared there.
- **Scripts in the page.** The browser runs only the scripts listed in `site/vercel.json`: no `onclick="…"` (use `addEventListener`), and a new outside file needs its full address there. `check.py` and the checks `headersApp` and `headersHome` notice a mistake.
- **Pop-ups.** Use `openDialog`/`closeDialog`. A flow that waits for the network checks `dialogIs(ticket)` before touching the box. Don't open anything while `dialogBusy()` (it also knows Wrapped and ARIS).
- **Words students see** are plain and friendly. Always pass their text through `esc()`.
- **Look and tone.** A ticket-like look (v46): a sand page (`--bg` #F2E6D6) with cream cards (`--surface` #FFFBF5); deep navy (#0A1033) only for words and the chunky outlines with their hard shadows (`--edge`, `--hard`); electric cobalt (`--cobalt` #1F4BFF) for the big panels (Home's top, the Search panel, the website hero and Safety band) and anything selected; one light orange (`--brand` #FF8133) for the logo, the marker behind one headline word (`.hl`), the + button, the main buttons and the "Your next ride" ticket. Orange always carries navy writing (`--on-brand`, 7.4 to 1); small orange words use `--brand-ink`. Bricolage Grotesque font. Green, yellow, rose and red only carry meaning; Women only is always pink. Dark mode darkens only the page and the words on it: every card, box, field, chip and button keeps its light colours, through the list at the end of `170-look.css` (app) and `120-look.css` (home page). A new piece with a light background belongs in that list. Motion is small and switched off when a phone asks for less motion. Keep screens calm: one job per screen, details as plain grey text. The app and the home page share the same tokens (`000-tokens-base.css` in each): use them, not new colours. Mascot ARIS (`aris-peace.webp`, `aris-pointing.webp`, `aris-laptop.webp`). Year-round, not festival-themed. Women-only pools are self-declared.
- **Two looks.** A signed-in student whose profile says Woman sees the blush look (v54: soft pink page, berry panels, coral buttons with navy writing); everyone else, and visitors, see the look above. `paintLook()` in `345-look` puts `data-look="blush"` on `<html>`, and `175-blush` holds its styling. Only colours and rounder cards differ, never what a page shows or does. Use the tokens and a new piece works in both looks; a colour written by hand needs a line in `175-blush` too. The look tells anyone who sees her screen that it's a woman's account, so Profile > Colours lets her pick Classic, and nothing she shares (story pictures, links, emails) may show it.
- **No secrets.** The key in `src/app/js/000-config.js` is the public publishable key. Never add service-role keys, API keys or passwords anywhere, and never use real student data in examples or tests.
- **Edge Functions** (`supabase/functions/*.ts`) are deployed by the owner in Supabase > Edge Functions, with "Verify JWT" off. Their code can't be seen from outside.
- **Line endings.** Text files are LF (`.gitattributes`), which keeps builds identical on every computer.
