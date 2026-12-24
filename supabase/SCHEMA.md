# Travel Saathi database (Supabase project `euffabiywfsfnfcwvjjg`)

The parts below "Tables" are made by `tools/schema.py` from `supabase/updates/` (setup first, then update 1, 2, …).
Don't edit them by hand: after adding an update, run the tool again.

## How it fits together
- **The site talks to Supabase with the public (publishable) key.** Every table in `public` has row security, so a visitor
  or student can only read or change what the rules below allow. Anything sensitive goes through "security definer"
  functions that check who is asking. The `private` schema can't be reached from the site at all.
- **Who sees what** (updates 18 and 19). Women-only pools show only to women. A student sees every pool they're in, and the pools still to come unless someone in it
  blocked them or was blocked by them (`pool_on_my_board`); and the names of hosts on that board, co-riders and people
  they blocked (`can_see_name`). Visitors only get `visitor_pools()`. A new table or function that shows a student's
  pool, name or number must keep to the same rules (`is_student`, `is_suspended`, `blocked_either_way`).
- **Who's waiting for a trip** (update 21). `students_waiting()` tells a signed-in student how many others set an alert
  for such a trip and have no ride that way on that day yet: a number, never who. Only alerts between two common places
  count (`common_place`, the same list as `SPOTS` in the app), and a block makes no difference to the number: otherwise
  it would show where somebody lives, or when they travel.
- **Feature check.** On start the app calls `db_features()` to see which updates are installed (`version` plus one flag
  per feature, read in the app with `featureKnown()` or `hasFeature()`). Each update raises `version` and adds its flag.
- **Settings.** Timings such as `cleanupDays`, `reminderHours` and `chatGraceHours` come from `app_settings()` /
  `setting_int(name)`, so they're changed in one place.
- **Emails and phone notifications.** Things to tell students become rows in `notifications` (and trip reminders come
  from `pool_members`). Timers run every minute and, only when something is waiting, call the Edge Functions
  `send-emails` (Resend) and `send-push` (Web Push) with a secret kept in `private.email_worker`. The functions take
  work with `email_queue_take` / `push_queue_take`, and put failures back with `email_queue_release` / `push_report`
  (tried up to 3 times; if a function stops halfway, unsent ones go back too). Chat messages ring on phones without a
  row in `notifications`: `private.chat_rings` says when each student's phone is due (update 20).
- **A pool's time** changes only through `change_pool_time()` (update 20). `pools.moves` keeps the times before,
  `pool_members.time_ok` the time each rider agreed to.
- **Nightly clean-up** (`cleanup_old_data`, 21:30 UTC = 3:00 am in India): saves ride history for Wrapped
  (`archive_departed_rides`, refreshed every night until the pool is deleted), then deletes pools, chats and
  notifications older than `cleanupDays`, old reports and dates of gender changes, expired alerts, ride history and
  thanks older than 400 days and unfinished sign-ups.
- **Edge Functions** live in `supabase/functions/`. They are pasted into Supabase > Edge Functions with "Verify JWT" off.

## How to add a database update
1. New file `supabase/updates/supabase-update-N.sql`, written like the others: a short plain-words header, a check that
   update N-1 ran, everything between `begin;` and `commit;`, and safe to run twice (`if not exists`, `create or replace`).
