# Security

Please don't report a security problem in a public issue. Email **slamshorts33@gmail.com** with what you found and how to reproduce it, and you'll get a reply within a few days.

## How Travel Saathi protects students

- Only UPES student emails can sign in. This is checked in the app and again in the database before an account is created.
- Sign-in code requests can pass Cloudflare Turnstile's bot check, which the owner switches on (see [`docs/SETUP.md`](../docs/SETUP.md)), so bots can't use the site to send codes.
- Every table has row-level security. Students see only what the rules allow, and anything sensitive goes through database functions that check who is asking. The rules are listed in [`supabase/SCHEMA.md`](../supabase/SCHEMA.md).
- Phone numbers are shown only to co-riders, and only when both have turned on sharing. Private details and ride history are visible only to the student.
- Signed-out visitors see only what a pool card needs: places, day and time, seats and fare. Exact addresses, notes, train or flight numbers and who hosts need a UPES sign-in.
- Limits stop anyone flooding others: joins and new pools per day, alert notices per day, and no repeat notice when someone leaves and rejoins.
- Old data is deleted on a schedule: pools and chats 30 days after the trip, ride history after 400 days.
- The website sends strict security headers (see [`site/vercel.json`](../site/vercel.json)): it may only load from a short list of sites, and other sites can't frame it.

The Supabase key in the website is the public "publishable" key and is meant to be public. It can only do what the database rules allow.
