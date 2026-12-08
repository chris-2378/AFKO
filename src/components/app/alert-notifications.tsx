"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n/client";
import { QUARTERS } from "@/lib/map/quarters";

/**
 * FR-ALR-04: "Get alerts on this phone". Subscribes the browser to Web Push for
 * the chosen quarter. An approved alert then shows as a phone notification even
 * when AFKO is closed. No account or phone number. Phones without data get the
 * same alert by SMS (send AFKO JOIN <quarter> to the AFKO number) instead.
 */
const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const STORE = "afko-push-quarter";

type State =
  | { kind: "checking" }
  | { kind: "unsupported"; why: string }
  | { kind: "off" }
  | { kind: "working" }
  | { kind: "on"; quarter: string }
  | { kind: "error"; message: string };

function keyBytes(base64: string) {
  const s = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

export function AlertNotifications() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [quarter, setQuarter] = useState(QUARTERS[0].id);
  const [last, setLast] = useState<{ title: string; body: string; receivedAt: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // the last alert this phone received, readable with no connection
      try {
        const res = await caches.match("/__afko/last-alert");
        if (res && !cancelled) setLast(await res.json());
      } catch {}
      if (!KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
        return !cancelled && setState({ kind: "unsupported", why: document.documentElement.lang === "fr" ? "Ce navigateur ne peut pas afficher les notifications AFKO. Utilisez les alertes par SMS." : "This browser cannot show AFKO notifications. Use SMS alerts instead." });
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      const saved = localStorage.getItem(STORE);
      if (cancelled) return;
      if (sub && saved) {
        setQuarter(saved);
        setState({ kind: "on", quarter: saved });
      } else setState({ kind: "off" });
    })().catch(() => !cancelled && setState({ kind: "off" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const turnOn = async () => {
    setState({ kind: "working" });
    try {
      if ((await Notification.requestPermission()) !== "granted")
        return setState({ kind: "error", message: document.documentElement.lang === "fr" ? "Les notifications sont bloquées. Autorisez-les dans les réglages du navigateur, ou utilisez les alertes par SMS." : "Notifications are blocked. Allow them in the browser settings, or use SMS alerts." });
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) }));
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), quarters: [quarter], lang: document.documentElement.lang === "fr" ? "fr" : "en" }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not turn alerts on.");
      localStorage.setItem(STORE, quarter);
      setState({ kind: "on", quarter });
    } catch (e) {
      setState({ kind: "error", message: !navigator.onLine ? (document.documentElement.lang === "fr" ? "Pas de connexion. Réessayez quand le réseau revient." : "No connection. Try again when the network is back.") : (e as Error).message || "Could not turn alerts on. Check your connection." });
    }
  };

  const turnOff = async () => {
    setState({ kind: "working" });
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    localStorage.removeItem(STORE);
    setState({ kind: "off" });
  };

  const name = (id: string) => QUARTERS.find((q) => q.id === id)?.name ?? id;
  const fr = useLang().lang === "fr";

  return (
    <div className="rounded-2xl border border-mist/70 bg-white p-4 text-[0.88rem] leading-snug">
      <p className="font-semibold text-charcoal">{fr ? "Alertes sur ce téléphone" : "Alerts on this phone"}</p>
      {state.kind === "on" ? (
        <p className="mt-1 text-slate">
          {fr ? "Activées pour " : "On for "}
          <b className="text-charcoal">{name(state.quarter)}</b>.{" "}
          {fr ? "Vous recevez une notification seulement quand une autorité approuve une alerte Vigilance ou Danger." : "You get a notification only when an authority approves a Watch or Danger alert."}{" "}
          <button type="button" onClick={turnOff} className="font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
            {fr ? "Désactiver" : "Turn off"}
          </button>
        </p>
      ) : state.kind === "unsupported" ? (
        <p className="mt-1 text-slate">{state.why}</p>
      ) : (
        <>
          <p className="mt-1 text-slate">
            {fr ? "Recevez une notification quand une autorité approuve une alerte pour votre quartier, même AFKO fermé." : "Get a notification when an authority approves an alert for your quarter, even with AFKO closed."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="push-quarter">
              {fr ? "Votre quartier" : "Your quarter"}
            </label>
            <select
              id="push-quarter"
              value={quarter}
              onChange={(e) => setQuarter(e.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-mist bg-paper px-3 text-charcoal"
            >
              {QUARTERS.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}, {q.town}
                </option>
              ))}
            </select>
            <button type="button" onClick={turnOn} disabled={state.kind === "working" || state.kind === "checking"} className="btn btn-dark !min-h-11 !px-4 text-sm">
              {state.kind === "working" ? (fr ? "Activation…" : "Turning on…") : fr ? "Activer" : "Turn on"}
            </button>
          </div>
          {state.kind === "error" && (
            <p role="alert" className="mt-2 text-[#9a3412]">
              {state.message}
            </p>
          )}
        </>
      )}
      <p className="mt-3 border-t border-mist/60 pt-3 text-[0.8rem] text-slate">
        {fr ? (
          <>
            Pas de données ? Envoyez <b className="text-charcoal">AFKO JOIN MOLYKO</b> (votre quartier) par SMS pour recevoir les alertes par SMS, ou composez le code USSD pour connaître le niveau actuel.
          </>
        ) : (
          <>
            No data? Send <b className="text-charcoal">AFKO JOIN MOLYKO</b> (your quarter) by SMS to get alerts as text messages, or dial the USSD code for the current status.
          </>
        )}
      </p>
      {last && (
        <p className="mt-2 rounded-lg bg-paper p-2.5 text-[0.8rem] text-slate">
          {fr ? "Dernière alerte reçue le " : "Last alert received "}
          {new Date(last.receivedAt).toLocaleString(fr ? "fr-FR" : [], { dateStyle: "medium", timeStyle: "short" })}: <b className="text-charcoal">{last.title}</b>. {last.body}
        </p>
      )}
    </div>
  );
}
