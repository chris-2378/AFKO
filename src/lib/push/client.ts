"use client";

/** Browser side of "alerts on this phone" (FR-ALR-04), shared by the alerts card and the installed-app prompt. */
const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
export const PUSH_STORE = "afko-push-quarter"; // "all" or a quarter id

export const pushSupported = () => !!KEY && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function keyBytes(base64: string) {
  const s = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

/** Asks permission, subscribes this browser and saves it for `quarter` ("all" = every alert in Fako). */
export async function subscribeAlerts(quarter: string, lang: "en" | "fr"): Promise<{ ok: true } | { ok: false; message: string }> {
  const fr = lang === "fr";
  try {
    if ((await Notification.requestPermission()) !== "granted")
      return { ok: false, message: fr ? "Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur, ou utilisez les alertes par SMS." : "Notifications are blocked. Allow them in the browser settings, or use SMS alerts." };
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) }));
    const res = await fetch("/api/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subscription: sub.toJSON(), quarters: [quarter], lang }),
    });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not turn alerts on.");
    localStorage.setItem(PUSH_STORE, quarter);
    window.dispatchEvent(new Event("afko-push-changed"));
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      message: !navigator.onLine ? (fr ? "Pas de connexion. Réessayez quand le réseau revient." : "No connection. Try again when the network is back.") : (e as Error).message || "Could not turn alerts on. Check your connection.",
    };
  }
}

/** Is this phone following alerts? Returns the saved choice, or null. */
export async function currentAlerts(): Promise<string | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  const saved = localStorage.getItem(PUSH_STORE);
  return sub && saved ? saved : null;
}
