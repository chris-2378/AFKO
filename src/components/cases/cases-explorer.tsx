"use client";

import { SummitKeyRow } from "@/components/map/summit";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MapRef } from "react-map-gl/maplibre";
import { Confidence } from "@/components/app/confidence";
import { SaveOfflineMap } from "@/components/map/save-offline-map";
import { AlertNotifications } from "@/components/app/alert-notifications";
import type { QuarterCluster } from "@/components/map/public-cases-map";
import type { PublicMapData } from "@/lib/data/public";
import { PUBLIC_STYLE_OPTIONS, type AfkoOnlineMapStyleName } from "@/lib/map/map-config";
import { intensityWord, REPORT_TYPES, timeAgo, type ReportType } from "@/lib/reports";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { useLang } from "@/lib/i18n/client";
import { warmForOffline } from "@/lib/offline-warm";
import { precisionWord, reportTypeWord, statusWord } from "@/lib/i18n/words";

const STYLE_FR: Record<string, string> = { Standard: "Standard", "High contrast": "Contraste élevé", Night: "Nuit", Fiord: "Relief" };

// MapLibre reads `window` on import, so the map only renders in the browser.
const loadCasesMap = () => import("@/components/map/public-cases-map");
const PublicCasesMap = dynamic(loadCasesMap, {
  ssr: false,
  loading: () => <MapSkeleton />,
});

const TIME_WINDOWS = [
  { label: "1 hour", fr: "1 heure", minutes: 60 },
  { label: "24 hours", fr: "24 heures", minutes: 60 * 24 },
  { label: "7 days", fr: "7 jours", minutes: 60 * 24 * 7 },
  { label: "30 days", fr: "30 jours", minutes: 60 * 24 * 30 },
] as const;

