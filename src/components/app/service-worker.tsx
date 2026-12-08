"use client";

import { useEffect } from "react";

/** Registers /sw.js in production builds only (it would fight hot reload in dev). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const urls = [location.href, ...performance.getEntriesByType("resource").map((e) => e.name)];
        reg.active?.postMessage({ type: "CACHE_URLS", urls });
      })
      .catch(() => {});
  }, []);
  return null;
}
