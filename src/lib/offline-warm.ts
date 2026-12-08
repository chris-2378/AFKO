/**
 * Loads code a page may need later (a map that opens on a tap) while there is a
 * connection, then hands every file the page loaded to the service worker so it
 * is kept for offline use. Call with the same import() the page itself uses.
 */
export function warmForOffline(load: () => Promise<unknown>) {
  if (typeof window === "undefined" || !navigator.onLine || !("serviceWorker" in navigator)) return;
  load()
    .catch(() => {})
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      const urls = performance.getEntriesByType("resource").map((e) => e.name);
      (navigator.serviceWorker.controller ?? reg.active)?.postMessage({ type: "CACHE_URLS", urls });
    })
    .catch(() => {});
}
