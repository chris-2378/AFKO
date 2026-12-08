"use client";

import { useEffect, useState } from "react";
import { createRelayBundle, RELAY_MAX_REPORTS } from "@/lib/relay-bundle";
import { listOutbox, onOutboxChange, removeItem, STATE_LABEL, syncOutbox, type OutboxItem, type OutboxState } from "@/lib/outbox";
import { useLang } from "@/lib/i18n/client";
import { reportTypeWord } from "@/lib/i18n/words";

const STATE_FR: Record<OutboxState, string> = {
  saved: "Enregistré sur le téléphone",
  waiting: "En attente d’envoi",
  sending: "Envoi…",
  sent: "Envoyé",
  failed: "Échec de l’envoi",
  duplicate: "Déjà reçu",
};

const DOT: Record<OutboxState, string> = {
  saved: "bg-slate",
  waiting: "bg-watch-strong",
  sending: "bg-indigo animate-pulse",
  sent: "bg-forest",
  failed: "bg-error",
  duplicate: "bg-forest",
};

/** Each report's sync status (FR-OFF-03, FR-PUB-10). */
export function Outbox({ highlightId }: { highlightId: string | null }) {
  const [items, setItems] = useState<OutboxItem[] | null>(null);
  const [relayMessage, setRelayMessage] = useState("");
  const [relayError, setRelayError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { lang } = useLang();
  const fr = lang === "fr";

  useEffect(() => {
    let alive = true;
    const load = () => listOutbox().then((list) => alive && setItems(list)).catch(() => alive && setItems([]));
    load();
    const off = onOutboxChange(load);
    return () => {
      alive = false;
      off();
    };
  }, []);

  if (!items || items.length === 0) return null;
  const unsent = items.some((i) => i.state === "failed" || i.state === "waiting" || i.state === "saved");

  const exportRelayFile = async () => {
    setRelayMessage("");
    setRelayError(false);
    const reports = items
      .filter((item) => item.state !== "sent" && item.state !== "duplicate")
      .map((item) => item.payload)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (!reports.length) return;
    if (reports.length > RELAY_MAX_REPORTS) {
      setRelayError(true);
      setRelayMessage(fr ? `Exportez au plus ${RELAY_MAX_REPORTS} signalements à la fois ; envoyez-en d’abord, puis exportez à nouveau.` : `Export up to ${RELAY_MAX_REPORTS} reports at a time; send some first, then export again.`);
      return;
    }
    if (new Set(reports.map((report) => report.deviceId)).size !== 1) {
      setRelayError(true);
      setRelayMessage(fr ? "Cette liste contient des signalements de plusieurs appareils. Exportez chaque appareil séparément." : "This outbox contains reports from multiple devices. Export each device separately.");
      return;
    }

    setExporting(true);
    try {
      const bundle = await createRelayBundle(reports[0].deviceId, reports);
      const url = URL.createObjectURL(new Blob([JSON.stringify(bundle)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `afko-relay-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setRelayMessage(
        fr
          ? `${reports.length} signalement${reports.length === 1 ? "" : "s"} en attente exporté${reports.length === 1 ? "" : "s"}. Ils restent sur ce téléphone jusqu’à confirmation de l’envoi.`
          : `${reports.length} pending report${reports.length === 1 ? "" : "s"} exported. They remain on this phone until confirmed sent.`,
      );
    } catch (error) {
      setRelayError(true);
      setRelayMessage(fr ? "Impossible de créer le fichier relais." : error instanceof Error ? `Could not create relay file: ${error.message}` : "Could not create the relay file.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section aria-labelledby="outbox-heading" className="mt-6 rounded-[1.5rem] border border-mist/70 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mist/60 px-5 py-4">
        <h2 id="outbox-heading" className="font-display text-[1.3rem] leading-tight text-charcoal">
          {fr ? "Vos signalements sur ce téléphone" : "Your reports on this phone"}
        </h2>
        {unsent && (
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" disabled={exporting} onClick={() => void exportRelayFile()} className="text-sm font-semibold text-indigo underline underline-offset-2 disabled:opacity-60">
              {exporting ? (fr ? "Préparation du fichier…" : "Preparing relay file…") : fr ? "Exporter pour un relais" : "Export for relay"}
            </button>
            <button type="button" onClick={() => syncOutbox()} className="text-sm font-semibold text-indigo underline underline-offset-2">
              {fr ? "Envoyer maintenant" : "Send now"}
            </button>
          </div>
        )}
      </div>
      {relayMessage && (
        <p role={relayError ? "alert" : "status"} className={`px-5 pt-4 text-sm ${relayError ? "font-medium text-error" : "text-forest"}`}>
          {relayMessage}
        </p>
      )}
      <ul className="divide-y divide-mist/50" aria-live="polite">
        {items.slice(0, 8).map((i) => (
          <li key={i.payload.id} className={`flex items-center gap-3 px-5 py-3 ${i.payload.id === highlightId ? "bg-mint/25" : ""}`}>
            <span className={`size-2.5 shrink-0 rounded-full ${DOT[i.state]}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.95rem] font-semibold text-charcoal">
                {reportTypeWord(i.payload.type, lang)}
                <span className="font-normal text-slate">
                  {" "}
                  · {new Date(i.payload.createdAt).toLocaleString(fr ? "fr-FR" : [], { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </p>
              <p className="text-[0.85rem] text-slate">
                {fr ? STATE_FR[i.state] : STATE_LABEL[i.state]}
                {i.state === "failed" && i.error ? `: ${i.error}` : ""}
              </p>
              {!!i.media?.length && (
                <p className="text-[0.8rem] text-slate">
                  {i.media
                    .map((m) =>
                      fr
                        ? `${m.kind === "photo" ? "Photo" : "Note vocale"} : ${m.state === "sent" ? "envoyée" : m.state === "failed" ? "refusée" : "en attente"}`
                        : `${m.kind === "photo" ? "Photo" : "Voice note"}: ${m.state === "sent" ? "sent" : m.state === "failed" ? `not accepted${m.error ? ` (${m.error})` : ""}` : "waiting"}`,
                    )
                    .join(" · ")}
                </p>
              )}
            </div>
            {(i.state === "sent" || i.state === "duplicate") && (
              <button type="button" onClick={() => removeItem(i.payload.id)} className="text-[0.8rem] font-semibold text-slate hover:text-charcoal" aria-label={fr ? "Retirer de la liste" : "Remove from this list"}>
                {fr ? "Effacer" : "Clear"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
