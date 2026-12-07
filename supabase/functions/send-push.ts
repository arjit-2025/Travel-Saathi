// Supabase Edge Function: send-push   (Travel Saathi, update 10)
//
// Sends phone notifications (Web Push) for new Travel Saathi notifications:
// someone joined or left your pool, a pool was cancelled, a new fare plan,
// a pool matching your alert, and "Send a test" from Profile.
//
// The database wakes this function the moment a notice is added for someone
// who turned notifications on (and a backup timer retries every minute).
// The database decides what to send and marks it as sent; this function
// reports back failures, so temporary ones are tried again (update 11).
//
// Setup (Supabase dashboard, no command line needed):
//   - Name the function exactly: send-push
//   - Turn OFF "Verify JWT" for it (the database proves itself with its own
//     secret, and the app asks it for the public key).
//   - No secrets to add. The key pair that signs notifications is made here
//     the first time it runs and is kept in the database.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2.49.4";

// Shown to push services (Google, Apple, Mozilla, Microsoft) as the contact for this site.
const CONTACT = "mailto:slamshorts33@gmail.com";

// Only send to the real push services of the big browsers.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/i;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
};

const db = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false } },
);

type VapidKeys = { publicKey: string; privateJwk: JsonWebKey };
type Sub = { endpoint: string; p256dh: string; auth: string };
type Item = { id: number; kind: string; body: string; pool: string | null; subs: Sub[] };
type TestKeys = { salt: Uint8Array; asPublic: Uint8Array; asPrivate: CryptoKey };

// ---------- bytes ----------
const te = new TextEncoder();

function b64uToBytes(s: string): Uint8Array {
  const clean = s.replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(clean + "===".slice((clean.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64u(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

// ---------- message encryption (RFC 8291, aes128gcm) ----------
async function encryptPayload(uaPublicB64: string, authB64: string, plaintext: Uint8Array, test?: TestKeys): Promise<Uint8Array> {
  const uaPublic = b64uToBytes(uaPublicB64);
  const authSecret = b64uToBytes(authB64);
  if (uaPublic.length !== 65 || authSecret.length < 16) throw new Error("bad subscription keys");

  let asPublic: Uint8Array;
  let asPrivate: CryptoKey;
  if (test) {
    asPublic = test.asPublic;
    asPrivate = test.asPrivate;
  } else {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
    asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    asPrivate = pair.privateKey;
  }

  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asPrivate, 256));

  const prkKey = await hmac(authSecret, ecdhSecret);
  const keyInfo = concat(te.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));

  const salt = test ? test.salt : crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const aes = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const padded = concat(plaintext, new Uint8Array([2]));  // 0x02 = last record, no extra padding
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, padded));

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);  // record size
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

// ---------- VAPID (RFC 8292) ----------
async function vapidHeader(endpoint: string, keys: VapidKeys): Promise<string> {
  const head = bytesToB64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64u(te.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: CONTACT,
  })));
  const unsigned = head + "." + claims;
  const key = await crypto.subtle.importKey("jwk", keys.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(unsigned)));
  return `vapid t=${unsigned}.${bytesToB64u(sig)}, k=${keys.publicKey}`;
}

let cachedKeys: VapidKeys | null = null;

// The signing key pair: read from the database, or made once and saved there.
async function vapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;
  const got = await db.rpc("push_keys_get");
  if (got.data && got.data.publicKey && got.data.privateJwk) return (cachedKeys = got.data as VapidKeys);
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const publicKey = bytesToB64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)));
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const saved = await db.rpc("push_keys_init", { p_public: publicKey, p_private: privateJwk });
  if (saved.error || !saved.data) throw new Error("could not save keys: " + (saved.error?.message ?? "no data"));
  return (cachedKeys = saved.data as VapidKeys);
}

// ---------- what the phone shows ----------
const TITLES: Record<string, string> = {
  joined: "New co-rider",
  left: "A co-rider left",
  removed: "Removed from a pool",
  cancelled: "Pool cancelled",
  plan: "New fare plan",
  alert: "New pool for your alert",
  test: "Travel Saathi",
};

function payloadFor(n: Item) {
  return {
    title: TITLES[n.kind] ?? "Travel Saathi",
    body: n.body,
    url: n.pool ? `/app.html#pool=${n.pool}` : "/app.html#explore",
    tag: "n" + n.id,
  };
}

