"use client";

import { useEffect } from "react";
import { useOnline } from "@/hooks/use-online";
import { useLang } from "@/lib/i18n/client";

const KEY = "afko-last-online";

/**
 * FR-OFF-05 / NFR-RES-04: shown whenever the connection drops, with the time
 * the information on screen was last fetched. Rendered inside the navbar.
 */
export function OfflineBanner() {
  const online = useOnline();
  const { lang } = useLang();

  useEffect(() => {
    if (online) localStorage.setItem(KEY, new Date().toISOString());
    // lets the page push its content below the taller header (globals.css)
    document.documentElement.toggleAttribute("data-offline", !online);
  }, [online]);

  if (online) return null;
  const saved = localStorage.getItem(KEY);
  const fr = lang === "fr";
  const label = saved ? new Date(saved).toLocaleTimeString(fr ? "fr-FR" : [], { hour: "2-digit", minute: "2-digit" }) : fr ? "votre dernière visite" : "your last visit";

  return (
    <div role="status" className="mx-auto mb-2 max-w-[1080px] rounded-2xl bg-watch px-4 py-2 text-center text-[0.85rem] font-semibold leading-snug text-charcoal">
      {fr
        ? `Hors ligne : informations de ${label}. Les nouveaux signalements sont enregistrés et partiront automatiquement.`
        : `Offline: showing information from ${label}. New reports are saved and will send automatically.`}
    </div>
  );
}
