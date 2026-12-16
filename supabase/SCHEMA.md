# Travel Saathi database (Supabase project `euffabiywfsfnfcwvjjg`)

The parts below "Tables" are made by `tools/schema.py` from `supabase/updates/` (setup first, then update 1, 2, …).
Don't edit them by hand: after adding an update, run the tool again.

## How it fits together
- **The site talks to Supabase with the public (publishable) key.** Every table in `public` has row security, so a visitor
  or student can only read or change what the rules below allow. Anything sensitive goes through "security definer"
  functions that check who is asking. The `private` schema can't be reached from the site at all.
- **Feature check.** On start the app calls `db_features()` to see which updates are installed (`version` plus one flag
  per feature, read in the app with `featureKnown()`). Each update raises `version` and adds its flag.
- **Settings.** Timings such as `cleanupDays`, `reminderHours` and `chatGraceHours` come from `app_settings()` /
  `setting_int(name)`, so they're changed in one place.
- **Emails and phone notifications.** Things to tell students become rows in `notifications` (and trip reminders come
  from `pool_members`). Timers run every minute and, only when something is waiting, call the Edge Functions
  `send-emails` (Resend) and `send-push` (Web Push) with a secret kept in `private.email_worker`. The functions take
  work with `email_queue_take` / `push_queue_take`, and put failures back with `email_queue_release` / `push_report`
  (tried up to 3 times; if a function stops halfway, unsent ones go back too).
- **Nightly clean-up** (`cleanup_old_data`, 21:30 UTC = 3:00 am in India): saves ride history for Wrapped
  (`archive_departed_rides`, refreshed every night until the pool is deleted), then deletes pools, chats and
  notifications older than `cleanupDays`, old reports, expired alerts, ride history and thanks older than 400 days
  and unfinished sign-ups.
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

### `public.messages` (made in setup)
Columns: `id` bigint, `pool_id` uuid, `user_id` uuid, `body` text, `created_at` timestamptz
Row security: on. Rules: "Members read their pool chat" (select, authenticated); "Members write in their pool chat" (insert, authenticated)

### `public.notifications` (made in update 5 · changed in update 6, update 10, update 11)
Columns: `id` bigint, `user_id` uuid, `kind` text, `body` text, `pool_id` uuid, `read` boolean, `created_at` timestamptz, `emailed_at` timestamptz, `pushed_at` timestamptz, `email_attempts` integer, `email_failed_at` timestamptz, `push_attempts` integer, `push_failed_at` timestamptz
Row security: on. Rules: "Students clear their own notifications" (delete, authenticated); "Students mark their own notifications" (update, authenticated); "Students see their own notifications" (select, authenticated)

### `public.pool_alerts` (made in update 5 · changed in update 7)
Columns: `id` bigint, `user_id` uuid, `direction` text, `campus` text, `hub` text, `on_date` date, `slot` text, `created_at` timestamptz, `expires_at` timestamptz, `from_name` text, `from_lat` double precision, `from_lng` double precision, `to_name` text, `to_lat` double precision, `to_lng` double precision
Row security: on. Rules: "Students remove their own alerts" (delete, authenticated); "Students see their own alerts" (select, authenticated); "Students set their own alerts" (insert, authenticated)

### `public.pool_members` (made in setup · changed in update 8, update 11)
Columns: `pool_id` uuid, `user_id` uuid, `share_phone` boolean, `joined_at` timestamptz, `reminded_at` timestamptz, `reminder_attempts` integer, `reminder_failed_at` timestamptz
Row security: on. Rules: "Members see who is in their pools" (select, authenticated); "Students change their own sharing" (update, authenticated); "Students join as themselves" (insert, authenticated); "Students leave pools" (delete, authenticated)

### `public.pools` (made in setup · changed in update 7)
Columns: `id` uuid, `host_id` uuid, `direction` text, `campus` text, `hub` text, `departs_at` timestamptz, `cab` text, `seats` integer, `fare` integer, `bags` text, `note` text, `stops` text[], `trip_code` text, `women_only` boolean, `cancelled` boolean, `members_count` integer, `created_at` timestamptz, `from_name` text, `from_address` text, `from_lat` double precision, `from_lng` double precision, `to_name` text, `to_address` text, `to_lat` double precision, `to_lng` double precision
Row security: on. Rules: "Hosts edit their own pools" (update, authenticated); "Signed-in students see pools" (select, authenticated); "Students start their own pools" (insert, authenticated)

### `public.profile_private` (made in setup · changed in update 2, update 8, update 9)
Columns: `id` uuid, `email` text, `gender` text, `phone` text, `adult_confirmed` boolean, `created_at` timestamptz, `emergency_name` text, `emergency_phone` text, `share_default` boolean, `email_alerts` boolean, `email_reminders` boolean, `email_joins` boolean
Row security: on. Rules: "Students edit their own private details" (update, authenticated); "Students see their own private details" (select, authenticated)

