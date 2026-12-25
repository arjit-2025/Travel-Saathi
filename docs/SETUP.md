# Running Travel Saathi: the owner's setup guide

This guide is for whoever runs the live site: the Supabase project, Vercel and the email service. Contributors don't need it; see [CONTRIBUTING.md](../.github/CONTRIBUTING.md).

Where things are:
- The website is in `site/`. Its `app.html` and `index.html` are built from `src/app/` and `src/landing/` with `tools/build.py`.
- Database files (`supabase-setup.sql`, `supabase-update-N.sql`) are in `supabase/updates/`, and the email and notification functions (`send-emails.ts`, `send-push.ts`) in `supabase/functions/`.
- What the database holds today is described in [supabase/SCHEMA.md](../supabase/SCHEMA.md).

## What is real now

- **Sign-in, profiles, pools, joining and pool chat are real.** They are saved in your Supabase database (project `euffabiywfsfnfcwvjjg`).
- **Suggestions** open your Google Form, and **Contact** shows your email (slamshorts33@gmail.com).
- **Phone numbers** are shared between co-riders when both opt in (needs database update 3).
- **Alerts** ("Get notified") show in the app when a matching pool is posted (needs database update 5).
- **Pickup and drop-off can be any address**, searched with free OpenStreetMap services, with a map to drag the pin (needs database update 7). No key, account or payment needed.
- **Share on WhatsApp:** every pool has a share button that sends the pool's own link (`app.html#pool=...`). Opening the link shows that pool with a Join button.
- **Alert emails and trip reminders** (needs database update 8 and the `send-emails` function; see below).
- **"Someone joined your pool" emails** for hosts (needs database update 9 and the newer `send-emails.ts`; see below).
- **An email when a ride is off** (needs database update 19 and the newest `send-emails.ts`; see below), or moved to another time (update 20).
- **Phone notifications** (pop-ups on the phone when someone joins your pool and more; needs database update 10 and the `send-push` function; see below). With update 20 also for messages in the pool chat, and two hours before a ride.
- **The host can change a pool's time** (needs database update 20; see below).
- **How many students are waiting for a trip** shows to whoever starts a pool (needs database update 21; see below).
- **"How it works" on the home page is a scroll story:** as visitors scroll, a cab drives from UPES to the city, each stop lights up a step, and ARIS waves at the end. On phones the cab follows the scroll down a road beside the steps. People who turn off animations see the finished picture. Nothing to set up.
- **The example pool on the home page** is still an example.

If the app can't reach the database, it shows a yellow strip saying so and an empty board.

## Database update to run once

Run every update below, in order, before students use the site. The app expects all of them: since app v50 it no longer works around a missing one.

Run `supabase-update-2.sql` the same way you ran the setup file: Supabase, **SQL Editor**, **New query**, paste the whole file, **Run**. It includes everything from update 1, so you don't need to run update 1 separately.

It adds:
- saved emergency contacts and profile settings
- saved blocks, so blocked students can't join pools you're in
- the shared fare plan, where agreeing only counts for the version you saw
- a nightly clean-up that deletes pools and chats 30 days after the trip, and reports after a year

Then run `supabase-update-3.sql` the same way. It adds:
- hosts cancel their pool instead of leaving it
- the departure time can't be changed after posting (since update 20 the host can move it, with rules)
- pool chat stays open until 6 hours after departure, and closes straight away for a cancelled pool
- report statuses and an `all_reports` list for you
- phone sharing between co-riders when both opt in

Then run `supabase-update-4.sql`. It lets the database tell the app which features are installed, and keeps the 6-hour chat window in one place (`chat_grace()`).

Then run `supabase-update-5.sql`. It adds:
- one place for every time limit: the `app_settings()` function at the top of the file (chat window, "Boarding" time, clean-up days and more). To change a limit, see "Changing a limit" below.
- notifications and "which messages you've read", stored in the database so they're the same on every device
- in-app alerts for "Get notified"
- women-only: someone in an upcoming women-only pool can't switch their gender until they leave it
- blocking someone removes them from upcoming pools you host
- sign-ups that never finish a profile are deleted after 7 days

Then run `supabase-update-6.sql` (it marks which alerts were emailed) and `supabase-update-7.sql`. Update 7 adds:
- any address as pickup or drop-off, saved with its place on the map
- your old pools and alerts get the map points of their old places
- alerts match pools that start and end within 3 km of the alert's places
- the time limits now live at the top of update 7 (`app_settings()`), plus `matchKm`, the "near" distance. To change one, see "Changing a limit" below.

