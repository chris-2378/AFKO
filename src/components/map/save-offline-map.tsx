"use client";

import { useEffect, useState } from "react";
import { useOnline } from "@/hooks/use-online";
import { useLang } from "@/lib/i18n/client";

type State =
  | { kind: "checking" }
  | { kind: "unavailable" }
  | { kind: "ready"; bytes: number }
  | { kind: "saving"; progress: number }
  | { kind: "saved" }
  | { kind: "error"; message: string };

/** "Save map for offline": stores the Fako PMTiles file on the phone. */
export function SaveOfflineMap() {
  const online = useOnline();
  const fr = useLang().lang === "fr";
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const m = await import("@/lib/map/offline-map");
      if (await m.hasOfflineMap()) return !cancelled && setState({ kind: "saved" });
      const avail = await m.offlineMapAvailable();
      if (!cancelled) setState(avail.ok ? { kind: "ready", bytes: avail.bytes } : { kind: "unavailable" });
    })().catch(() => !cancelled && setState({ kind: "unavailable" }));
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setState({ kind: "saving", progress: 0 });
    try {
      const m = await import("@/lib/map/offline-map");
      await m.saveOfflineMap((p) => setState({ kind: "saving", progress: p }));
      setState({ kind: "saved" });
    } catch (e) {
      setState({ kind: "error", message: !navigator.onLine ? (fr ? "Pas de connexion : réessayez quand le réseau revient." : "No connection: try again when the network is back.") : e instanceof Error ? e.message : fr ? "Impossible d’enregistrer la carte." : "Could not save the map." });
    }
  };

  const remove = async () => {
    const m = await import("@/lib/map/offline-map");
    await m.removeOfflineMap();
    const avail = await m.offlineMapAvailable();
    setState(avail.ok ? { kind: "ready", bytes: avail.bytes } : { kind: "unavailable" });
  };

  const icon = (
    <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
    </svg>
  );

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-mist/70 bg-white p-3.5 pl-4">
      <div className="min-w-0 flex-1 text-[0.88rem] leading-snug">
        <p className="font-semibold text-charcoal">{fr ? "Carte hors ligne du Fako" : "Offline map of Fako"}</p>
        <p className="text-slate">
          {state.kind === "checking" && (fr ? "Vérification…" : "Checking…")}
          {state.kind === "unavailable" && (fr ? "Pas encore publiée." : "Not published yet.")}
          {state.kind === "ready" &&
            `${fr ? "Fonctionne sans internet" : "Works with no internet"}${state.bytes ? ` · ${(state.bytes / 1_048_576).toFixed(1)} ${fr ? "Mo" : "MB"}` : ""}.${!online ? (fr ? " Connectez-vous pour l’enregistrer." : " Connect to save it.") : ""}`}
          {state.kind === "saving" && `${fr ? "Enregistrement…" : "Saving…"} ${Math.round(state.progress * 100)}%`}
          {state.kind === "saved" && (fr ? "Enregistrée sur ce téléphone." : "Saved on this phone.")}
          {state.kind === "error" && state.message}
        </p>
      </div>
      {state.kind === "ready" || state.kind === "error" ? (
        <button type="button" onClick={save} disabled={!online} className="btn btn-dark !min-h-11 !px-4 text-sm">
          {icon}
          {fr ? "Enregistrer" : "Save"}
        </button>
      ) : state.kind === "saved" ? (
        <button type="button" onClick={remove} className="text-sm font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
          {fr ? "Retirer" : "Remove"}
        </button>
      ) : null}
    </div>
  );
}
