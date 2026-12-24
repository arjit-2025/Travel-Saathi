// Supabase Edge Function: send-emails   (Travel Saathi, version 4, for database updates 8, 9, 11, 19 and 20)
//
// Sends five kinds of email through Resend:
//   1. Alert emails: a new pool matches a student's "Get notified" alert.
//   2. Trip reminders: about 2 hours before a pool leaves, to each member.
//   3. Join emails: someone joined a pool you host (needs update 9).
//   4. Cancel emails: a ride is off for you, because the host cancelled it or
//      took you out, or the site owner removed it (needs update 19).
//   5. New time emails: the host moved a pool you're in (needs update 20).
//
// The database timer (supabase-update-8.sql) calls this function once a
// minute, only when something is waiting. The database decides what to send
// and marks it as sent, so nobody gets the same email twice. If Resend says
// no, the emails go back in the queue and are tried again later (update 11).
// If Resend takes longer than 20 seconds, or anything else goes wrong halfway,
// every email Resend didn't accept goes back in the queue too (7 Dec 2026).
//
// Setup (Supabase dashboard, no command line needed):
//   - Name the function exactly: send-emails
//   - Turn OFF "Verify JWT" for it (the timer proves itself with its own secret).
//   - Secret it needs (Edge Functions > Secrets): RESEND_API_KEY (you already added it).
//   SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("EMAIL_FROM") ?? "Travel Saathi <alerts@travelsaathi.site>";
const SITE = (Deno.env.get("SITE_URL") ?? "https://travelsaathi.site").replace(/\/+$/, "");

const db = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

type Alert = { id: number; to: string; name: string | null; body: string; pool: string | null };
type Reminder = {
  pool: string; user: string; to: string; name: string | null;
  from_name: string; from_addr: string | null; from_lat: number | null; from_lng: number | null;
  to_name: string; departs: string; is_host: boolean; seats: number; members: number; riders: string[];
};
type Join = { id: number; to: string; name: string | null; body: string; pool: string; to_name: string; free: number };
type Cancel = { id: number; to: string; name: string | null; kind: string; body: string };
type Move = { id: number; to: string; name: string | null; body: string; pool: string; to_name: string; departs: string };
type Email = { from: string; to: string[]; subject: string; html: string; text: string };
// Each email remembers what it was for, so a failed one can go back in the queue.
type Job = { email: Email; notice?: number; reminder?: { pool: string; user: string } };

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
function firstName(n: string | null): string {
  const f = (n ?? "").trim().split(/\s+/)[0];
  return f ? f : "there";
}
function poolLink(id: string | null): string {
  return id ? `${SITE}/app.html#pool=${encodeURIComponent(id)}` : `${SITE}/app.html#explore`;
}
function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
  });
}
function timeOnly(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
}

// The switch in Profile that these emails belong to, in its own words.
const TRIP_SWITCH = "“Email me a reminder before my trips, and when one is cancelled or moved”";

const C = { ink: "#0A1033", soft: "#4A5378", brand: "#FF8133", brandText: "#A3370A", sand: "#F2E6D6", line: "#D9CCBC", cream: "#FFFBF5" };  // the v46 look: a cream card outlined in navy on the sand page, orange buttons with navy writing; brandText is the darker orange that small words need

function shell(title: string, inner: string, footer: string): string {
  return `<div style="background:${C.sand};padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:${C.ink}">` +
    `<div style="max-width:520px;margin:0 auto;background:${C.cream};border:2px solid ${C.ink};border-radius:16px;box-shadow:4px 4px 0 ${C.ink};padding:24px">` +
    `<p style="margin:0 0 4px;font-size:14px;font-weight:bold;color:${C.brandText}">Travel Saathi</p>` +
    `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${title}</h1>` + inner +
    `<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:${C.soft}">${footer}</p>` +
    `</div></div>`;
}
function button(href: string, label: string): string {
  return `<p style="margin:20px 0 0"><a href="${esc(href)}" style="display:inline-block;background:${C.brand};color:${C.ink};border:2px solid ${C.ink};padding:11px 19px;border-radius:12px;text-decoration:none;font-weight:bold;font-size:15px">${esc(label)}</a></p>`;
}

