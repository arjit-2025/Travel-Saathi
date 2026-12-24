/* Travel Saathi service worker. It has two jobs:
   1. It shows phone notifications and opens the right page when one is tapped.
   2. It keeps one copy of the app's page (v59), so the app also opens without signal. With a connection the page always comes fresh
      from the server. The copy shows only when the server can't be reached, has a fault of its own or hasn't answered after four
      seconds, and it's replaced as soon as there's a newer page. Nothing about a student is in it: their ride is kept by the page
      itself (src/app/js/425-saved-ride.js). */

const APP = "/app.html", PATIENCE = 4000;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // in newer Chromes everything that isn't a page goes straight to the network, without waking this worker
  if (event.addRoutes) event.waitUntil(event.addRoutes(["cors", "no-cors", "same-origin"].map((requestMode) => ({ condition: { requestMode }, source: "network" }))).catch(() => {}));
  event.waitUntil(self.fetch(APP).then(keep).catch(() => {}));
});
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  // the browser asks for a page while this worker is still waking up, so a page opens as fast as without it
  if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
  await self.clients.claim();
})()));

/* ---------- the app's page ---------- */
async function keep(page) {
  if (page.status === 200 && !page.redirected) await (await self.caches.open("app")).put(APP, page); // cut off half way: the old copy stays
}
async function kept() {
  try { return await (await self.caches.open("app")).match(APP); } catch (e) { return undefined; }
}
const version = (page) => page.headers.get("etag");

self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") event.respondWith(pageFor(event));
});
async function pageFor(event) {
  const path = new URL(event.request.url).pathname, copy = kept();
  const fresh = (async () => (await event.preloadResponse) || self.fetch(event.request))();
  if (path !== APP) {
    // without a connection the home page and the short address lead to the app
    try { return await fresh; } catch (e) { if (/^\/(app|index\.html)?$/.test(path) && (await copy)) return Response.redirect(APP); throw e; }
  }
  const page = fresh.then(async (p) => {
    const old = await copy;
    if (p.status === 200 && !(old && version(old) && version(old) === version(p))) event.waitUntil(keep(p.clone()).catch(() => {}));
    return p;
  });
  event.waitUntil(page.catch(() => {})); // it goes on when the copy has been shown meanwhile, and renews it
  const first = await Promise.race([page.catch(() => null), new Promise((go) => setTimeout(go, PATIENCE))]);
  return first && first.status < 500 ? first : (await copy) || page;
}

/* ---------- phone notifications ---------- */

const words = (x, other) => (typeof x === "string" ? x : other);

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = (event.data && event.data.json()) || {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(show(data));
});

async function show(data) {
  const options = {
    body: words(data.body, ""),
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    data: { url: words(data.url, "/app.html"), chat: words(data.chat, "") },
  };
  // one notification for each chat: a new message takes the place of the last one, and rings again
  if (words(data.tag, "")) Object.assign(options, { tag: data.tag, renotify: true });
  if (data.at > 0) options.timestamp = data.at;
  if (options.data.chat && (await beingRead(options.data.chat))) {
    if (!(await onApple())) return;
    Object.assign(options, { silent: true, renotify: false }); // Apple takes the permission away from a site that shows nothing
  }
  await self.registration.showNotification(words(data.title, "Travel Saathi"), options);
}

/* Is this chat on the screen right now? Every page that can be seen is asked (160-push.js), and has half a second to say so. */
async function beingRead(chat) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const answers = await Promise.all(windows.filter((w) => w.visibilityState === "visible").map((w) => new Promise((tell) => {
    const line = new MessageChannel();
    line.port1.onmessage = (e) => tell(e.data === true);
    setTimeout(() => tell(false), 500);
    w.postMessage({ chat }, [line.port2]);
  })));
  return answers.includes(true);
}
async function onApple() {
  const sub = await self.registration.pushManager.getSubscription();
  return !!sub && new URL(sub.endpoint).hostname.endsWith("push.apple.com");
}

/* A message opens its chat, everything else the page it's about. */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url, chat } = event.notification.data || {};
  const target = new URL(chat ? "/app.html#chat=" + chat : url || "/app.html", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of windows) {
      const at = new URL(w.url);
      if (at.pathname === target.pathname && "focus" in w) {
        at.hash = target.hash; // only what's behind the # changes, so the page isn't loaded again
        await w.focus();
        try { await w.navigate(at.href); } catch (e) { w.postMessage({ go: target.hash }); } // a page this worker doesn't run yet goes there itself
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