Update 7 also adds safety rules: only students who finished sign-up can see other students' names; limits on upcoming pools per host (5), chat messages per minute (20) and reports per day (10); at most 3 stops; pools at most 60 days ahead; fare plans may only list members of the pool. The numbers are in `app_settings()` at the top of the file.

## One safety switch to turn on (after update 7)

This stops anyone from using your site to send sign-in codes to emails that aren't UPES student emails (which would use up your email allowance and could get your domain marked as spam).

1. In Supabase, open **Authentication**, then **Auth Hooks** (it may be under **Configuration**, or called **Hooks**).
2. Click **Add hook** (or **Add a new hook**) and choose **Before User Created**.
3. Choose **Postgres** as the type, schema `public`, function `hook_before_user_created`.
4. Click **Create** or **Save**, and make sure the hook is switched on.
5. Check it by looking: the hook stays in that list, marked as enabled. Trying a Gmail address on the site tells you nothing, because the app itself refuses it before Supabase is asked. A `@stu.upes.ac.in` email should still get its code.

Since update 18 the hook also refuses addresses with a "+" part (`name+2@stu.upes.ac.in`). They arrive in the same mailbox, so they gave one person several accounts.

If you don't see **Before User Created** in the list, skip this. An account without a UPES student email can't read or do anything in Travel Saathi (update 18), but it could still use up your email allowance.

Also keep these as they are:
- **Authentication**, then **Rate Limits**: a sensible email limit (for example 30 to 100 per hour).
- **Authentication**, then **Sign In / Providers**, **Email**: **Email OTP Expiration** at `600` seconds (the 10 minutes the app tells students) and **Email OTP Length** at `6`.
- Never share your **service_role** or **secret** key, your Resend API keys or your database password with anyone. The **publishable** key in `app.html` is meant to be public.

To review reports, the easiest way is **Profile > Admin** in the app (since update 15). In Supabase, open **Table Editor**, then **all_reports**. New reports are at the top. To mark one as handled, open the **reports** table and change its **status** to `reviewed` or `resolved`; you can add a note in **admin_note**.

To check the nightly clean-up is scheduled, open **Integrations** (or **Database**), then **Cron**, and look for `travel-saathi-cleanup`. If it's missing, turn on **pg_cron** under **Database**, **Extensions**, and run the file again.

## Update 8: alert emails and trip reminders

What it does:
- When a new pool matches someone's "Get notified" alert, they also get an email.
- About 2 hours before a pool leaves, everyone in it gets a reminder email with the pickup point, time and co-riders. A host whose pool is still empty is told to share it.
- Students can switch each one off in **Profile**, **Preferences and safety**.

Set it up once (about 10 minutes):

