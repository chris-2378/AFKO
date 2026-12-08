"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js in production builds only (it would fight hot reload in dev),
 * and sends reports saved offline from any page, not only the report page
 * (FR-OFF-03): on load and whenever the connection comes back.
 */
export function ServiceWorker() {
  useEffect(() => {
    const flush = () =>
      import("@/lib/outbox")
        .then((m) => m.syncOutbox())
        .catch(() => {});
    if (navigator.onLine) flush();
    window.addEventListener("online", flush);

    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          const urls = [location.href, ...performance.getEntriesByType("resource").map((e) => e.name)];
          reg.active?.postMessage({ type: "CACHE_URLS", urls });
        })
        .catch(() => {});
    }
    return () => window.removeEventListener("online", flush);
  }, []);
  return null;
}
