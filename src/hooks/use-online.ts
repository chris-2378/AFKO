"use client";

import { useSyncExternalStore } from "react";

export type AfkoMapMode = "online" | "offline";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** true while the browser reports a connection. Server render assumes online. */
export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

/** Online → OpenFreeMap; offline → the saved Fako PMTiles map. */
export function useAfkoMapMode(): AfkoMapMode {
  return useOnline() ? "online" : "offline";
}
