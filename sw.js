/* Travel Saathi service worker.
   It only shows phone notifications and opens the right page when one is tapped.
   It does not cache anything, so the site always loads fresh. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : "" };
  }
  const options = {
    body: typeof data.body === "string" ? data.body : "",
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    data: { url: typeof data.url === "string" ? data.url : "/app.html" },
  };
  if (typeof data.tag === "string") options.tag = data.tag;
  event.waitUntil(self.registration.showNotification(typeof data.title === "string" ? data.title : "Travel Saathi", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/app.html", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of windows) {
      if (new URL(w.url).pathname === target.pathname && "focus" in w) {
        await w.focus();
        try { await w.navigate(target.href); } catch (e) { /* page not controlled yet: it stays open as it is */ }
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});
