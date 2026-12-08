"use client";

import { useEffect } from "react";
import { useLang } from "@/lib/i18n/client";

const REFRESHED = "afko-offline-refreshed";

/**
 * Registers /sw.js in production builds only (it would fight hot reload in dev),
 * and sends reports and shaking summaries saved offline from any page, not only
 * the report page (FR-OFF-03): on load and whenever the connection comes back.
 * Once the worker runs it also gets the visitor's language, refreshes the saved
 * pages once a day, and loads the map code so maps open offline too.
 */
export function ServiceWorker() {
  const { lang } = useLang();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: "LANG", lang })).catch(() => {});
  }, [lang]);

  useEffect(() => {
    const flush = () => {
      import("@/lib/outbox")
        .then((m) => m.syncOutbox())
        .catch(() => {});
      import("@/lib/shake-queue")
        .then((m) => m.flushShakes())
        .catch(() => {});
    };
    if (navigator.onLine) flush();
    window.addEventListener("online", flush);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          const urls = [location.href, ...performance.getEntriesByType("resource").map((e) => e.name)];
          reg.active?.postMessage({ type: "CACHE_URLS", urls });
          const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
          if (!navigator.onLine || saver) return;
          // the saved pages follow new versions of the site (at most once a day)
          if (Date.now() - Number(localStorage.getItem(REFRESHED) ?? 0) > 86400_000) {
            localStorage.setItem(REFRESHED, String(Date.now()));
            reg.active?.postMessage({ type: "REFRESH" });
          }
          // load the map code now (the worker keeps it), so every map opens with no connection
          const idle = (cb: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(cb, { timeout: 8000 }) : setTimeout(cb, 3000));
          idle(() => {
            Promise.allSettled([
              import("@/components/map/public-cases-map"),
              import("@/components/map/location-picker-map"),
              import("@/components/map/save-offline-map"),
            ]).then(() => {
              // the worker may not have been in control yet when these loaded: hand it every file
              const all = performance.getEntriesByType("resource").map((e) => e.name);
              (navigator.serviceWorker.controller ?? reg.active)?.postMessage({ type: "CACHE_URLS", urls: all });
            });
          });
        })
        .catch(() => {});
    }
    return () => window.removeEventListener("online", flush);
  }, []);
  return null;
}
