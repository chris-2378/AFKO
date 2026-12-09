"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n/client";
import { currentAlerts, pushSupported, subscribeAlerts } from "@/lib/push/client";

/**
 * In the installed app (or right after installing): one tap turns on phone
 * notifications for every alert approved for Fako. Asked once; "Not now" waits a week.
 */
const LATER = "afko-alerts-prompt-later";
export const JUST_INSTALLED = "afko-just-installed";

export function AppAlertsPrompt() {
  const fr = useLang().lang === "fr";
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const check = async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const installed = standalone || sessionStorage.getItem(JUST_INSTALLED) === "1";
      if (!installed || !pushSupported() || Notification.permission === "denied") return;
      if (location.pathname.startsWith("/portal")) return; // staff turn on staff alerts there
      if (Date.now() - Number(localStorage.getItem(LATER) ?? 0) < 7 * 86400_000) return;
      if (await currentAlerts().catch(() => null)) return;
      setShow(true);
    };
    void check();
    window.addEventListener("afko-installed", check);
    return () => window.removeEventListener("afko-installed", check);
  }, []);

  if (!show) return null;
  const t = fr
    ? { title: "Recevoir les alertes sur ce téléphone", sub: "Chaque alerte approuvée pour le Fako, même AFKO fermé.", later: "Plus tard", on: "Activer", busy: "Activation…", done: "Alertes activées pour tout le Fako." }
    : { title: "Get alerts on this phone", sub: "Every alert approved for Fako, even with AFKO closed.", later: "Not now", on: "Turn on", busy: "Turning on…", done: "Alerts are on for all of Fako." };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[61] flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:justify-end md:px-6 md:pb-6">
      <div role="dialog" aria-label={t.title} data-afko="alerts-prompt" className="pointer-events-auto w-full max-w-[420px] rounded-[1.4rem] border border-mint/30 bg-charcoal/95 p-4 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)] backdrop-blur">
        {msg ? (
          <div className="flex items-center gap-3">
            <p role="status" className={`flex-1 text-[0.92rem] ${msg.ok ? "text-mint" : "text-watch"}`}>
              {msg.text}
            </p>
            <button type="button" onClick={() => setShow(false)} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
              OK
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-mint text-charcoal">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4a2 2 0 0 0 4 0" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{t.title}</span>
                <span className="mt-0.5 block text-[0.84rem] text-mist">{t.sub}</span>
              </span>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem(LATER, String(Date.now()));
                  setShow(false);
                }}
                className="rounded-full px-3 py-2 text-[0.86rem] font-semibold text-mist hover:text-white"
              >
                {t.later}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const r = await subscribeAlerts("all", fr ? "fr" : "en");
                  setBusy(false);
                  setMsg(r.ok ? { ok: true, text: t.done } : { ok: false, text: r.message });
                }}
                className="btn btn-primary !min-h-11 !px-5 text-sm"
              >
                {busy ? t.busy : t.on}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