// How long to wait for a phone's push service (Google, Apple, Mozilla) before it counts as a temporary failure.
const PUSH_TIMEOUT_MS = 15000;

async function sendPush(sub: Sub, payload: Record<string, unknown>, keys: VapidKeys): Promise<number> {
  const host = new URL(sub.endpoint).hostname;
  if (!sub.endpoint.startsWith("https://") || !PUSH_HOSTS.test(host)) return 400;
  const body = await encryptPayload(sub.p256dh, sub.auth, te.encode(JSON.stringify(payload)));
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidHeader(sub.endpoint, keys),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "43200",
      Urgency: "high",
    },
    body,
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  });
  if (res.status >= 300) console.error("push service said", res.status, host, (await res.text()).slice(0, 200));
  return res.status;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  // The app asks for the public key when a student turns notifications on.
  if (req.method === "GET") {
    try {
      const keys = await vapidKeys();
      return new Response(JSON.stringify({ publicKey: keys.publicKey }), { headers: { ...CORS, "Content-Type": "application/json" } });
    } catch (e) {
      console.error(String(e));
      return new Response(JSON.stringify({ error: "not ready" }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
    }
  }

  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  const secret = req.headers.get("x-worker-secret") ?? "";
  if (!secret) return new Response("forbidden", { status: 403 });

  // The signing keys first: if they can't be loaded, nothing is taken from the queue (7 Dec 2026).
  let keys: VapidKeys;
  try {
    keys = await vapidKeys();
  } catch (e) {
    console.error("push keys not ready:", String(e));
    return new Response("push keys not ready", { status: 500 });
  }

  // The database checks the secret, marks the notices as sent and returns them.
  const { data, error } = await db.rpc("push_queue_take", { p_secret: secret });
  if (error) {
    const bad = /not allowed/.test(error.message);
    return new Response(bad ? "forbidden" : "database error: " + error.message, { status: bad ? 403 : 500 });
  }
  const items: Item[] = Array.isArray(data) ? data : [];
  if (items.length === 0) return new Response("nothing to send");

  const gone: string[] = [];         // the push service says this phone no longer exists
  const refused: string[] = [];      // this phone failed this time
  const delivered: string[] = [];    // this phone got it
  const retry: number[] = [];        // notices no phone got, because of a temporary problem
  const reached = new Set<number>(); // notices at least one phone got
  let sent = 0;
  try {
    await Promise.all(items.map(async (n) => {
      let anyOk = false;
      let anyTemporary = false;
      await Promise.all((n.subs ?? []).map(async (s) => {
        try {
          const status = await sendPush(s, payloadFor(n), keys);
          if (status >= 200 && status < 300) { sent++; anyOk = true; delivered.push(s.endpoint); }
          else if (status === 404 || status === 410) gone.push(s.endpoint);
          else { refused.push(s.endpoint); if (status === 429 || status >= 500) anyTemporary = true; }
        } catch (e) {
          refused.push(s.endpoint);
          anyTemporary = true;
          console.error("push error", String(e));
        }
      }));
      if (anyOk) reached.add(n.id);
      else if (anyTemporary) retry.push(n.id);
    }));
  } catch (e) {
    // Something unexpected: every notice no phone got yet is tried again later.
    console.error("unexpected error, trying the rest again later:", String(e));
    for (const n of items) if (!reached.has(n.id) && !retry.includes(n.id)) retry.push(n.id);
  }

  if (retry.length || gone.length || refused.length || delivered.length) {
    const rep = await db.rpc("push_report", { p_secret: secret, p_retry: retry, p_gone: gone, p_failed: refused, p_ok: delivered });
    if (rep.error) {
      // database without update 11: at least forget the phones that no longer exist
      console.error("push_report:", rep.error.message);
      if (gone.length) await db.rpc("push_forget", { p_secret: secret, p_endpoints: gone });
    }
  }
  console.log(`sent ${sent} push notification(s)` +
    (retry.length ? `, ${retry.length} will be tried again` : "") +
    (gone.length ? `, removed ${gone.length} old device(s)` : "") +
    (refused.length ? `, ${refused.length} refused` : ""));
  return new Response(`sent ${sent}`);
});