2. In it, re-create `db_features()` with `'version', N` and a new flag for the feature; the app checks the flag.
3. Run `tools\.venv\Scripts\python tools\schema.py` (refreshes this file) and `tools\.venv\Scripts\python tools\check.py`.
4. Add an "Update N" section to `docs/SETUP.md` (the owner's guide), and pack `tools/build.py --zip updateN` (plus `--functions` if they changed).
5. After the user runs it, check from outside: `db_features()` shows version N, and private data still refuses the public key.

## Tables

### `public.blocks` (made in update 2)
Columns: `blocker_id` uuid, `blocked_id` uuid, `created_at` timestamptz
Row security: on. Rules: "Students block as themselves" (insert, authenticated); "Students see their own blocks" (select, authenticated); "Students unblock" (delete, authenticated)

### `public.chat_reads` (made in update 5)
Columns: `user_id` uuid, `pool_id` uuid, `last_read_at` timestamptz
Row security: on. Rules: "Students see their own read state" (select, authenticated)

### `public.fare_plans` (made in update 1 · changed in update 2)
Columns: `pool_id` uuid, `total` integer, `amounts` jsonb, `proposed_by` uuid, `accepted` uuid[], `updated_at` timestamptz, `version` integer
Row security: on. Rules: "Members see their pool's fare plan" (select, authenticated)

### `public.messages` (made in setup · changed in update 19)
Columns: `id` bigint, `pool_id` uuid, `user_id` uuid, `body` text, `created_at` timestamptz, `ref` uuid
Row security: on. Rules: "Members read their pool chat" (select, authenticated); "Members write in their pool chat" (insert, authenticated)

### `public.notifications` (made in update 5 · changed in update 6, update 10, update 11)
Columns: `id` bigint, `user_id` uuid, `kind` text, `body` text, `pool_id` uuid, `read` boolean, `created_at` timestamptz, `emailed_at` timestamptz, `pushed_at` timestamptz, `email_attempts` integer, `email_failed_at` timestamptz, `push_attempts` integer, `push_failed_at` timestamptz
Row security: on. Rules: "Students clear their own notifications" (delete, authenticated); "Students mark their own notifications" (update, authenticated); "Students see their own notifications" (select, authenticated)

### `public.pool_alerts` (made in update 5 · changed in update 7)
Columns: `id` bigint, `user_id` uuid, `direction` text, `campus` text, `hub` text, `on_date` date, `slot` text, `created_at` timestamptz, `expires_at` timestamptz, `from_name` text, `from_lat` double precision, `from_lng` double precision, `to_name` text, `to_lat` double precision, `to_lng` double precision
Row security: on. Rules: "Students remove their own alerts" (delete, authenticated); "Students see their own alerts" (select, authenticated); "Students set their own alerts" (insert, authenticated)

### `public.pool_members` (made in setup · changed in update 8, update 11, update 20)
Columns: `pool_id` uuid, `user_id` uuid, `share_phone` boolean, `joined_at` timestamptz, `reminded_at` timestamptz, `reminder_attempts` integer, `reminder_failed_at` timestamptz, `rung_at` timestamptz, `time_ok` timestamptz
Row security: on. Rules: "Members see who is in their pools" (select, authenticated); "Students change their own sharing" (update, authenticated); "Students join as themselves" (insert, authenticated); "Students leave pools" (delete, authenticated)

### `public.pools` (made in setup · changed in update 7, update 19, update 20)
Columns: `id` uuid, `host_id` uuid, `direction` text, `campus` text, `hub` text, `departs_at` timestamptz, `cab` text, `seats` integer, `fare` integer, `bags` text, `note` text, `stops` text[], `trip_code` text, `women_only` boolean, `cancelled` boolean, `members_count` integer, `created_at` timestamptz, `from_name` text, `from_address` text, `from_lat` double precision, `from_lng` double precision, `to_name` text, `to_address` text, `to_lat` double precision, `to_lng` double precision, `ref` uuid, `moves` jsonb
Row security: on. Rules: "Hosts edit their own pools" (update, authenticated); "Students see open pools and their own" (select, authenticated); "Students start their own pools" (insert, authenticated)

### `public.profile_private` (made in setup · changed in update 2, update 8, update 9, update 20)
Columns: `id` uuid, `email` text, `gender` text, `phone` text, `adult_confirmed` boolean, `created_at` timestamptz, `emergency_name` text, `emergency_phone` text, `share_default` boolean, `email_alerts` boolean, `email_reminders` boolean, `email_joins` boolean, `push_messages` boolean
Row security: on. Rules: "Students edit their own private details" (update, authenticated); "Students see their own private details" (select, authenticated)

### `public.profiles` (made in setup)
Columns: `id` uuid, `name` text, `campus` text, `created_at` timestamptz
Row security: on. Rules: "Students edit their own profile" (update, authenticated); "Students see names of people they ride with" (select, authenticated)

### `public.push_subscriptions` (made in update 10 · changed in update 11)
Columns: `endpoint` text, `user_id` uuid, `p256dh` text, `auth` text, `created_at` timestamptz, `updated_at` timestamptz, `fail_count` integer
Row security: on. No rules: only functions reach it.

### `public.reports` (made in setup · changed in update 3)
Columns: `id` bigint, `reporter_id` uuid, `pool_id` uuid, `about_id` uuid, `reason` text, `details` text, `created_at` timestamptz, `status` text, `reviewed_at` timestamptz, `admin_note` text
Row security: on. Rules: "Students send reports" (insert, authenticated)

### `public.ride_history` (made in update 12)
Columns: `user_id` uuid, `pool_id` uuid, `departs_at` timestamptz, `from_name` text, `to_name` text, `from_lat` double precision, `from_lng` double precision, `to_lat` double precision, `to_lng` double precision, `cab` text, `riders` integer, `fare` integer, `was_host` boolean, `women_only` boolean, `saved_at` timestamptz
Row security: on. No rules: only functions reach it.

### `public.thanks` (made in update 17)
Columns: `from_id` uuid, `to_id` uuid, `pool_id` uuid, `departs_at` timestamptz, `kinds` text[], `created_at` timestamptz
Row security: on. No rules: only functions reach it.

### `private.admins` (made in update 15)
Columns: `user_id` uuid, `added_at` timestamptz

### `private.chat_rings` (made in update 20)
Columns: `user_id` uuid, `pool_id` uuid, `due_at` timestamptz, `rang_at` timestamptz, `attempts` smallint

### `private.deleted_accounts` (made in update 22)
Columns: `id` bigint, `user_id` uuid, `at` timestamptz, `name` text, `email` text, `pools` jsonb, `reports` bigint[], `salt` text, `email_mark` text, `gender_mark` text, `blocked` uuid[], `blocked_by` uuid[], `gender_changes` timestamptz[], `suspended_since` timestamptz

### `private.email_worker` (made in update 8 · changed in update 9, update 19, update 20)
Columns: `id` boolean, `secret` text, `url` text, `joins_since` timestamptz, `worker_version` integer, `cancels_since` timestamptz, `push_version` smallint

### `private.gender_changes` (made in update 18)
Columns: `id` bigint, `user_id` uuid, `at` timestamptz

### `private.join_log` (made in update 14)
Columns: `user_id` uuid, `pool_id` uuid, `at` timestamptz

### `private.left_riders` (made in update 18)
Columns: `id` bigint, `pool_id` uuid, `user_id` uuid, `joined_at` timestamptz, `left_at` timestamptz

### `private.push_keys` (made in update 10)
Columns: `id` boolean, `public_key` text, `private_jwk` jsonb, `created_at` timestamptz

### `private.suspensions` (made in update 15)
Columns: `user_id` uuid, `since` timestamptz

## Functions

Who can call (with the site's public key): **anyone** (also signed-out visitors), **signed-in students**, **server only** (timers, Edge Functions, other database code) or **trigger only**. Functions that run as owner still check inside who is asking (for example `auth.uid()`).

| function | who can call | runs as owner | what it does | last changed |
| --- | --- | --- | --- | --- |
| `public.accept_fare_plan(p_pool uuid, p_version integer)` → void | signed-in students | yes |  | update 2 |
| `public.add_host_as_member()` → trigger | trigger only | yes | The person who starts a pool is its first member. | setup |
| `public.admin_email(p_user uuid)` → text | signed-in students | yes | An email address for the owner (same as update 15). New: of a deleted account too, as long as it's kept. | update 22 |
| `public.admin_overview()` → jsonb | signed-in students | yes | The numbers at the top, the weekly chart, popular routes and the health check. | update 15 |
| `public.admin_pools(p_tab text, p_search text)` → jsonb | signed-in students | yes | All pools (same as update 15). New: who was on a ride and has deleted their account since, as long as their name is kept. | update 22 |
| `public.admin_remove_pool(p_pool uuid, p_reason text)` → void | signed-in students | yes | Remove a pool that breaks the rules. Its riders, the host too, get a notice (on_pool_cancelled). | update 15 |
| `public.admin_reports(p_status text)` → jsonb | signed-in students | yes | Reports (same as update 19). New: when the student a report is about has deleted their account, their name still stands there; a report about nobody in particular says who of that pool has deleted theirs. | update 22 |
| `public.admin_set_report(p_id bigint, p_status text, p_note text)` → void | signed-in students | yes | Mark a report reviewed or resolved (or new again), and keep a note on it. | update 15 |
| `public.admin_students(p_search text)` → jsonb | signed-in students | yes | Admin page, Students (same as update 15, plus how often the gender was changed and when last). | update 18 |
| `public.admin_suspend(p_user uuid, p_on boolean)` → void | signed-in students | yes | Suspending (same as update 18). New: a deleted account can be suspended too. It counts as soon as they sign up again. | update 22 |
| `public.agree_to_time(p_pool uuid, p_time timestamptz)` → void | signed-in students | yes | A rider says yes to the new time (saying no is leaving the pool). With the last yes the host hears that it works for everyone. | update 20 |
| `public.alert_fits(p_date date, p_slot text, p_at timestamptz)` → boolean | server only | no | Does an alert's day and time of day fit this time? | update 20 |
| `public.app_settings()` → jsonb | anyone | no | All limits in one place (four new ones) | update 20 |
| `public.archive_departed_rides()` → integer | server only | yes | Every trip that has left goes into the history (same as update 13). New: a pool may have no host any more. | update 22 |
| `public.bare_letters(p_text text)` → text | server only | no | Plain small letters without accents, joiners or signs, to compare a name with ours. | update 18 |
| `public.before_account_deleted()` → trigger | trigger only | yes | Runs just before a profile is deleted, whoever deletes the account: the student in the app, or you in Supabase. | update 22 |
| `public.before_alert()` → trigger | trigger only | yes | Limit, expiry, and filling in alerts set by an older copy of the app. | update 7 |
| `public.blocked_either_way(p_a uuid, p_b uuid)` → boolean | server only | yes | Has one of these two blocked the other? | update 18 |
| `public.can_see_name(p_user uuid)` → boolean | signed-in students | yes | Hosts of pools on your board, people in a pool with you (also after they left, and whoever wrote in its chat) and people you blocked. | update 18 |
| `public.change_pool_time(p_pool uuid, p_was timestamptz, p_to timestamptz)` → void | signed-in students | yes | The host moves the pool. p_was: the time it had on the host's screen. Asking twice for the same time does it once. | update 20 |
| `public.chat_grace()` → interval | anyone | no | How long pool chat stays open after departure. Change it here only. | update 5 |
| `public.check_join()` → trigger | trigger only | yes | May someone join? (Same as update 18, plus the time they join for.) | update 20 |
| `public.clean_pool_words()` → trigger | trigger only | yes | The words of a new pool. (Runs before pools_fill_route, which adds place names to pools posted by a very old copy of the app.) | update 18 |
| `public.clean_profile_name()` → trigger | trigger only | yes | A student's name, checked at sign-up and whenever it changes. Names already in use stay until they are changed. | update 18 |
| `public.clean_words(p_text text)` → text | server only | no | One line of text without invisible or direction-changing characters. (The two joiners Hindi and emoji need stay.) | update 18 |
| `public.cleanup_old_data()` → void | server only | yes | Same as update 18. New: deleted accounts. The name goes first; the scrambled note later, unless they were suspended. | update 22 |
| `public.clock_words(p_at timestamptz)` → text | server only | no | "4:30 pm" and "Thu 24 Dec", in India. | update 20 |
| `public.common_place(p_lat double precision, p_lng double precision)` → boolean | server only | no | Is this one of the app's common places? The same list as SPOTS in src/app/js/020-data.js, with the same map points: whoever picks one of them there gets exactly this point. (50 metres off is still the same place.)… | update 21 |
| `public.create_profile(p_name text, p_campus text, p_gender text, p_adult boolean)` → void | anyone | yes | Signing up (same as update 18). New: whoever deleted an account and comes back with the same email starts with an empty profile, but blocks, reports, the dates of gender changes and a suspension count again. And a… | update 22 |
| `public.day_words(p_at timestamptz)` → text | server only | no |  | update 20 |
| `public.db_features()` → jsonb | anyone | yes | What the app asks on start | update 22 |
| `public.delete_my_account()` → void | signed-in students | yes | "Delete my account" in Profile. Asked a second time, when the first answer got lost, it's simply done. | update 22 |
| `public.email_kick()` → void | server only | yes | The timer runs this every minute. It wakes the email function only when something is waiting. | update 8 |
| `public.email_queue_release(p_secret text, p_notifications bigint[], p_reminders jsonb)` → void | server only | yes | The email function calls this when Resend says no: those emails go back in the queue (alert and join emails by notice id, reminders by pool + student). | update 11 |
| `public.email_queue_take(p_secret text, p_version integer)` → jsonb | server only | yes | The email function takes its work here (same as update 19, plus these for version 4 of the function). | update 20 |
| `public.email_work_waiting()` → boolean | server only | yes | Is anything waiting to be emailed? (Same as update 19, plus these.) | update 20 |
| `public.guard_gender_change()` → trigger | trigger only | yes | Someone in an upcoming women-only pool can't switch until they leave it (same as update 5), and each change leaves its date. | update 18 |
| `public.guard_member_delete()` → trigger | trigger only | yes | Hosts cancel instead of leaving | update 3 |
| `public.guard_pool_update()` → trigger | trigger only | no | Cancelled pools stay cancelled (same as update 1) | update 2 |
| `public.hook_before_user_created(event jsonb)` → jsonb | server only | no | The sign-up check Supabase asks before it makes an account (Authentication > Hooks > Before User Created). | update 18 |
| `public.is_admin()` → boolean | signed-in students | yes | Is the person asking on the admin list? False for everyone else, and for visitors. The app asks this to show the Admin card. | update 15 |
| `public.is_pool_member(p_pool uuid)` → boolean | anyone | yes | Helper functions | setup |
| `public.is_student()` → boolean | signed-in students | yes | A student: finished sign-up, and still signs in with a UPES student email. | update 18 |
| `public.is_suspended(p_user uuid)` → boolean | server only | yes | Small questions the rules below ask (not reachable from the website) | update 18 |
| `public.is_woman()` → boolean | anyone | yes |  | setup |
| `public.km_between(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)` → double precision | anyone | no | Straight-line distance in km between two map points. | update 7 |
| `public.limit_blocks()` → trigger | trigger only | yes | Blocking (same as update 18). New: the blocks of an account that comes back are put back without asking. | update 22 |
| `public.limit_joins()` → trigger | trigger only | yes | No pool hopping: a student can join up to maxJoinsPerDay pools a day. | update 14 |
| `public.limit_messages()` → trigger | trigger only | yes |  | update 7 |
| `public.limit_pools()` → trigger | trigger only | yes | No cancel-and-post-again loops: a student can start up to maxPoolsPerDay pools a day. | update 14 |
| `public.limit_reports()` → trigger | trigger only | yes | Reports (same daily limit as update 7): about a pool you were in, and a person who was in it. | update 18 |
| `public.looks_official(p_name text)` → boolean | server only | no | A person's name that looks like the site, its staff or the university, or mixes alphabets to look like it. | update 18 |
| `public.mark_read(p_pool uuid, p_at timestamptz)` → void | signed-in students | yes |  | update 5 |
| `public.mentions_us(p_text text)` → boolean | server only | no | "Travel Saathi" in any spelling, or "Saathi team", "Saathi support", … | update 18 |
| `public.my_data()` → jsonb | signed-in students | yes | Everything about the student who asks; the app makes a page of it that anybody can read. Not in it: what others wrote or sent about them (reports, who blocked them, others' messages), because that would put those… | update 22 |
| `public.my_rides()` → jsonb | signed-in students | yes | A student's own rides (same as update 12). New: a pool may have no host any more. | update 22 |
| `public.my_thanks()` → jsonb | signed-in students | yes | Your thanks: how many you've had, what for, and whom you've thanked on recent rides (so the app shows "Thanked"). | update 17 |
| `public.on_block()` → trigger | trigger only | yes | Blocking removes the person from upcoming pools you host | update 5 |
| `public.on_fare_plan()` → trigger | trigger only | yes | A new or changed fare plan (same as update 14, plus the daily limit, and no notice between people where one blocked the other). | update 18 |
| `public.on_member_added()` → trigger | trigger only | yes | Someone joined your pool (same as update 5), but leaving and rejoining sends no new notice. | update 14 |
| `public.on_member_left()` → trigger | trigger only | yes | Remember who left (not when the pool or the account itself is being deleted). | update 18 |
| `public.on_member_removed()` → trigger | trigger only | yes | Someone left a pool (same as update 18). New: nothing is told about a ride that has left already; no seat opens up there. | update 22 |
| `public.on_message_sent()` → trigger | trigger only | yes | A new message. The phone is told four seconds later: by then a co-rider who has the chat open has read it, two messages in a row ring once, and a pool that is cancelled right after the host's reason rings only as… | update 20 |
| `public.on_pool_cancelled()` → trigger | trigger only | yes | A pool was cancelled: by its host, by the site owner (admin_remove_pool), or because its host was suspended (admin_suspend). | update 18 |
| `public.on_pool_posted()` → trigger | trigger only | yes | A new pool that starts and ends near an alert's places (same as update 14, but not for a suspended student, and not when one of the two blocked the other). | update 20 |
| `public.on_report_sent()` → trigger | trigger only | yes | Tells everyone on the admin list. Always the same words: a report can hold any text, and a phone shows a notice on its locked screen. If the notice can't be written, the report itself still arrives. | update 19 |
| `public.place_lat(p text)` → double precision | anyone | no | Approximate map points of the old fixed places. | update 7 |
| `public.place_lng(p text)` → double precision | anyone | no |  | update 7 |
| `public.place_name(p text)` → text | anyone | no | Readable names for notifications. | update 5 |
| `public.plain_words(p_text text)` → text | server only | no | The same, and nothing a phone or mail app would turn into a link: "site.com" becomes "site. com". | update 18 |
| `public.pool_chat_open(p_pool uuid)` → boolean | signed-in students | yes | Same rule as update 3, now reading the window from chat_grace(). | update 5 |
| `public.pool_contacts(p_pool uuid)` → setof record | signed-in students | yes | A co-rider's number shows when you both share, you have added your own number, the pool's chat is still open, neither of you blocked the other and you aren't suspended. | update 18 |
| `public.pool_end(p pools, p_which text)` → text | server only | no | Where a pool starts ('from') or goes ('to'), short and cleaned, as in every notice. | update 20 |
| `public.pool_on_my_board(p_pool uuid)` → boolean | signed-in students | yes | An upcoming pool on this student's board (same as update 18, but a women-only one only for a woman). The rule of the pools table and the one for names (can_see_name) both ask this, so the host's name goes with the pool. | update 19 |
| `public.pool_route(p pools)` → text | server only | no | Readable route for notices (same as update 7, but plain words, and long place names are shortened). | update 18 |
| `public.pools_fill_route()` → trigger | trigger only | no | Checks every new pool. A pool posted by an older copy of the app (still open in someone's browser) also gets the new fields filled in the same way. | update 7 |
| `public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)` → void | signed-in students | yes | Set or change the fare plan (same as update 18). New: whoever has deleted their account since still has a share of that ride. | update 22 |
| `public.push_forget(p_secret text, p_endpoints text[])` → void | server only | yes | Forgets devices that the push service says no longer exist. | update 10 |
| `public.push_keys_get()` → jsonb | server only | yes | What the send-push function calls (only it can) | update 10 |
| `public.push_keys_init(p_public text, p_private jsonb)` → jsonb | server only | yes |  | update 10 |
| `public.push_kick()` → trigger | trigger only | yes | A new notice wakes it (same as update 10). | update 20 |
| `public.push_queue_take(p_secret text, p_version integer)` → jsonb | server only | yes |  | update 20 |
| `public.push_report(p_secret text, p_retry bigint[], p_gone text[], p_failed text[], p_ok text[], p_chats jsonb)` → void | server only | yes |  | update 20 |
| `public.push_retry()` → void | server only | yes | Every minute: reminders that are due, and whatever still waits for a phone (update 11, plus reminders and messages). | update 20 |
| `public.refresh_members_count()` → trigger | trigger only | yes | The number of riders (same as setup). New: a ride that has left keeps its number when an account is deleted, so the history and the CO2 of the others stay right. (Pools still to come were left before that, in… | update 22 |
| `public.refuse_suspended()` → trigger | trigger only | yes | Suspended students can't start or join pools or write in pool chats (same as update 15). The row is read as JSON, because pools has host_id and the other two tables have user_id: naming a missing column fails, even… | update 16 |
| `public.rejoined_recently(p_user uuid, p_pool uuid)` → boolean | server only | yes | Did this student already join this pool within rejoinQuietHours? (The join being made now is already in the log.) | update 14 |
| `public.remove_push_subscription(p_endpoint text)` → void | signed-in students | yes | Turn off notifications for this device. | update 10 |
| `public.riders_who_left(p_pool uuid)` → setof record | signed-in students | yes | For someone in the pool: who left it since they joined. The Safety centre lists them. | update 18 |
| `public.ring_reminders()` → void | server only | yes | For the same rides as the reminder email, and only for students with a phone that can ring. The notice also stands in the app. | update 20 |
| `public.rode_together(p_a uuid, p_b uuid)` → boolean | server only | yes | Were these two in the same pool at the same time, now or before one of them left? | update 18 |
| `public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)` → void | signed-in students | yes | Turn on notifications for this device (or move this device to whoever is signed in now). Up to 5 devices per student; the oldest is dropped. | update 10 |
| `public.scrambled(p_salt text, p_words text)` → text | server only | no | Words that can't be read any more, only compared with the same words. Every account has a salt of its own. | update 22 |
| `public.send_test_notification()` → void | signed-in students | yes | "Send a test" in Profile (same as update 10, with messages in its words). | update 20 |
| `public.setting_int(p_key text)` → integer | anyone | no |  | update 5 |
| `public.short_place(p_text text)` → text | server only | no | A place name short enough for a notice. | update 18 |
| `public.stamp_report_review()` → trigger | trigger only | no |  | update 3 |
| `public.stops_ok(s text[])` → boolean | anyone | no | At most 3 stops of up to 40 letters each. | update 7 |
| `public.students_waiting(p_from_lat double precision, p_from_lng double precision, p_to_lat double precision, p_to_lng double precision, p_at timestamptz, p_women boolean)` → integer | signed-in students | yes | How many students would hear of a pool like this one and still need it. Who hears of a pool is decided in tell_alerts() (update 20); here it's the same, except for three things: * Only alerts between two common… | update 21 |
| `public.tell_alerts(p_pool pools, p_was timestamptz, p_again uuid[])` → void | server only | yes | Tells students whose alert fits this pool (update 18). p_was: the pool has moved from that time. Then only those whose alert didn't fit before (or p_again: who hadn't read the notice with the old time yet), who… | update 20 |
| `public.thank_rider(p_pool uuid, p_to uuid, p_kinds text[])` → void | signed-in students | yes | Thank a co-rider (same as update 17, but not while suspended, and a long place name is shortened). | update 18 |
| `public.thanks_counts(p_users uuid[])` → jsonb | signed-in students | yes | How many thanks each of these students has had: just the numbers, and only for students who finished sign-up. | update 17 |
| `public.visitor_pools(p_since timestamptz)` → setof record | anyone | yes | The board for signed-out visitors (same as update 14, but upcoming pools only, and none that are women-only). | update 18 |
| `public.wake_push()` → void | server only | yes | Wakes the send-push function. If that fails, the timer tries again within a minute. | update 20 |
| `public.was_in_pool(p_user uuid, p_pool uuid)` → boolean | server only | yes | Is this person in the pool, or were they in it before they left? | update 18 |
| `public.without_house_number(p_name text)` → text | server only | no | "12/3 Rajpur Road" becomes "Rajpur Road". | update 22 |

## Triggers

| trigger | on | when | runs | added |
| --- | --- | --- | --- | --- |
| `blocks_limit` | `public.blocks` | before insert | `public.limit_blocks` | update 18 |
| `blocks_remove_from_hosted` | `public.blocks` | after insert | `public.on_block` | update 5 |
| `fare_plans_notify` | `public.fare_plans` | after insert or update | `public.on_fare_plan` | update 5 |
| `messages_limit` | `public.messages` | before insert | `public.limit_messages` | update 7 |
| `messages_refuse_suspended` | `public.messages` | before insert | `public.refuse_suspended` | update 15 |
| `messages_ring` | `public.messages` | after insert | `public.on_message_sent` | update 20 |
| `notifications_push_kick` | `public.notifications` | after insert | `public.push_kick` | update 10 |
| `pool_alerts_before_insert` | `public.pool_alerts` | before insert | `public.before_alert` | update 5 |
| `pool_members_check_join` | `public.pool_members` | before insert | `public.check_join` | setup |
| `pool_members_guard_delete` | `public.pool_members` | before delete | `public.guard_member_delete` | update 3 |
| `pool_members_limit_joins` | `public.pool_members` | before insert | `public.limit_joins` | update 14 |
| `pool_members_notify_added` | `public.pool_members` | after insert | `public.on_member_added` | update 5 |
| `pool_members_notify_removed` | `public.pool_members` | after delete | `public.on_member_removed` | update 5 |
| `pool_members_refresh_count` | `public.pool_members` | after insert or delete | `public.refresh_members_count` | setup |
| `pool_members_refuse_suspended` | `public.pool_members` | before insert | `public.refuse_suspended` | update 15 |
| `pool_members_remember_left` | `public.pool_members` | after delete | `public.on_member_left` | update 18 |
| `pools_add_host` | `public.pools` | after insert | `public.add_host_as_member` | setup |
| `pools_clean_words` | `public.pools` | before insert | `public.clean_pool_words` | update 18 |
| `pools_fill_route` | `public.pools` | before insert | `public.pools_fill_route` | update 7 |
| `pools_guard_update` | `public.pools` | before update | `public.guard_pool_update` | update 2 |
| `pools_limit_per_day` | `public.pools` | before insert | `public.limit_pools` | update 14 |
| `pools_notify_alerts` | `public.pools` | after insert | `public.on_pool_posted` | update 5 |
| `pools_notify_cancelled` | `public.pools` | after update | `public.on_pool_cancelled` | update 5 |
| `pools_refuse_suspended` | `public.pools` | before insert | `public.refuse_suspended` | update 15 |
| `profile_private_guard_gender` | `public.profile_private` | before update | `public.guard_gender_change` | update 5 |
| `profiles_before_delete` | `public.profiles` | before delete | `public.before_account_deleted` | update 22 |
| `profiles_clean_name` | `public.profiles` | before insert or update | `public.clean_profile_name` | update 18 |
| `reports_limit` | `public.reports` | before insert | `public.limit_reports` | update 7 |
| `reports_stamp_review` | `public.reports` | before update | `public.stamp_report_review` | update 3 |
| `reports_tell_owner` | `public.reports` | after insert | `public.on_report_sent` | update 19 |

## Timers (pg_cron, times in UTC)

| job | when | what | last set in |
| --- | --- | --- | --- |
| `travel-saathi-cleanup` | `30 21 * * *` | runs `select public.cleanup_old_data()` | update 5 |
| `travel-saathi-emails` | `* * * * *` | runs `select public.email_kick()` | update 8 |
| `travel-saathi-push` | `* * * * *` | runs `select public.push_retry()` | update 10 |
