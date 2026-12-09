/* AFKO service worker: keeps the public app usable with no connection (FR-OFF-01, FR-OFF-05).
 * - Pages: network first; offline, the saved copy in the visitor's language (English or French).
 *   With no connection, or when the server answers but cannot reach the database (an app
 *   installed from a server on this computer), the saved copy is shown, and a page that
 *   could not load its data never replaces a good saved copy.
 * - The main public pages are saved in both languages when the app is first opened,
 *   with the scripts and styles they need, so they work offline even if never visited.
 * - Build assets and images: cache first.
 * The offline Fako map file is stored separately by the page (afko-offline-map-v1). */
const CACHE = "afko-pages-v2";
const KEEP = [CACHE, "afko-offline-map-v1"];
const PAGES = ["/", "/report", "/cases", "/lite", "/news", "/privacy", "/terms"];
const FILES = ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"];
const LANGS = ["en", "fr"];

const pageKey = (path, lang) => `/__afko/page${path === "/" ? "/home" : path}?lang=${lang}`;
const langOf = (html) => (/<html[^>]*\blang="(en|fr)"/i.exec(html) || [])[1] || null;

// the visitor's language, sent by the page; kept in the cache so it survives worker restarts
let LANG = null;
async function currentLang() {
  if (LANG) return LANG;
  const r = await caches.match("/__afko/lang");
  LANG = r ? await r.text() : "en";
  return LANG;
}

/** Saves one page (in one language) and every script and style it references. */
async function savePage(cache, path, lang) {
  const res = await fetch(path === "/lite" ? `/lite?lang=${lang}` : path, { headers: { "x-afko-lang": lang }, credentials: "same-origin" });
  if (!res.ok) return;
  const html = await res.clone().text();
  if (html.includes("data-afko-load-error")) return; // database out of reach: keep the copy we have
  await cache.put(pageKey(path, lang), res);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) || [])];
  // one size of each picture the page shows (offline, any saved size is used: see imageFallback)
  for (const m of html.matchAll(/\ssrc="(\/_next\/image\?[^"]+)"/g)) assets.push(m[1].replace(/&amp;/g, "&"));
  await Promise.all(assets.map((a) => cache.match(a).then((hit) => hit || cache.add(a).catch(() => {}))));
}

async function saveAll() {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map((f) => cache.add(f).catch(() => {})));
  for (const path of PAGES) for (const lang of LANGS) await savePage(cache, path, lang).catch(() => {});
}

self.addEventListener("install", (event) => {
  // the home page is needed to start the installed app; the rest follows without blocking
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(LANGS.map((l) => savePage(c, "/", l).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => saveAll()),
  );
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  // assets the page loaded before the worker was in control
  if (d.type === "CACHE_URLS") {
    const urls = d.urls.filter((u) => new URL(u).origin === self.location.origin && isAsset(new URL(u)));
    event.waitUntil(caches.open(CACHE).then((c) => Promise.all(urls.map((u) => c.add(u).catch(() => {})))));
  }
  // the visitor's language
  if (d.type === "LANG" && LANGS.includes(d.lang)) {
    LANG = d.lang;
    event.waitUntil(caches.open(CACHE).then((c) => c.put("/__afko/lang", new Response(d.lang))));
  }
  // "is this page saved in this language?" (used when switching language offline)
  if (d.type === "HAS" && event.ports[0]) {
    const langs = d.anyLang ? [d.lang, d.lang === "fr" ? "en" : "fr"] : [d.lang];
    event.waitUntil(
      Promise.all(langs.map((l) => caches.match(pageKey(d.path, l)))).then((hits) => event.ports[0].postMessage(hits.some(Boolean))),
    );
  }
  // save everything again (after the visitor changes language online, for example)
  if (d.type === "REFRESH") event.waitUntil(saveAll());
});

function isAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/_next/image") ||
    url.pathname.startsWith("/vendor/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/splash/") ||
    url.pathname === "/favicon.ico" ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/icon.png"
  );
}

