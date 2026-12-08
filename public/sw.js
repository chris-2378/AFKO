/* AFKO service worker: keeps the public pages usable offline (FR-OFF-01, FR-OFF-05).
 * Pages: network first, saved copy when offline. Build assets: cache first.
 * The offline Fako map file is stored separately by the page (afko-offline-map-v1). */
const CACHE = "afko-pages-v1";
const KEEP = [CACHE, "afko-offline-map-v1"];
const PRECACHE = ["/", "/report", "/cases", "/manifest.webmanifest", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page sends the assets it loaded before the worker was in control.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_URLS") return;
  const urls = event.data.urls.filter((u) => new URL(u).origin === self.location.origin);
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.map((u) => c.add(u).catch(() => {})))));
});

const isAsset = (url) =>
  url.pathname.startsWith("/_next/static/") ||
  url.pathname.startsWith("/vendor/") ||
  url.pathname.startsWith("/icons/") ||
  url.pathname.startsWith("/images/");

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // map tiles etc. go straight to the network
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/maps/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(url.pathname, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(url.pathname)) || (await caches.match("/report")) || Response.error()),
    );
    return;
  }

  if (isAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});

// FR-ALR-04: approved alerts arrive as phone notifications, even with the page closed.
// The last one is kept so the cases page can show it with no connection.
self.addEventListener("push", (event) => {
  let a = {};
  try {
    a = event.data ? event.data.json() : {};
  } catch {
    a = { title: "AFKO", body: event.data ? event.data.text() : "" };
  }
  const title = a.title || "AFKO alert";
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: a.body || "Open AFKO for details.",
        tag: a.tag || "afko-alert",
        renotify: true,
        // staff alerts and Danger stay on screen until the person taps them
        requireInteraction: a.level === "red" || a.audience === "staff",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        vibrate: a.level === "red" ? [400, 200, 400, 200, 400] : [200, 100, 200],
        data: { url: a.url || "/cases" },
      }),
      // the public "last alert received" card shows public alerts only, not staff messages
      a.audience === "staff"
        ? Promise.resolve()
        : caches.open(CACHE).then((c) =>
            c.put("/__afko/last-alert", new Response(JSON.stringify({ ...a, receivedAt: new Date().toISOString() }), { headers: { "content-type": "application/json" } })),
          ),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/cases";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const target = new URL(url, self.location.origin);
      const open = list.find((c) => new URL(c.url).pathname === target.pathname);
      if (open) return open.navigate(target.href).then((c) => (c || open).focus()).catch(() => open.focus());
      return self.clients.openWindow(target.href);
    }),
  );
});