### `public.profiles` (made in setup)
Columns: `id` uuid, `name` text, `campus` text, `created_at` timestamptz
Row security: on. Rules: "Students can see names" (select, authenticated); "Students edit their own profile" (update, authenticated)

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

### `private.email_worker` (made in update 8 · changed in update 9)
Columns: `id` boolean, `secret` text, `url` text, `joins_since` timestamptz, `worker_version` integer

### `private.join_log` (made in update 14)
Columns: `user_id` uuid, `pool_id` uuid, `at` timestamptz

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
| `public.admin_email(p_user uuid)` → text | signed-in students | yes | One student's email, only when the site owner taps Copy email. | update 15 |
| `public.admin_overview()` → jsonb | signed-in students | yes | The numbers at the top, the weekly chart, popular routes and the health check. | update 15 |
| `public.admin_pools(p_tab text, p_search text)` → jsonb | signed-in students | yes | Every pool with its host and riders: 'up' = coming up, anything else = past and cancelled. Pools are deleted 30 days after the trip; older ones come from the ride history (kept 400 days). | update 15 |
| `public.admin_remove_pool(p_pool uuid, p_reason text)` → void | signed-in students | yes | Remove a pool that breaks the rules. Its riders, the host too, get a notice (on_pool_cancelled). | update 15 |
| `public.admin_reports(p_status text)` → jsonb | signed-in students | yes | Reports with one status ('new', 'reviewed' or 'resolved'), newest first. | update 15 |
| `public.admin_set_report(p_id bigint, p_status text, p_note text)` → void | signed-in students | yes | Mark a report reviewed or resolved (or new again), and keep a note on it. | update 15 |
| `public.admin_students(p_search text)` → jsonb | signed-in students | yes | Students: suspended ones first, then those with the most reports, then the newest. Search by name or email. | update 15 |
| `public.admin_suspend(p_user uuid, p_on boolean)` → void | signed-in students | yes | Suspend a student, or lift it. | update 15 |
| `public.app_settings()` → jsonb | anyone | no | Every limit, in one place (same as update 14, but boardDays is 7 instead of 4). | update 17 |
| `public.archive_departed_rides()` → integer | server only | yes | Keep each saved ride in step with its pool until the pool is deleted | update 13 |
| `public.before_alert()` → trigger | trigger only | yes | Limit, expiry, and filling in alerts set by an older copy of the app. | update 7 |
| `public.chat_grace()` → interval | anyone | no | How long pool chat stays open after departure. Change it here only. | update 5 |
| `public.check_join()` → trigger | trigger only | yes | The join check from the setup file, plus: nobody joins a pool where they and a member have blocked each other. | update 2 |
| `public.cleanup_old_data()` → void | server only | yes | The nightly clean-up (same as update 12, plus thanks older than 400 days). | update 17 |
| `public.create_profile(p_name text, p_campus text, p_gender text, p_adult boolean)` → void | anyone | yes | Creates a person's profile after they sign in. Only UPES student emails are accepted. | setup |
| `public.db_features()` → jsonb | anyone | yes | The app's feature check reports this update | update 17 |
| `public.email_kick()` → void | server only | yes | The timer runs this every minute. It wakes the email function only when something is waiting. | update 8 |
| `public.email_queue_release(p_secret text, p_notifications bigint[], p_reminders jsonb)` → void | server only | yes | The email function calls this when Resend says no: those emails go back in the queue (alert and join emails by notice id, reminders by pool + student). | update 11 |
| `public.email_queue_take(p_secret text, p_version integer)` → jsonb | server only | yes | Same as update 9, with the retry rules, and reminders now say whose they are (so a failed one can be put back). | update 11 |
| `public.email_work_waiting()` → boolean | server only | yes | What is waiting to be emailed (now skips what failed too often, and waits before trying again) | update 11 |
| `public.guard_gender_change()` → trigger | trigger only | yes | Women-only: no switching gender while in an upcoming women-only pool | update 5 |
| `public.guard_member_delete()` → trigger | trigger only | yes | Hosts cancel instead of leaving | update 3 |
| `public.guard_pool_update()` → trigger | trigger only | no | Cancelled pools stay cancelled (same as update 1) | update 2 |
| `public.hook_before_user_created(event jsonb)` → jsonb | server only | no | Optional sign-up check: refuses accounts for emails that aren't UPES student emails, so nobody can use your site to send codes to other people. Switch it on in Supabase: Authentication > Auth Hooks > "Before User… | update 7 |
| `public.is_admin()` → boolean | signed-in students | yes | Is the person asking on the admin list? False for everyone else, and for visitors. The app asks this to show the Admin card. | update 15 |
| `public.is_pool_member(p_pool uuid)` → boolean | anyone | yes | Helper functions | setup |
| `public.is_student()` → boolean | signed-in students | yes | Only students who finished sign-up (they have a profile) can see other students' names. Before this, anyone who signed in with any email could. | update 7 |
| `public.is_woman()` → boolean | anyone | yes |  | setup |
| `public.km_between(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)` → double precision | anyone | no | Straight-line distance in km between two map points. | update 7 |
| `public.limit_joins()` → trigger | trigger only | yes | No pool hopping: a student can join up to maxJoinsPerDay pools a day. | update 14 |
| `public.limit_messages()` → trigger | trigger only | yes |  | update 7 |
| `public.limit_pools()` → trigger | trigger only | yes | No cancel-and-post-again loops: a student can start up to maxPoolsPerDay pools a day. | update 14 |
| `public.limit_reports()` → trigger | trigger only | yes | No report floods. | update 7 |
| `public.mark_read(p_pool uuid, p_at timestamptz)` → void | signed-in students | yes |  | update 5 |
| `public.my_rides()` → jsonb | signed-in students | yes | What the app calls: your own rides (saved ones plus trips that have left but are still in the database) | update 12 |
| `public.my_thanks()` → jsonb | signed-in students | yes | Your thanks: how many you've had, what for, and whom you've thanked on recent rides (so the app shows "Thanked"). | update 17 |
| `public.on_block()` → trigger | trigger only | yes | Blocking removes the person from upcoming pools you host | update 5 |
| `public.on_fare_plan()` → trigger | trigger only | yes | Someone proposed a fare plan (same as update 5), at most one notice per co-rider every planNoticeMinutes. | update 14 |
| `public.on_member_added()` → trigger | trigger only | yes | Someone joined your pool (same as update 5), but leaving and rejoining sends no new notice. | update 14 |
| `public.on_member_removed()` → trigger | trigger only | yes | Someone left your pool, or you were removed from one (same as update 5), but leaving again after rejoining sends no new notice. | update 14 |
| `public.on_pool_cancelled()` → trigger | trigger only | yes | The host cancelled a pool you were in (same as update 5), or the site owner removed it (admin_remove_pool). | update 15 |
| `public.on_pool_posted()` → trigger | trigger only | yes | A new pool that starts and ends near an alert's places: tell that student (same as update 7), at most maxAlertNoticesPerDay times a day. | update 14 |
| `public.place_lat(p text)` → double precision | anyone | no | Approximate map points of the old fixed places. | update 7 |
| `public.place_lng(p text)` → double precision | anyone | no |  | update 7 |
| `public.place_name(p text)` → text | anyone | no | Readable names for notifications. | update 5 |
| `public.pool_chat_open(p_pool uuid)` → boolean | signed-in students | yes | Same rule as update 3, now reading the window from chat_grace(). | update 5 |
| `public.pool_contacts(p_pool uuid)` → setof record | signed-in students | yes | Phone numbers between co-riders, only when both opt in | update 3 |
| `public.pool_route(p pools)` → text | server only | no | Readable route for notifications and emails. | update 7 |
| `public.pools_fill_route()` → trigger | trigger only | no | Checks every new pool. A pool posted by an older copy of the app (still open in someone's browser) also gets the new fields filled in the same way. | update 7 |
| `public.propose_fare_plan(p_pool uuid, p_total integer, p_amounts jsonb)` → void | signed-in students | yes | Fare plans: only members of the pool, and amounts from ₹0 to ₹100000. | update 7 |
| `public.push_forget(p_secret text, p_endpoints text[])` → void | server only | yes | Forgets devices that the push service says no longer exist. | update 10 |
| `public.push_keys_get()` → jsonb | server only | yes | What the send-push function calls (only it can) | update 10 |
| `public.push_keys_init(p_public text, p_private jsonb)` → jsonb | server only | yes |  | update 10 |
| `public.push_kick()` → trigger | trigger only | yes | Send straight away: when a notice is added for someone with notifications on, wake the send-push function. A failure here never stops the notice itself from being saved. | update 10 |
| `public.push_queue_take(p_secret text)` → jsonb | server only | yes | Phone pop-ups: same idea | update 11 |
| `public.push_report(p_secret text, p_retry bigint[], p_gone text[], p_failed text[], p_ok text[])` → void | server only | yes | The push function reports back after sending: p_retry notices where no phone got it because of a temporary problem p_gone phones the push service says no longer exist p_failed phones that refused this time (forgotten… | update 11 |
| `public.push_retry()` → void | server only | yes | The every-minute backup also wakes the push function for retries. | update 11 |
| `public.refresh_members_count()` → trigger | trigger only | yes | Keeps pools.members_count correct. | setup |
| `public.refuse_suspended()` → trigger | trigger only | yes | Suspended students can't start or join pools or write in pool chats (same as update 15). The row is read as JSON, because pools has host_id and the other two tables have user_id: naming a missing column fails, even… | update 16 |
| `public.rejoined_recently(p_user uuid, p_pool uuid)` → boolean | server only | yes | Did this student already join this pool within rejoinQuietHours? (The join being made now is already in the log.) | update 14 |
| `public.remove_push_subscription(p_endpoint text)` → void | signed-in students | yes | Turn off notifications for this device. | update 10 |
| `public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)` → void | signed-in students | yes | Turn on notifications for this device (or move this device to whoever is signed in now). Up to 5 devices per student; the oldest is dropped. | update 10 |
| `public.send_test_notification()` → void | signed-in students | yes | "Send a test" in Profile: adds a notice for yourself (once a minute at most). | update 10 |
| `public.setting_int(p_key text)` → integer | anyone | no |  | update 5 |
| `public.stamp_report_review()` → trigger | trigger only | no |  | update 3 |
| `public.stops_ok(s text[])` → boolean | anyone | no | At most 3 stops of up to 40 letters each. | update 7 |
| `public.thank_rider(p_pool uuid, p_to uuid, p_kinds text[])` → void | signed-in students | yes | Thank a co-rider: both rode in the pool, it has left, at most boardDays (7) days ago. A second thanks to the same person for the same ride changes nothing and sends no second notice. | update 17 |
| `public.thanks_counts(p_users uuid[])` → jsonb | signed-in students | yes | How many thanks each of these students has had: just the numbers, and only for students who finished sign-up. | update 17 |
| `public.visitor_pools(p_since timestamptz)` → setof record | anyone | yes | The board for signed-out visitors: the same cards, without exact addresses, the note, the train or flight number or who the host is, and with map points rounded to about 1 km (enough for "near" search). Departed… | update 14 |

## Triggers

| trigger | on | when | runs | added |
| --- | --- | --- | --- | --- |
| `blocks_remove_from_hosted` | `public.blocks` | after insert | `public.on_block` | update 5 |
| `fare_plans_notify` | `public.fare_plans` | after insert or update | `public.on_fare_plan` | update 5 |
| `messages_limit` | `public.messages` | before insert | `public.limit_messages` | update 7 |
| `messages_refuse_suspended` | `public.messages` | before insert | `public.refuse_suspended` | update 15 |
| `notifications_push_kick` | `public.notifications` | after insert | `public.push_kick` | update 10 |
| `pool_alerts_before_insert` | `public.pool_alerts` | before insert | `public.before_alert` | update 5 |
| `pool_members_check_join` | `public.pool_members` | before insert | `public.check_join` | setup |
| `pool_members_guard_delete` | `public.pool_members` | before delete | `public.guard_member_delete` | update 3 |
| `pool_members_limit_joins` | `public.pool_members` | before insert | `public.limit_joins` | update 14 |
| `pool_members_notify_added` | `public.pool_members` | after insert | `public.on_member_added` | update 5 |
| `pool_members_notify_removed` | `public.pool_members` | after delete | `public.on_member_removed` | update 5 |
| `pool_members_refresh_count` | `public.pool_members` | after insert or delete | `public.refresh_members_count` | setup |
| `pool_members_refuse_suspended` | `public.pool_members` | before insert | `public.refuse_suspended` | update 15 |
| `pools_add_host` | `public.pools` | after insert | `public.add_host_as_member` | setup |
| `pools_fill_route` | `public.pools` | before insert | `public.pools_fill_route` | update 7 |
| `pools_guard_update` | `public.pools` | before update | `public.guard_pool_update` | update 2 |
| `pools_limit_per_day` | `public.pools` | before insert | `public.limit_pools` | update 14 |
| `pools_notify_alerts` | `public.pools` | after insert | `public.on_pool_posted` | update 5 |
| `pools_notify_cancelled` | `public.pools` | after update | `public.on_pool_cancelled` | update 5 |
| `pools_refuse_suspended` | `public.pools` | before insert | `public.refuse_suspended` | update 15 |
| `profile_private_guard_gender` | `public.profile_private` | before update | `public.guard_gender_change` | update 5 |
| `reports_limit` | `public.reports` | before insert | `public.limit_reports` | update 7 |
| `reports_stamp_review` | `public.reports` | before update | `public.stamp_report_review` | update 3 |

## Timers (pg_cron, times in UTC)

| job | when | what | last set in |
| --- | --- | --- | --- |
| `travel-saathi-cleanup` | `30 21 * * *` | runs `select public.cleanup_old_data()` | update 5 |
| `travel-saathi-emails` | `* * * * *` | runs `select public.email_kick()` | update 8 |
| `travel-saathi-push` | `* * * * *` | runs `select public.push_retry()` | update 10 |