/** Offline and this size of a picture is not saved: use any saved size of the same picture. */
async function imageFallback(url) {
  const want = url.searchParams.get("url");
  const cache = await caches.open(CACHE);
  for (const r of await cache.keys()) {
    const u = new URL(r.url);
    if (u.pathname.startsWith("/_next/image") && u.searchParams.get("url") === want) return cache.match(r, { ignoreVary: true });
  }
  return Response.error();
}

/** The light page cannot send with no connection: say so and point to what works offline. */
function liteOffline(fr) {
  const t = fr
    ? ["Pas de connexion", "Votre signalement n’a pas été envoyé.", "Ouvrez le formulaire complet : il garde le signalement sur le téléphone et l’envoie tout seul au retour du réseau.", "Ouvrir le formulaire", "Ou envoyez un SMS, par exemple : AFKO SECOUSSE BUEA FORTE"]
    : ["No connection", "Your report was not sent.", "Open the full report form: it keeps the report on the phone and sends it by itself when the network is back.", "Open the report form", "Or send an SMS, for example: AFKO SHAKING BUEA STRONG"];
  return new Response(
    `<!doctype html><html lang="${fr ? "fr" : "en"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AFKO</title>` +
      `<body style="font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px;background:#f4f5f7;color:#1e1e1e"><main style="max-width:480px;margin:auto">` +
      `<h1 style="font-size:1.4rem">${t[0]}</h1><p><b>${t[1]}</b></p><p>${t[2]}</p>` +
      `<p><a href="/report" style="display:inline-block;background:#1e1e1e;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600">${t[3]}</a></p><p>${t[4]}</p></main></body></html>`,
    { status: 503, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // map tiles etc. go straight to the network

  if (req.method === "POST" && url.pathname === "/lite") {
    event.respondWith(
      req.clone().formData().then((fd) => fd.get("lang") === "fr").catch(() => false).then((fr) => fetch(req).catch(() => liteOffline(fr))),
    );
    return;
  }
  if (req.method !== "GET") return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/maps/")) return;

  if (req.mode === "navigate") {
    const portal = url.pathname.startsWith("/portal") || url.pathname.startsWith("/auth");
    const langWanted = async () => url.searchParams.get("lang") || (await currentLang());
    // the saved copy of this page, in the visitor's language or the other one
    const saved = async () => {
      const lang = await langWanted();
      return (await caches.match(pageKey(url.pathname, lang))) || (await caches.match(pageKey(url.pathname, lang === "fr" ? "en" : "fr")));
    };
    const fallback = async () => {
      const lang = await langWanted();
      return (await saved()) || (await caches.match(pageKey("/report", lang))) || (await caches.match(pageKey("/", lang))) || Response.error();
    };
    const network = () =>
      fetch(req).then((res) => {
        // public pages only: portal pages hold signed-in data and are never stored
        if (res.ok && !portal && res.headers.get("content-type")?.includes("text/html")) {
          const copy = res.clone();
          event.waitUntil(
            res.clone().text().then(async (html) => {
              // the server answered but could not reach the database (no internet behind it):
              // never replace a good saved copy with that error page
              if (html.includes("data-afko-load-error")) return;
              const lang = langOf(html) || (await currentLang());
              return caches.open(CACHE).then((c) => c.put(pageKey(url.pathname, lang), copy));
            }),
          );
        }
        return res;
      });

    // ?saved=1: the page asked for its saved copy (it could not load fresh data)
    // device says it has no connection: the saved copy at once, even if a server
    // on this computer would still answer (an app installed from localhost)
    if (!portal && (url.searchParams.has("saved") || self.navigator.onLine === false)) {
      event.respondWith(saved().then((hit) => hit || network().catch(fallback)));
      return;
    }
    event.respondWith(network().catch(fallback));
    return;
  }

  if (isAsset(url)) {
    event.respondWith(
      // ignoreVary: optimised images vary by Accept, which differs between preload and <img>
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(req)
            .then((res) => {
              if (res.ok) {
                const copy = res.clone();
                event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
              }
              return res;
            })
            .catch(() => (url.pathname.startsWith("/_next/image") ? imageFallback(url) : Response.error())),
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
