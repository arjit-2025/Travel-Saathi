# Security

Please don't report a security problem in a public issue. Email **slamshorts33@gmail.com** with what you found and how to reproduce it, and you'll get a reply within a few days.

## How Travel Saathi protects students

- Only UPES student emails can sign in. This is checked in the app and again in the database before an account is created.
- Sign-in code requests can pass Cloudflare Turnstile's bot check, which the owner switches on (see [`docs/SETUP.md`](../docs/SETUP.md)), so bots can't use the site to send codes.
- Every table has row-level security. Students see only what the rules allow, and anything sensitive goes through database functions that check who is asking. The rules are listed in [`supabase/SCHEMA.md`](../supabase/SCHEMA.md).
- Phone numbers are shown only to co-riders, only when both have turned on sharing, and only until 6 hours after the ride. Private details and ride history are visible only to the student.
- Signed-in students see the pools still to come and the ones they're in. Blocking works both ways: neither student sees the other's pools or can join them.
- Signed-out visitors see only what a pool card needs: places, day and time, seats and fare, for pools still to come that aren't women-only. Exact addresses, notes, train or flight numbers and who hosts need a UPES sign-in.
- Limits stop anyone flooding others: joins, new pools, blocks and reports per day, alert and fare plan notices per day, and no repeat notice when someone leaves and rejoins.
- Signing out removes the sign-in from the device even without a connection, and a link can never sign anyone in.
- Old data is deleted on a schedule: pools and chats 30 days after the trip, ride history after 400 days.
- Students can download what's kept about them and delete their account in Profile. What stays for a while after that, and why, is on [this page](https://travelsaathi.site/app.html#delete).
- The website sends strict security headers (see [`site/vercel.json`](../site/vercel.json)): it may only load from a short list of sites, it runs only the scripts it was published with, and other sites can't frame it.

The Supabase key in the website is the public "publishable" key and is meant to be public. It can only do what the database rules allow.