export function CasesExplorer({ data }: { data: PublicMapData }) {
  const router = useRouter();
  useEffect(() => warmForOffline(loadCasesMap), []);
  const { lang } = useLang();
  const fr = lang === "fr";
  const [windowMin, setWindowMin] = useState<number>(60 * 24);
  const [type, setType] = useState<ReportType | "all">("all");
  const [styleName, setStyleName] = useState<AfkoOnlineMapStyleName>("public");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mapRef = useRef<MapRef>(null);

  useEffect(() => {
    const db = supabaseBrowser();
    const channel = db
      .channel("afko-public-map-updates")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "public_map_updates" },
        () => router.refresh(),
      )
      .subscribe();

    return () => {
      void db.removeChannel(channel);
    };
  }, [router]);

  const clusters = useMemo<QuarterCluster[]>(() => {
    const byQ = new Map<string, QuarterCluster & { mmiSum: number }>();
    for (const r of data.reports) {
      if (r.minutesAgo > windowMin) continue;
      if (type !== "all" && r.type !== type) continue;
      const q = data.quarters.find((x) => x.id === r.quarterId);
      if (!q) continue;
      const c = byQ.get(q.id) ?? { ...q, count: 0, avgMmi: 0, mmiSum: 0, byType: {}, latestMinutesAgo: Infinity };
      c.count += 1;
      c.mmiSum += r.mmi;
      c.byType[r.type] = (c.byType[r.type] ?? 0) + 1;
      c.latestMinutesAgo = Math.min(c.latestMinutesAgo, r.minutesAgo);
      byQ.set(q.id, c);
    }
    return [...byQ.values()]
      .map(({ mmiSum, ...c }) => ({ ...c, avgMmi: mmiSum / c.count }))
      .sort((a, b) => b.count - a.count);
  }, [data, windowMin, type]);

  const events = useMemo(() => data.events.filter((e) => e.minutesAgo <= windowMin), [data.events, windowMin]);
  const total = clusters.reduce((n, c) => n + c.count, 0);

  const focus = (lon: number, lat: number, zoom = 12.5) => {
    mapRef.current?.flyTo({ center: [lon, lat], zoom, duration: 900 });
    document.getElementById("cases-map")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <div className="mx-auto max-w-[1080px]">
      {/* Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="radiogroup" aria-label={fr ? "Période" : "Time"} className="segmented">
          {TIME_WINDOWS.map((w) => (
            <button
              key={w.minutes}
              type="button"
              role="radio"
              aria-checked={windowMin === w.minutes}
              onClick={() => setWindowMin(w.minutes)}
              className="segmented-item"
            >
              {fr ? w.fr : w.label}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label={fr ? "Type de signalement" : "Type of report"} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:px-0 md:pb-0 [scrollbar-width:none]">
          {[{ id: "all" as const }, ...REPORT_TYPES].map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={type === t.id}
              onClick={() => setType(t.id)}
              className={`chip shrink-0 ${type === t.id ? "chip-active" : ""}`}
            >
              {t.id === "all" ? (fr ? "Tous les types" : "All types") : reportTypeWord(t.id, lang)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Map */}
        <div id="cases-map" className="relative h-[62svh] min-h-[420px] overflow-hidden rounded-[1.5rem] border border-mist/70 bg-paper lg:h-[640px]">
          <PublicCasesMap
            clusters={clusters}
            events={events}
            styleName={styleName}
            selectedId={selectedId}
            onSelect={setSelectedId}
            mapRef={mapRef}
          />

          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
            <p className="pointer-events-auto whitespace-nowrap rounded-full bg-white/95 px-3.5 py-2 text-[0.85rem] font-semibold text-charcoal shadow-[0_6px_18px_-10px_rgb(30_30_30/0.5)]">
              {fr
                ? `${total} signalement${total === 1 ? "" : "s"} · ${clusters.length} zone${clusters.length === 1 ? "" : "s"}`
                : `${total} report${total === 1 ? "" : "s"} · ${clusters.length} area${clusters.length === 1 ? "" : "s"}`}
            </p>
            <label className="pointer-events-auto">
              <span className="sr-only">{fr ? "Style de carte" : "Map style"}</span>
              <select
                value={styleName}
                onChange={(e) => setStyleName(e.target.value as AfkoOnlineMapStyleName)}
                className="h-10 max-w-[9.5rem] cursor-pointer rounded-full border-0 bg-white/95 pl-3.5 pr-7 text-[0.85rem] font-semibold text-charcoal shadow-[0_6px_18px_-10px_rgb(30_30_30/0.5)] focus:outline-none focus:ring-4 focus:ring-indigo/15"
              >
                {PUBLIC_STYLE_OPTIONS.map((o) => (
                  <option key={o.name} value={o.name}>
                    {fr ? (STYLE_FR[o.label] ?? o.label) : o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <Legend fr={fr} />
        </div>

        {/* Side panel */}
        <aside className="flex flex-col gap-4 lg:h-[640px]">
          <div className="flex min-h-0 flex-1 flex-col rounded-[1.5rem] border border-mist/70 bg-white">
            <div className="border-b border-mist/60 px-5 py-4">
              <h2 className="font-display text-[1.35rem] leading-tight text-charcoal">{fr ? "Par quartier" : "By neighbourhood"}</h2>
              <p className="text-[0.85rem] text-slate">{fr ? "Touchez un lieu pour le voir sur la carte." : "Tap a place to see it on the map."}</p>
            </div>
            {clusters.length === 0 ? (
              <p className="px-5 py-8 text-center text-[0.95rem] text-slate">{fr ? "Aucun signalement pour ce filtre." : "No reports for this filter."}</p>
            ) : (
              <ul className="min-h-0 flex-1 divide-y divide-mist/50 overflow-y-auto">
                {clusters.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(c.id);
                        focus(c.lon, c.lat, 13);
                      }}
                      className={`flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-paper ${c.id === selectedId ? "bg-paper" : ""}`}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo text-[0.85rem] font-bold tabular-nums text-white">
                        {c.count}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-charcoal">{c.name}</span>
                        <span className="block text-[0.82rem] text-slate">
                          {c.town} · {intensityWord(c.avgMmi, lang)} · {timeAgo(c.latestMinutesAgo, lang)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="border-t border-mist/60 px-5 py-3 text-[0.8rem] leading-snug text-slate">
              {fr ? "Les signalements sont regroupés par quartier. Les lieux exacts et les noms ne sont jamais montrés." : "Reports are grouped by neighbourhood. Exact locations and names are never shown."}
            </p>
          </div>
          <SaveOfflineMap />
        </aside>
      </div>

      {/* FR-ALR-04: phone notifications for approved alerts */}
      <div className="mt-6 max-w-[560px]">
        <AlertNotifications />
      </div>

      {/* Recent events (FR-PUB-02) */}
      <section aria-labelledby="events-heading" className="mt-14">
        <h2 id="events-heading" className="section-title">
          {fr ? "Événements récents" : "Recent events"}
        </h2>
        {events.length === 0 ? (
          <p className="mt-4 text-slate">{fr ? "Aucun événement sur cette période. Essayez « 7 jours » ou « 30 jours »." : "No events in this time range. Try “7 days” or “30 days”."}</p>
        ) : (
          <ul className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {events.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => focus(e.zone.lon, e.zone.lat, 11.5)}
                  className="flex h-full w-full flex-col rounded-[1.5rem] border border-mist/70 bg-white p-5 text-left transition-[border-color,transform] hover:-translate-y-0.5 hover:border-slate"
                >
                  <div className="flex items-center justify-between gap-3">
                    <StatusPill status={e.status} label={statusWord(e.status, lang)} />
                    <span className="text-[0.82rem] text-slate">{timeAgo(e.minutesAgo, lang)}</span>
                  </div>
                  <p className="mt-3 text-[1.08rem] font-bold leading-snug text-charcoal">{e.area}</p>
                  <p className="mt-1 text-[0.9rem] text-slate">
                    {fr
                      ? `Ressenti : ${intensityWord(e.felt, lang)} · ${e.reportCount} signalement${e.reportCount === 1 ? "" : "s"}`
                      : `Felt: ${intensityWord(e.felt)} · ${e.reportCount} report${e.reportCount === 1 ? "" : "s"}`}
                  </p>
                  <p className="mt-0.5 text-[0.82rem] text-slate">
                    {fr ? `${precisionWord(e.precisionLabel, lang)} · mis à jour ${timeAgo(e.updatedMinutesAgo, lang)}` : `${e.precisionLabel} · updated ${timeAgo(e.updatedMinutesAgo)}`}
                  </p>
                  <div className="mt-auto pt-4">
                    <Confidence value={e.confidence} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatusPill({ status, label }: { status: "Confirmed" | "Under review" | "Not confirmed"; label: string }) {
  const cls =
    status === "Confirmed" ? "bg-charcoal text-white" : status === "Under review" ? "bg-watch/40 text-charcoal" : "bg-paper text-slate";
  return <span className={`rounded-full px-3 py-1 text-[0.78rem] font-bold ${cls}`}>{label}</span>;
}

function Legend({ fr }: { fr: boolean }) {
  return (
    <div className="pointer-events-none absolute bottom-9 left-3 hidden rounded-2xl bg-white/95 px-3.5 py-3 text-[0.78rem] text-charcoal shadow-[0_6px_18px_-10px_rgb(30_30_30/0.5)] sm:block">
      <SummitKeyRow className="mb-1.5" />
      <p className="flex items-center gap-2">
        <span className="grid size-5 place-items-center rounded-full bg-indigo text-[0.6rem] font-bold text-white ring-2 ring-white">5</span>
        {fr ? "Signalements dans un quartier" : "Reports in a neighbourhood"}
      </p>
      <p className="mt-1.5 flex items-center gap-2">
        <span className="h-3.5 w-5 rounded-full border-[1.5px] border-dashed border-indigo bg-indigo/10" />
        {fr ? "Où l’événement a le plus probablement commencé" : "Where the event most likely started"}
      </p>
    </div>
  );
}

function MapSkeleton() {
  return (
    <div className="grid size-full place-items-center bg-[linear-gradient(110deg,#eef0f3_30%,#f7f8fa_50%,#eef0f3_70%)] bg-[length:200%_100%] motion-safe:animate-[shimmer_1.4s_linear_infinite]">
      <p className="text-[0.9rem] font-semibold text-slate">{useLang().lang === "fr" ? "Chargement de la carte…" : "Loading map…"}</p>
    </div>
  );
}
