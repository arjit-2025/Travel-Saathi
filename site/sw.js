/* Travel Saathi service worker.
   It only shows phone notifications and opens the right page when one is tapped.
   It does not cache anything, so the site always loads fresh. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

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