function alertEmail(a: Alert) {
  const link = poolLink(a.pool);
  const footer = `You get this because you set an alert with “Get notified” on Travel Saathi. To stop these emails, turn off “Email me about matching pools” in Profile, or remove the alert.`;
  return {
    from: FROM,
    to: [a.to],
    subject: "New pool for your Travel Saathi alert",
    html: shell("A pool matches your alert",
      `<p style="margin:0 0 8px;font-size:16px;line-height:1.5">Hi ${esc(firstName(a.name))},</p>` +
      `<p style="margin:0;font-size:16px;line-height:1.5">${esc(a.body)}</p>` +
      `<p style="margin:12px 0 0;font-size:14px;color:${C.soft}">Seats go fast. Join before it fills up.</p>` +
      button(link, "See the pool"), footer),
    text: `Hi ${firstName(a.name)},\n\n${a.body}\n\nSee the pool: ${link}\n\n${footer}`,
  };
}

function reminderEmail(r: Reminder) {
  const link = poolLink(r.pool);
  const map = r.from_lat != null && r.from_lng != null
    ? `https://www.google.com/maps/search/?api=1&query=${r.from_lat},${r.from_lng}` : "";
  const alone = r.riders.length === 0;
  const route = `${r.from_name} → ${r.to_name}`;
  const footer = `You get this because you're in this pool. To stop trip reminders, turn off ${TRIP_SWITCH} in Profile.`;

  const riders = alone
    ? `<p style="margin:0;font-size:15px;line-height:1.5"><b>No one has joined yet.</b> Share your pool in your hostel or batch WhatsApp group to fill seats: <a href="${esc(link)}" style="color:${C.brandText}">${esc(link)}</a></p>`
    : `<p style="margin:0;font-size:15px;line-height:1.5"><b>Riding with:</b> ${esc(r.riders.join(", "))}</p>`;

  const html = shell(`Your cab pool leaves at ${esc(timeOnly(r.departs)).replace(" ", "&nbsp;")}`,
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">Hi ${esc(firstName(r.name))}, a quick reminder about your trip${r.is_host ? " (you're the host)" : ""}.</p>` +
    `<div style="border:1px solid ${C.line};border-radius:12px;padding:14px 16px;margin:0 0 16px">` +
      `<p style="margin:0 0 6px;font-size:17px;font-weight:bold">${esc(route)}</p>` +
      `<p style="margin:0 0 6px;font-size:15px">${esc(when(r.departs))}</p>` +
      `<p style="margin:0;font-size:14px;color:${C.soft}">Pickup: ${esc(r.from_name)}${r.from_addr ? ", " + esc(r.from_addr) : ""}` +
      (map ? ` · <a href="${esc(map)}" style="color:${C.brandText}">Open in Google Maps</a>` : "") + `</p>` +
    `</div>` + riders +
    `<ul style="margin:16px 0 0;padding-left:20px;font-size:14px;line-height:1.6;color:${C.ink}">` +
      `<li>Reach the pickup point 10 minutes early.</li>` +
      `<li>Agree on the fare in the pool chat before you book.</li>` +
      `<li>Share your trip details with a friend or family member.</li>` +
    `</ul>` + button(link, "Open pool chat"), footer);

  const text = `Hi ${firstName(r.name)},\n\nYour cab pool leaves at ${timeOnly(r.departs)}.\n\n` +
    `${route}\n${when(r.departs)}\nPickup: ${r.from_name}${r.from_addr ? ", " + r.from_addr : ""}\n` +
    (map ? `Map: ${map}\n` : "") +
    (alone ? `\nNo one has joined yet. Share your pool: ${link}\n` : `\nRiding with: ${r.riders.join(", ")}\n`) +
    `\n- Reach the pickup point 10 minutes early.\n- Agree on the fare in the pool chat.\n- Share your trip details with a friend.\n\n` +
    `Open pool chat: ${link}\n\n${footer}`;

  return { from: FROM, to: [r.to], subject: `Reminder: your pool to ${r.to_name} leaves at ${timeOnly(r.departs)}`, html, text };
}

function joinEmail(j: Join) {
  const link = poolLink(j.pool);
  // The database writes the notice as "<name> joined your pool <route> (<time>)."
  const who = (j.body.split(" joined your pool")[0] || "").trim() || "A student";
  const full = j.free <= 0;
  const footer = `You get this because you host this pool on Travel Saathi. To stop these emails, turn off “Email me when someone joins my pool” in Profile.`;
  const next = full
    ? `<p style="margin:12px 0 0;font-size:16px;line-height:1.5"><b>Your pool is full!</b> Time to book the cab together.</p>`
    : `<p style="margin:12px 0 0;font-size:15px;line-height:1.5"><b>${j.free} ${j.free === 1 ? "seat" : "seats"} left.</b> Share your pool in your hostel or batch group to fill ${j.free === 1 ? "it" : "them"} faster.</p>`;
  return {
    from: FROM,
    to: [j.to],
    subject: full ? `${who} joined: your pool to ${j.to_name} is full` : `${who} joined your pool to ${j.to_name}`,
    html: shell(`${esc(who)} joined your pool`,
      `<p style="margin:0 0 8px;font-size:16px;line-height:1.5">Hi ${esc(firstName(j.name))},</p>` +
      `<p style="margin:0;font-size:16px;line-height:1.5">${esc(j.body)}</p>` + next +
      `<p style="margin:12px 0 0;font-size:14px;color:${C.soft}">Say hi in the pool chat and agree on where to meet.</p>` +
      button(link, "Open pool chat"), footer),
    text: `Hi ${firstName(j.name)},\n\n${j.body}\n\n` +
      (full ? "Your pool is full! Time to book the cab together.\n\n" : `${j.free} ${j.free === 1 ? "seat" : "seats"} left. Share your pool to fill ${j.free === 1 ? "it" : "them"} faster.\n\n`) +
      `Say hi in the pool chat and agree on where to meet: ${link}\n\n${footer}`,
  };
}

function cancelEmail(c: Cancel) {
  // The database writes the notice as "The host cancelled the pool <from> → <to> (Thu 24 Dec, 04:30 am)."
  const day = (c.body.match(/\([A-Z][a-z]{2} \d{2} [A-Z][a-z]{2}, \d{2}:\d{2} [ap]m\)/gi) ?? []).pop()?.slice(1, -1) ?? "";
  const out = c.kind === "removed";
  const title = out ? "You’re no longer in this cab pool" : "Your cab pool was cancelled";
  const next = c.body.startsWith("The host cancelled")
    ? "If the host said why, you’ll find it in the app, together with other pools that day."
    : "You can look for another pool in the app, or start one yourself.";
  // A cancelled pool stands in My rides with its reason and other pools; one you were taken out of doesn't.
  const link = `${SITE}/app.html${out ? "#find" : "#rides"}`;
  const footer = `You get this because you were in this pool on Travel Saathi. To stop emails about your trips, turn off ${TRIP_SWITCH} in Profile.`;
  return {
    from: FROM,
    to: [c.to],
    subject: (out ? "You’re no longer in a cab pool" : "Cancelled: your cab pool") + (day ? ` on ${day}` : ""),
    html: shell(title,
      `<p style="margin:0 0 8px;font-size:16px;line-height:1.5">Hi ${esc(firstName(c.name))},</p>` +
      `<p style="margin:0;font-size:16px;line-height:1.5"><b>${esc(c.body)}</b></p>` +
      `<p style="margin:12px 0 0;font-size:15px;line-height:1.5">${next}</p>` +
      button(link, out ? "Find another pool" : "See your options"), footer),
    text: `Hi ${firstName(c.name)},\n\n${c.body}\n\n${next}\n\n${out ? "Find another pool" : "See your options"}: ${link}\n\n${footer}`,
  };
}

function movedEmail(m: Move) {
  // The database writes the notice as "<host> moved the pool <from> → <to> to 5:15 pm (Thu 24 Dec). It was 4:30 pm. Does that still
  // work for you?", without the question when the pool is back at the time this rider had agreed to.
  const link = poolLink(m.pool);
  const next = m.body.endsWith("?")
    ? "Say yes in the pool’s chat, so that the others can count on you. If you can’t make it, leave the pool there: the seat opens up for someone else."
    : "That’s the time you had agreed to, so there’s nothing to do.";
  const footer = `You get this because you're in this pool. To stop emails about your trips, turn off ${TRIP_SWITCH} in Profile.`;
  return {
    from: FROM,
    to: [m.to],
    subject: `New time for your pool to ${m.to_name}: ${when(m.departs)}`,
    html: shell(`Your cab pool now leaves at ${esc(timeOnly(m.departs)).replace(" ", "&nbsp;")}`,
      `<p style="margin:0 0 8px;font-size:16px;line-height:1.5">Hi ${esc(firstName(m.name))},</p>` +
      `<p style="margin:0;font-size:16px;line-height:1.5"><b>${esc(m.body)}</b></p>` +
      `<p style="margin:12px 0 0;font-size:15px;line-height:1.5">${next}</p>` +
      button(link, m.body.endsWith("?") ? "Answer in the app" : "Open pool chat"), footer),
    text: `Hi ${firstName(m.name)},\n\n${m.body}\n\n${next}\n\n${m.body.endsWith("?") ? "Answer in the app" : "Open pool chat"}: ${link}\n\n${footer}`,
  };
}

// How long to wait for Resend before a batch counts as failed.
const RESEND_TIMEOUT_MS = 20000;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const secret = req.headers.get("x-worker-secret") ?? "";
  if (!secret) return new Response("forbidden", { status: 403 });
  if (!RESEND_API_KEY) return new Response("RESEND_API_KEY is not set", { status: 500 });

  // The database checks the secret, marks the emails as sent and returns them.
  // p_version 2 = this function can also send join emails (update 9), 3 = cancel emails too (update 19), 4 = new times (update 20).
  const { data, error } = await db.rpc("email_queue_take", { p_secret: secret, p_version: 4 });
  if (error) {
    const bad = /not allowed/.test(error.message);
    return new Response(bad ? "forbidden" : "database error: " + error.message, { status: bad ? 403 : 500 });
  }

  const alerts: Alert[] = (data?.alerts ?? []).filter((a: Alert) => a && a.to);
  const reminders: Reminder[] = (data?.reminders ?? []).filter((r: Reminder) => r && r.to);
  const joins: Join[] = (data?.joins ?? []).filter((j: Join) => j && j.to);
  const cancels: Cancel[] = (data?.cancels ?? []).filter((c: Cancel) => c && c.to);
  const moves: Move[] = (data?.moves ?? []).filter((m: Move) => m && m.to);
  if (!alerts.length && !reminders.length && !joins.length && !cancels.length && !moves.length) return new Response("nothing to send");

  // From here on, whatever happens, an email Resend didn't accept goes back in the queue.
  type Ride = { pool: string; user: string };
  const accepted = new Set<string>();
  const noticeKey = (id: number) => "n" + id;
  const rideKey = (r: Ride) => "r" + r.pool + ":" + r.user;
  const putBack = async (notices: number[], rides: Ride[]) => {
    if (!notices.length && !rides.length) return;
    const back = await db.rpc("email_queue_release", { p_secret: secret, p_notifications: notices, p_reminders: rides });
    if (back.error) console.error("could not put failed emails back in the queue:", back.error.message);
  };

  try {
    const jobs: Job[] = [
      ...cancels.map((c): Job => ({ email: cancelEmail(c), notice: c.id })),   // first: someone may be about to leave for the pickup
      ...moves.map((m): Job => ({ email: movedEmail(m), notice: m.id })),
      ...joins.map((j): Job => ({ email: joinEmail(j), notice: j.id })),
      ...alerts.map((a): Job => ({ email: alertEmail(a), notice: a.id })),
      ...reminders.map((r): Job => ({ email: reminderEmail(r), reminder: { pool: r.pool, user: r.user } })),
    ];

    // Resend takes up to 100 emails per batch request.
    const failedJobs: Job[] = [];
    for (let i = 0; i < jobs.length; i += 100) {
      const part = jobs.slice(i, i + 100);
      let ok = false;
      try {
        const res = await fetch("https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify(part.map((j) => j.email)),
          signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
        });
        ok = res.ok;
        if (!ok) console.error("Resend error", res.status, await res.text());
      } catch (e) {
        console.error("Resend unreachable or too slow", String(e));
      }
      if (ok) part.forEach((j) => accepted.add(j.notice != null ? noticeKey(j.notice) : rideKey(j.reminder as Ride)));
      else failedJobs.push(...part);
    }

    // Put failed emails back in the queue, so they're tried again later (update 11).
    await putBack(
      failedJobs.filter((j) => j.notice != null).map((j) => j.notice as number),
      failedJobs.filter((j) => j.reminder).map((j) => j.reminder as Ride),
    );

    const sentCount = jobs.length - failedJobs.length;
    console.log(`sent ${sentCount} of ${jobs.length}: ${cancels.length} cancel email(s), ${moves.length} new time(s), ${joins.length} join email(s), ${alerts.length} alert email(s), ${reminders.length} reminder(s)` +
      (failedJobs.length ? `; ${failedJobs.length} failed and will be tried again` : ""));
    return failedJobs.length ? new Response(`Resend error for ${failedJobs.length} email(s)`, { status: 502 }) : new Response(`sent ${sentCount}`);
  } catch (e) {
    // Something unexpected: put back every email Resend didn't accept, so nothing is lost.
    console.error("unexpected error, putting unsent emails back in the queue:", String(e));
    try {
      await putBack(
        [...cancels.map((c) => c.id), ...moves.map((m) => m.id), ...joins.map((j) => j.id), ...alerts.map((a) => a.id)].filter((id) => !accepted.has(noticeKey(id))),
        reminders.map((r): Ride => ({ pool: r.pool, user: r.user })).filter((r) => !accepted.has(rideKey(r))),
      );
    } catch (e2) {
      console.error("could not put emails back in the queue:", String(e2));
    }
    return new Response("unexpected error: " + String(e), { status: 500 });
  }
});
