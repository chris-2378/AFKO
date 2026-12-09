"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useOnline } from "@/hooks/use-online";
import { useLang } from "@/lib/i18n/client";

const KEY = "afko-last-online";

/**
 * FR-OFF-05 / NFR-RES-04: shown whenever the connection drops, with the time
 * the information on screen was last fetched. Rendered inside the navbar.
 */
export function OfflineBanner() {
  const connected = useOnline();
  const { lang } = useLang();
  // ?saved=1: the saved copy, because the latest data could not be loaded (see LoadError)
  const savedCopy = useSyncExternalStore(noSubscribe, isSavedCopy, () => false);
  const online = connected && !savedCopy;

  useEffect(() => {
    // a page that could not load its data does not count as fresh information
    if (online && !document.querySelector("[data-afko-load-error]")) localStorage.setItem(KEY, new Date().toISOString());
    // lets the page push its content below the taller header (globals.css)
    document.documentElement.toggleAttribute("data-offline", !online);
  }, [online]);

  // NFR-PER-03: on 2G or data saver, suggest the light page (no map, no scripts)
  const [dismissed, setDismissed] = useState(false);
  const slowNet = useSyncExternalStore(noSubscribe, isSlowNetwork, () => false);
  const slow = slowNet && !dismissed;

  if (online && slow)
    return (
      <div role="status" className="mx-auto mb-2 flex max-w-[1080px] flex-wrap items-center justify-center gap-x-3 rounded-2xl bg-paper px-4 py-2 text-center text-[0.85rem] font-semibold text-charcoal">
        {lang === "fr" ? "Connexion lente ?" : "Slow connection?"}
        <a href={`/lite?lang=${lang}`} className="text-indigo underline underline-offset-2">
          {lang === "fr" ? "Ouvrir la version légère" : "Open the light version"}
        </a>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem("afko-lite-dismissed", "1");
            setDismissed(true);
          }}
          className="text-slate underline underline-offset-2"
        >
          {lang === "fr" ? "Non merci" : "No thanks"}
        </button>
      </div>
    );
  if (online) return null;
  const saved = localStorage.getItem(KEY);
  const fr = lang === "fr";
  const label = saved ? new Date(saved).toLocaleTimeString(fr ? "fr-FR" : [], { hour: "2-digit", minute: "2-digit" }) : fr ? "votre dernière visite" : "your last visit";

  return (
    <div role="status" className="mx-auto mb-2 max-w-[1080px] rounded-2xl bg-watch px-4 py-2 text-center text-[0.85rem] font-semibold leading-snug text-charcoal">
      {fr
        ? `Hors ligne : informations de ${label}. Les nouveaux signalements sont enregistrés et partiront automatiquement.`
        : `Offline: showing information from ${label}. New reports are saved and will send automatically.`}
      {savedCopy && (
        <a href={location.pathname} className="ml-2 underline underline-offset-2">
          {fr ? "Réessayer" : "Check again"}
        </a>
      )}
    </div>
  );
}

const noSubscribe = () => () => {};
const isSavedCopy = () => new URLSearchParams(location.search).has("saved");
function isSlowNetwork() {
  if (sessionStorage.getItem("afko-lite-dismissed")) return false;
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!c && (!!c.saveData || ["slow-2g", "2g"].includes(c.effectiveType ?? ""));
}