1. **Run the database update.** Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-8.sql`, **Run**. At the bottom it should say "Email timer is on." If it says the timer was not switched on, open **Database**, **Extensions**, turn on **pg_net** and **pg_cron**, and run the file again.
2. **Create the email function.** Supabase, **Edge Functions**, **Deploy a new function**, **Via Editor**. Name it exactly `send-emails`. Delete the example code, paste all of `send-emails.ts`, click **Deploy function**.
3. **Turn off "Verify JWT"** for it: open the function, **Details** (or **Settings**), switch off **Enforce JWT verification** / **Verify JWT**, **Save**. (The database timer proves itself with its own secret instead.)
4. **Check the secret.** **Edge Functions**, **Secrets**: `RESEND_API_KEY` should be there (you added it before). Nothing else is needed. Emails come from `alerts@travelsaathi.site`.
5. **Test it.** With a second test account, set an alert ("Get notified") for a route, then post a pool on that route from your account. Within about a minute the test account should get an email. In Supabase, **Edge Functions**, `send-emails`, **Logs** shows lines like "sent 1 alert email(s)".

Good to know:
- Resend's free plan allows **100 emails a day** (3,000 a month), and sign-in codes count too. If you get close, upgrade Resend, or pause the emails (see below).
- To change when reminders go out, change `reminderHours` (see "Changing a limit" below).
- To pause all emails: **Integrations** (or **Database**), **Cron**, and turn off the `travel-saathi-emails` job.

## Update 9: "someone joined your pool" emails

When a student joins a pool, the host gets an email within about a minute: who joined, how many seats are left (or that the pool is full) and a button to open the pool chat. Hosts can switch it off in **Profile**, **Preferences and safety**, "Email me when someone joins my pool".

No email is sent if the host already opened that notice on the site, or if the pool has left or was cancelled.

Set it up (about 5 minutes):

1. **Run the database update.** Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-9.sql`, **Run**. "Success. No rows returned" is right.
2. **Update the email function.** Supabase, **Edge Functions**, open `send-emails`, open its **Code** tab, delete everything, paste all of the new `send-emails.ts`, click **Deploy**. (If you haven't created the function yet, create it with this new file as in Update 8, and turn off "Verify JWT".)
3. **Test it.** Post a pool from your account, then join it from a second test account. Within about a minute your main account should get "... joined your pool to ...". **Edge Functions**, `send-emails`, **Logs** shows "sent 1 join email(s)".

Join emails start from when you run update 9, so nobody gets emails about old joins. They count toward Resend's 100 emails a day.

## Update 10: phone notifications

Students can get a pop-up on their phone (or laptop) for everything that appears under the bell: someone joined or left their pool, a pool was cancelled, a new fare plan, a pool matching their alert. Since update 20 it also rings for messages in the pool chat, and two hours before a ride. They turn it on in **Profile**, **Preferences and safety**, **Phone notifications**, and hosts are offered it right after posting a pool.

- **Android:** works in Chrome straight away.
- **iPhone:** works once Travel Saathi is on the Home Screen and opened from there (iOS 16.4 or newer). [travelsaathi.site/install](https://travelsaathi.site/install) shows the taps.
- It's free. Notifications are encrypted, so Google, Apple and Mozilla, who deliver them, can't read them.

Set it up (about 5 minutes):

1. **Run the database update.** Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-10.sql`, **Run**. Supabase may warn about "destructive operations": that's only `drop trigger if exists`, which replaces an old version of the notification trigger. No data is deleted.
2. **Create the push function.** Supabase, **Edge Functions**, **Deploy a new function**, **Via Editor**. Name it exactly `send-push`, paste all of `send-push.ts`, click **Deploy**. Then open it and turn off **Verify JWT**.
3. **Put the website files live** (push them): `sw.js`, `manifest.webmanifest` and the icon files must sit next to `app.html` in `site/`.
4. **Test it.** On your phone, open travelsaathi.site/app.html, sign in, go to **Profile**, **Preferences and safety**, tap **Turn on** under Phone notifications, tap **Allow**, then **Send a test**. A pop-up should appear within a few seconds. **Edge Functions**, `send-push`, **Logs** shows "sent 1 push notification(s)".

You don't add any keys: the function makes its signing keys the first time it runs and keeps them in the database.

## Update 11: failed emails and notifications are tried again

Before this, an email, trip reminder or phone pop-up was marked "sent" as soon as it was picked up, so if Resend or a push service had a problem it was lost. Now a failed one goes back in the queue and is tried again (emails after 10 minutes, reminders after 5, phone pop-ups after 2), at most 3 times. A phone that fails 5 times in a row is forgotten; it turns itself back on the next time that student opens Travel Saathi.

Set it up (about 5 minutes):

1. **Run the database update.** Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-11.sql`, **Run**. "Success. No rows returned" is right.
2. **Update both functions.** **Edge Functions**, open `send-emails`, **Code**, replace everything with the new `send-emails.ts`, **Deploy**. Then the same for `send-push` with the new `send-push.ts`.

Run step 1 before step 2. Until both are done, everything keeps working as before. In the **Logs** you'll now see lines like "1 failed and will be tried again" when Resend or a push service has a problem.

## Update 12: ride history for Saathi Wrapped

Saathi Wrapped (in Profile) shows each student their year in shared rides. Pools are deleted 30 days after the trip, so this update keeps a short history for each student: date, places, cab, how many rode and the fare if one was set. No chat and no co-riders' names. Only the student can see it, and it's deleted 400 days after each trip. The privacy policy says this too.

1. Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-12.sql`, **Run**. It shows one number: how many past rides it saved.
2. Run it **before 15 December 2026**, so rides since launch are still in the database to be saved.

## Update 13: ride history stays up to date, and safer sending

Two fixes from the second check for hidden "in-between" states (7 December 2026):

- **Ride history stays up to date.** Before, each ride was saved on the first night after the trip and never changed, so a fare set the next day went missing from Saathi Wrapped once the pool was deleted. Now the saved ride is refreshed every night until the pool is deleted.
- **Nothing is lost if a sending function stops halfway.** If Resend takes longer than 20 seconds, a phone's push service longer than 15, or anything unexpected goes wrong mid-run, the unsent emails and pop-ups go back in the queue instead of being lost.

Set it up (about 5 minutes):

1. **Run the database update.** Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-13.sql`, **Run**. It shows one number: how many saved rides it brought up to date (0 is fine).
2. **Update both functions.** **Edge Functions**, open `send-emails`, **Code**, replace everything with the new `send-emails.ts`, **Deploy**. Then the same for `send-push` with the new `send-push.ts`. Keep **Verify JWT** off for both.

The two steps don't depend on each other, and the app works the same before and after each.

## Update 14: limits against flooding, and what visitors see

Three fixes from the security check of 13 December 2026:

- **No flooding.** Before, a student could join and leave a pool over and over, or cancel and post a pool again and again. Each time sent emails and phone notifications. That could spam a host or alert holders, and use up the daily email allowance that sign-in codes also need. Now a student can join at most 10 pools a day and start at most 10 a day (cancelled ones count). Leaving and rejoining the same pool within 12 hours sends the host no new notice or email. Nobody gets more than 5 "new pool for your alert" notices a day, and fare plan changes notify co-riders at most once every 10 minutes. The numbers are in `app_settings()`.
- **Visitors see less.** Signed-out visitors used to be able to read every pool's exact pickup and drop-off address, map point, note and train or flight number. Now they get the same pool cards without those details, the host's name or exact map points. Students who sign in with their UPES email see everything as before.
- **Leaving stays private.** Supabase's live updates sent every student's browser a note whenever anyone left any pool. Membership changes no longer go out live; screens still refresh because the pool's seat count changes.

Set it up (about 2 minutes), **after the new website (app v44) is live**:

1. Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-14.sql`, **Run**. It shows "Success. No rows returned".

Nothing else changes. Anyone who had the site open before you ran it may need to refresh the page once. If you run it before the new website is live, visitors see an error until it is.

## Update 15: the admin page

A page only you can open, from **Profile > Admin**. It shows the numbers for the last 7 days, reports to check, every pool with who hosted it and who joined, students, and whether emails, phone notifications and the nightly clean-up are working. From it you can mark reports reviewed or resolved, keep a note on a report, copy a student’s email, remove a pool that breaks the rules (its riders, the host too, get a notice) and suspend a student. A suspended student can still sign in and see their rides, but can’t start or join pools or write in pool chats until you lift it. The page never shows pool chats, phone numbers or emergency contacts.

Set it up (about 2 minutes), **after the new website (app v51) is live**:

1. Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-15.sql`, **Run**. It shows "Success. No rows returned".
2. Put yourself on the admin list. In a new query, paste this line, put **your own UPES email** (the one you sign in with) between the quotes, and **Run**:

   ```sql
   insert into private.admins (user_id) select id from auth.users where lower(email) = lower('your.email@stu.upes.ac.in') on conflict do nothing;
   ```

   Your email stays only in your database: it is never written into the website’s code, which is public.
3. Check it worked: `select count(*) from private.admins;` shows 1. Then open the app, sign out and in again, and you’ll see **Admin** at the top of Profile.

Anyone else who opens the admin page sees "This page is for the site owner", and the database refuses to give them anything. To take someone off the list later: `delete from private.admins where user_id = (select id from auth.users where lower(email) = lower('their.email@stu.upes.ac.in'));`

## Update 16: fix for starting, joining and chatting

Update 15 had a mistake: starting a pool, joining one and writing in a pool chat failed for everyone with `record "new" has no field "host_id"`. Update 16 fixes it and changes nothing else.

1. Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-16.sql`, **Run**. It shows "Success. No rows returned".

## Update 17: thanks after a ride

Once a pool has left, everyone who rode in it can thank each co-rider, the host too, for 7 days: from that ride in **My rides** or at the top of its pool chat, once per person per ride, with what went well if they like (on time, friendly, fair with the fare, felt safe). The person thanked gets a notice in the app and on their phone (no email). Only they see who thanked them; their Profile shows how many thanks they’ve had and what for most often, and other signed-in students see just the number when they join that person’s pool. Thanks are positive only: problems still go to **Report**. They are deleted 400 days after the ride, like ride history. Finished rides now stay in My rides for 7 days instead of 4, so the thanks card is there the whole time.

Set it up (about 2 minutes), **after the new website (app v52) is live**:

1. Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-17.sql`, **Run**. It shows "Success. No rows returned".

Until you run it, the app works as before and shows nothing about thanks.

## Update 18: who can see and do what

This closes the holes found in the security check of 23 December 2026. What changes:

- **Pools.** Students see the pools still to come, and every pool they are in. Pools that have left or were cancelled stay with the people who were in them. Visitors see only pools still to come, and no women-only ones: they’re asked to sign in for those.
- **Blocking works both ways.** Neither of you sees the other’s pools, joins them, gets notices because of the other, or sees the other’s number.
- **Names.** A student sees the names of the hosts on the board and of people they ride with. They can’t list every student any more.
- **Phone numbers** show only while the pool’s chat is open (until 6 hours after the ride), and only to someone who has added and shared their own.
- **One account per student.** New sign-ups with a "+" address are refused.
- **People who leave a pool** can still be reported and blocked by those who stay. You can report or block only people you’ve shared a pool with, at most 20 blocks a day, so nobody can block a whole campus to keep a pool to themselves.
- **Fare plans** can be changed until 7 days after the ride, and send at most 5 notices a day for each pool. A host can’t change the fare or the note after posting.
- **Names and places** can’t hold links, phone numbers or hidden characters, or look like an official Travel Saathi account.
- **Suspending** a student now also cancels the pools they host and takes them out of the ones they joined. The other riders get a notice. Lifting the suspension doesn’t bring those pools back.
- **Admin > Students** shows how often someone changed the gender in their profile, and when last. Only the dates are kept, for a year.

Set it up (about 2 minutes). It works with the website as it is now and with the next version, so **run it first, before the new website (app v55) goes live**:

1. Supabase, **SQL Editor**, **New query**, paste all of `supabase-update-18.sql`, **Run**. Supabase may ask you to confirm "destructive operations": the file replaces some old rules with new ones. It deletes no pools, chats or accounts, so confirm. It then shows "Success. No rows returned".
2. Look at the safety switch once: **Authentication**, **Hooks**, **Before User Created** is enabled (see [above](#one-safety-switch-to-turn-on-after-update-7)).
3. In **Admin > Students**, search for `+`. An account found there was made before this update and still works. If it belongs to someone you suspended, suspend it too.

## Update 19: women-only pools, reports that ring, an email when a ride is off

What changes:

- **Women-only pools** show only to students whose profile says Woman. Until now every signed-in student could read them: where, when, the host's name and the note. Whoever is already in one still sees it.
- **Reports ring.** When a student sends a report, you get a notice in the app, and on your phone if you turned phone notifications on. **Admin** has a button to copy the email of both students, so that you can write back.
- **An email when a ride is off.** When a host cancels, or takes someone out of the pool, that rider gets an email within about a minute. Until now it was only a notice in the app and on phones with notifications on. Students can switch it off in **Profile**, together with the trip reminders.
- **Nothing arrives twice.** When the connection breaks before the answer, a browser may send the same pool or message again by itself. The database now takes each only once.

Set it up (about 5 minutes), **before the new website (app v57) goes live**:

1. Open `supabase/updates/supabase-update-19.sql` with a text editor (Notepad is fine) and copy everything. In Supabase: **SQL Editor**, **New query**, paste, **Run**. Supabase may ask you to confirm "destructive operations": the file replaces some old rules with new ones. It deletes no pools, chats or accounts, so confirm. It then shows "Success. No rows returned".
2. Open `supabase/functions/send-emails.ts` the same way and copy everything. In Supabase: **Edge Functions**, open `send-emails`, **Code**, delete everything, paste, **Deploy**. Keep **Verify JWT** off. This also gives the emails the site's colours.
3. **Test it** once the new website is live. Join one of your pools with a second test account, then cancel the pool. Don't open the app on the second account until the email is there: whoever has already read the notice in the app gets no email. Within about a minute the second account should get "Cancelled: your cab pool on ...".

Once the new website is live, the line near the top of **Admin** should say that everything works. If it says "Needs a look: Emails" ten minutes after step 2, step 2 didn't arrive: do it again.

## Update 20: messages that ring on the phone, and a pool's new time

What changes:

- **Messages ring.** When a co-rider writes in the pool chat, the phone shows it, also when the app is closed. There is one notification for each pool, with the newest message on top. It rings once in five minutes at most; from an hour before the ride on, at every message. Nobody hears about their own messages, or about a chat they have open. Only students who turned phone notifications on get them, and **Profile** has a switch: "Messages in my pools". The words show on the locked screen, as in WhatsApp.
- **The phone rings two hours before a ride**, when the reminder email goes out.
- **The host can move a pool** to another time or day, in **My rides**, or in the pool's chat under **Trip**. Everyone in it hears of it at once in the app, on the phone and by email, with the old and the new time. They answer "Yes, that works" or leave, and the host sees who hasn't answered yet. A pool can move three times at most, and in the last two hours only to a later time. The way and the fare can't be changed. Students whose alert fits the new time hear about the pool, too.

Set it up (about 8 minutes), **before the new website (app v58) goes live**, in this order:

1. Open `supabase/updates/supabase-update-20.sql` with a text editor (Notepad is fine) and copy everything. In Supabase: **SQL Editor**, **New query**, paste, **Run**. Supabase may ask you to confirm "destructive operations": the file replaces some old functions with new ones. It deletes no pools, chats or accounts, so confirm. It then shows "Success. No rows returned".
2. Open `supabase/functions/send-push.ts` the same way and copy everything. In Supabase: **Edge Functions**, open `send-push`, **Code**, delete everything, paste, **Deploy**. Keep **Verify JWT** off.
3. Do the same with `supabase/functions/send-emails.ts` and the function `send-emails`.
4. Wait ten minutes. The database asks both functions for work and sees that they are the new ones. Messages start to ring only then.

**Test it** once the new website is live, with a second test account on another phone or browser:

- On your phone, **Profile**, **Phone notifications**, **Send a test**: it should pop up within a few seconds.
- Post a pool, join it with the second account, close the app on your phone, and write a message from the second account. Your phone should ring within about ten seconds.
- In **My rides**, tap **Change time** on that pool and move it by half an hour. The second account should see the question in the app at once, and get an email within about a minute. Don't open the app there until the email has arrived: whoever has already read the notice gets no email.

Once the new website is live, the line near the top of **Admin** should say that everything works. If it says "Needs a look: Phone notifications" or "Needs a look: Emails" ten minutes after steps 2 and 3, that step didn't arrive: do it again.

The numbers (five minutes, an hour, three times, two hours) are `messageRingMinutes`, `messageBusyMinutes`, `maxTimeChanges` and `timeNoticeHours`: see "Changing a limit" below.

## Update 21: how many students are waiting for a trip

What changes:

- **Whoever starts a pool sees how many students are waiting for that trip**, under the day and the time: "6 students are waiting for this trip. They get a notice the moment you publish." It counts students who set an alert for such a trip ("Get notified") and have no ride that way on that day yet. For a women-only pool it counts only women. When nobody is waiting, nothing shows.
- **It's only a number, never who**, and only signed-in students see it. Alerts with an address of a student's own (a flat, a PG) aren't counted: otherwise somebody could work out from the number where that student lives. These students still get their notice.

Who gets a notice about a new pool stays exactly as it was.

Set it up (about 2 minutes), **before the new website (app v61) goes live**: open `supabase/updates/supabase-update-21.sql` with a text editor (Notepad is fine) and copy everything. In Supabase: **SQL Editor**, **New query**, paste, **Run**. It then shows "Success. No rows returned". If Supabase asks you to confirm something, confirm: the file deletes nothing. The two functions (`send-emails`, `send-push`) stay as they are.

**Test it** once the new website is live, with a second test account. There, open **Search**, tap **Get notified**, and set an alert from Bidholi campus to ISBT Dehradun for tomorrow. On your own account, open **Start a pool** and pick the same trip for tomorrow. Under the time it should say "1 student is waiting for this trip", or more if others are waiting for it, too. Remove the alert afterwards.

## Update 22: students can download their data and delete their account

What changes:

- **Profile > Settings > Your data** has two buttons. **Download my data** saves one page with everything Travel Saathi keeps about that student. **Delete my account** deletes it at once, after typing DELETE.
- **What happens to their pools.** The pools they host are cancelled and the riders get a notice. In other pools their seat becomes free. Rides they shared stay with their co-riders as "Deleted account": without name, messages, note, train number or exact address.
- **What you can still see.** If they shared a pool or somebody reported them, the admin page shows their name for 30 days, or as long as a report about them is kept, marked "Account deleted". You can still copy their email or suspend them there.
- **Nobody gets a fresh start by deleting.** If they sign up again with the same email, blocks, reports and a suspension still count, and so does the rule about changing the gender.
- **When it isn't possible in the app:** during a ride with others (until two hours after the planned time), while the account is suspended, and for your own admin account.
- **A page of its own**, [travelsaathi.site/app.html#delete](https://travelsaathi.site/app.html#delete), says how it works, also by email, and what stays for how long. App stores ask for such a page.

Set it up (about 2 minutes), **before the new website (app v62) goes live**: open `supabase/updates/supabase-update-22.sql` with a text editor (Notepad is fine) and copy everything. In Supabase: **SQL Editor**, **New query**, paste, **Run**. Supabase may ask you to confirm "destructive operations": the file replaces some old rules and functions with new ones. It deletes no accounts, pools or chats, so confirm. It then shows "Success. No rows returned". The two functions (`send-emails`, `send-push`) stay as they are.

**Test it** once the new website is live, with a **second test account**, since what's deleted doesn't come back:

1. On your own account, start a pool for tomorrow. In a private window, sign in with the test account, join that pool and write a message in its chat.
2. There, open **Profile**, tap **Download my data** and open the file: the pool and the message are in it.
3. Tap **Delete my account**, type DELETE, tap **Delete it**. It should say "Your account is deleted. Safe travels!", and you're signed out.
4. On your own account the pool has its free seat back and the message is gone. In **Admin > Students** the test account is no longer there.

### Deleting an account by hand

For students who can't sign in or are suspended and write to you. Do it only when the email comes from the same UPES address.

1. Supabase, **Authentication**, **Users**: search for the email address.
2. Click the student, scroll down, **Delete user**, confirm.

Everything else happens by itself, exactly as when students do it in the app. Then answer the email: it's done, and what stays for a while is on [this page](https://travelsaathi.site/app.html#delete).

## Changing a limit

How far apart "near" is, when reminders go out, how many pools a student can start in a day: all these numbers stand in one function, `app_settings()`, near the top of `supabase/updates/supabase-update-20.sql`, each with a few words about it.

1. Open that file and copy only this function: from `create or replace function public.app_settings()` to the first `$$;` below it.
2. In Supabase: **SQL Editor**, **New query**, paste it, change the number, **Run**.

Don't run a whole older update again for this: it would put its old rules back over the newer ones. And when the next database update is written, it has to keep your number.

## Address search and maps (free, nothing to set up)

Address search uses Photon, a free search service built on OpenStreetMap, and the map on **Start a pool** uses free OpenStreetMap maps. There is no key, account or payment. Both ask sites to keep usage reasonable, which a campus site does easily.

If a search ever stops answering, the boxes fall back to a short list of common places (both campuses, ISBT, the station, the airport and a few more), so students can still post pools.

## Seeing who signed up and who made pools

1. Open your project at supabase.com and click **Table Editor**.
2. Open **all_profiles** for everyone who signed up, or **all_pools** for every pool and who started it.
3. Use the export option on the table to download it as a CSV file for Excel or Google Sheets.

## One setting to change in Supabase before sign-in works

Supabase emails a link by default. The app asks for a code, so add the code to two email templates:

1. In Supabase, open **Authentication**, then **Emails** (it may be called **Email Templates**).
2. Open the **Magic Link** template. Replace the message body with the text below and save.
3. Open the **Confirm signup** template. Replace its body with the same text and save.

```html
<h2>Your Travel Saathi sign-in code</h2>
<p>Enter this code on the sign-in screen:</p>
<p style="font-size:24px"><b>{{ .Token }}</b></p>
<p>If you didn't ask for this, you can ignore this email.</p>
```

Supabase's built-in email sender only allows a few emails per hour. That is enough for testing. Before a real launch, connect an email service under **Authentication**, **SMTP settings**.

## Bot check at sign-in (Cloudflare Turnstile, free)

Without it, a bot can ask for sign-in codes for made-up @stu.upes.ac.in addresses. That uses up your daily email allowance, and many bounced emails can get the sending account paused. Turnstile checks, usually invisibly, that a person is asking. Cloudflare shows a tick box only when it isn't sure. Your site doesn't need to move to Cloudflare.

The order matters: the app must send the check (steps 1 to 3) before Supabase starts asking for it (step 4). Otherwise nobody can sign in.

1. **Make the check in Cloudflare.** Sign up free at dash.cloudflare.com and open **Turnstile** (type it in the search box if you can't see it). Choose **Add widget**: name it `Travel Saathi sign-in`, add the hostname `travelsaathi.site` (and `www.travelsaathi.site`), pick **Managed** as the widget mode, leave pre-clearance off, and choose **Create**.
2. **Copy the two keys it shows.** The **Site Key** is public: it goes into the app. The **Secret Key** is private: it goes only into Supabase (step 4). Never put it in the app, GitHub or a chat.
3. **Put the Site Key in the app.** In `src/app/js/000-config.js`, set `TURNSTILE_SITE_KEY` to it, build, check, test, and push. Wait until the live site has it.
4. **Turn it on in Supabase.** **Authentication**, then **Attack Protection** (in some versions **Bot and Abuse Protection**, under the project's Auth settings): switch on **Enable CAPTCHA protection**, choose **Turnstile by Cloudflare** as the provider, paste the **Secret Key**, and **Save**.
5. **Try it.** Sign in on travelsaathi.site as usual. If anything goes wrong, switch CAPTCHA protection off again in Supabase: sign-in goes back to how it was straight away.

## How the site is hosted

- The code is on GitHub at `arjit-2025/Travel-Saathi`. Vercel watches the `main` branch and puts every push live in about 10 seconds.
- In Vercel the project's **Root Directory** is `site` (Project, **Settings**, **Build and Deployment**). Only that folder is served, so the guides, tools and database files never appear on the website. **Framework Preset** stays on **Other**, with no build command.
- The domain `travelsaathi.site` is connected under **Settings**, **Domains**.

## Telling Google about the site (optional, free)

The site has everything Google looks for: a name, a description, an icon and a list of its pages ([travelsaathi.site/sitemap.xml](https://travelsaathi.site/sitemap.xml)). Google finds it by itself after a while. Registering the site is quicker, and shows you what people searched for before they opened it.

1. Open [search.google.com/search-console](https://search.google.com/search-console) with your Google account and choose **Add property**.
2. Pick **Domain**, type `travelsaathi.site`, and copy the line it shows (it starts with `google-site-verification=`).
3. Where you manage the domain (GoDaddy), open its **DNS** settings and add a record of type **TXT**: name `@`, value the line you copied. It’s public and can stay there. Leave the other records as they are: the site and its emails need them.
4. Back in Search Console, choose **Verify**. It can take a few minutes, sometimes a day.
5. Open **Sitemaps**, type `sitemap.xml` and **Submit**.
6. In the search box at the top, type `https://travelsaathi.site/` and choose **Request indexing**.

## Checking the live site

Open it on your phone and your laptop, and try these:

- The home page loads, and **Find a pool**, **Start a pool** and **Open app** open the app.
- **Suggestions** opens your Google Form in a new tab.
- **Contact** shows your email, and **Copy email** copies it.
- The sun/moon button switches between light and dark.
- In the app, **Home** at the top left returns to the home page.

## Changing the link name

In Vercel, open the project, then **Settings**, then **Domains**. Click **Edit** next to the `.vercel.app` address and type the name you want. It works if nobody else has taken that name.

## Updating the site

1. Change the pieces in `src/app/` or `src/landing/` (see [CONTRIBUTING.md](../.github/CONTRIBUTING.md)), then run `tools/build.py`, `tools/check.py` and `tools/test.py`.
2. Commit and push to `main`, always with `site/vercel.json` when it changed: it holds the fingerprints of the pages’ own scripts, and browsers refuse to run a script whose fingerprint isn’t there. Vercel updates the live site by itself.
3. Pull requests from contributors run the same checks on GitHub automatically. Merge one only when its checks are green.
4. Database updates are never run automatically: you run each new `supabase/updates/supabase-update-N.sql` yourself, as in the sections above.

## If something goes wrong

- **Vercel shows "404: NOT_FOUND".** The project's **Root Directory** must be `site` (Project, **Settings**, **Build and Deployment**).
- **The site still looks old after an update.** Press Ctrl+F5 to reload without the saved copy.
- **A page stays empty after an update.** `site/vercel.json` and the pages don’t belong together (see "Updating the site"). Run `tools/build.py`, commit everything in `site/`, and push. `tools/check.py` finds this before you push.
- **Suggestions asks people to sign in to Google.** Open your form's Settings and check that "Limit to 1 response" is off and that responders are set to "Anyone with the link".

## Where the suggestions go

Open your Google Form and click the **Responses** tab. To get an email for each new response, open the three-dot menu on that tab and choose **Get email notifications for new responses**.
