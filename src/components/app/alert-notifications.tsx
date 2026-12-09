"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n/client";
import { QUARTERS } from "@/lib/map/quarters";
import { PUSH_STORE, currentAlerts, pushSupported, subscribeAlerts } from "@/lib/push/client";

/**
 * FR-ALR-04: "Get alerts on this phone". Subscribes the browser to Web Push for
 * the chosen quarter. An approved alert then shows as a phone notification even
 * when AFKO is closed. No account or phone number. Phones without data get the
 * same alert by SMS (send AFKO JOIN <quarter> to the AFKO number) instead.
 */
type State =
  | { kind: "checking" }
  | { kind: "unsupported"; why: string }
  | { kind: "off" }
  | { kind: "working" }
  | { kind: "on"; quarter: string }
  | { kind: "error"; message: string };

export function AlertNotifications() {
  const [state, setState] = useState<State>({ kind: "checking" });
  const [quarter, setQuarter] = useState("all");
  const [last, setLast] = useState<{ title: string; body: string; receivedAt: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // the last alert this phone received, readable with no connection
      try {
        const res = await caches.match("/__afko/last-alert");
        if (res && !cancelled) setLast(await res.json());
      } catch {}
      if (!pushSupported())
        return !cancelled && setState({ kind: "unsupported", why: document.documentElement.lang === "fr" ? "Ce navigateur ne peut pas afficher les notifications AFKO. Utilisez les alertes par SMS." : "This browser cannot show AFKO notifications. Use SMS alerts instead." });
      const saved = await currentAlerts();
      if (cancelled) return;
      if (saved) {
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
    const r = await subscribeAlerts(quarter, document.documentElement.lang === "fr" ? "fr" : "en");
    setState(r.ok ? { kind: "on", quarter } : { kind: "error", message: r.message });
  };

  const turnOff = async () => {
    setState({ kind: "working" });
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    localStorage.removeItem(PUSH_STORE);
    setState({ kind: "off" });
  };

  const fr = useLang().lang === "fr";
  const name = (id: string) => (id === "all" ? (fr ? "tout le Fako" : "all of Fako") : (QUARTERS.find((q) => q.id === id)?.name ?? id));

  return (
    <div className="rounded-2xl border border-mist/70 bg-white p-4 text-[0.88rem] leading-snug">
      <p className="font-semibold text-charcoal">{fr ? "Alertes sur ce téléphone" : "Alerts on this phone"}</p>
      {state.kind === "on" ? (
        <p className="mt-1 text-slate">
          {fr ? "Activées pour " : "On for "}
          <b className="text-charcoal">{name(state.quarter)}</b>.{" "}
          {state.quarter === "all"
            ? fr
              ? "Vous recevez chaque alerte approuvée par une autorité pour le Fako."
              : "You get every alert an authority approves for Fako."
            : fr
              ? "Vous recevez une notification seulement quand une autorité approuve une alerte Vigilance ou Danger."
              : "You get a notification only when an authority approves a Watch or Danger alert."}{" "}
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
              <option value="all">{fr ? "Tout le Fako (chaque alerte)" : "All of Fako (every alert)"}</option>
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
