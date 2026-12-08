"use client";

import { SummitKeyRow } from "@/components/map/summit";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { Confidence } from "@/components/app/confidence";
import type { OpsLayer } from "@/components/map/operations-map";
import type { OperationsMapData, OpsEvent } from "@/lib/data/operations";
import { timeAgo } from "@/lib/reports";

const OperationsMap = dynamic(() => import("@/components/map/operations-map"), {
  ssr: false,
  loading: () => <div className="grid size-full place-items-center bg-paper text-[0.9rem] font-semibold text-slate">Loading map…</div>,
});

const LAYERS: { id: OpsLayer; label: string }[] = [
  { id: "events", label: "Event + oval" },
  { id: "stations", label: "Stations" },
  { id: "seismoscopes", label: "Seismoscopes" },
  { id: "heat", label: "Report heatmap" },
  { id: "gaps", label: "Coverage gaps" },
  { id: "elevation", label: "Elevation bands" },
  { id: "drone", label: "Drone task" },
];

export function OperationsExplorer({ data }: { data: OperationsMapData }) {
  const [visible, setVisible] = useState<Record<OpsLayer, boolean>>({
    events: true,
    stations: true,
    seismoscopes: true,
    heat: true,
    gaps: true,
    elevation: false,
    drone: true,
  });
  const [showTruth, setShowTruth] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(data.events[0]?.id ?? null);
  const mapRef = useRef<MapRef>(null);
  const ev = data.events.find((e) => e.id === selectedId) ?? null;
  const offline = data.stations.filter((s) => s.status === "offline");
  const agree = ev?.scopeReadings.filter((r) => r.agrees) ?? [];

  function select(e: OpsEvent) {
    setSelectedId(e.id);
    mapRef.current?.flyTo({ center: [e.lon, e.lat], zoom: Math.max(10.5, Math.min(12, 13 - Math.log2(e.semiMajorKm + 1))), duration: 900 });
  }

  return (
    <div className="mx-auto max-w-[1200px]">
      <div role="group" aria-label="Map layers" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0 [scrollbar-width:none]">
        {LAYERS.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={visible[l.id]}
            onClick={() => setVisible((v) => ({ ...v, [l.id]: !v[l.id] }))}
            className={`chip shrink-0 gap-1.5 ${visible[l.id] ? "chip-active" : ""}`}
          >
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {visible[l.id] ? <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" /> : <circle cx="8" cy="8" r="5" />}
            </svg>
            {l.label}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative h-[64svh] min-h-[440px] overflow-hidden rounded-[1.5rem] border border-mist/70 bg-paper lg:h-[720px]">
          <OperationsMap data={data} event={ev} visible={visible} showTruth={showTruth} mapRef={mapRef} />
          <Legend />
        </div>

        <aside className="flex flex-col gap-4">
          {/* Events in the last 7 days, held ones included (analysts see why) */}
          <Card>
            <p className="font-bold text-charcoal">Events, last 7 days</p>
            {data.events.length === 0 ? (
              <p className="mt-1 text-[0.88rem] text-slate">No events yet. Run the simulator or wait for new evidence.</p>
            ) : (
              <ul className="mt-2 -mx-2 flex max-h-[232px] flex-col overflow-y-auto">
                {data.events.map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-pressed={e.id === selectedId}
                      onClick={() => select(e)}
                      className={`flex w-full items-start justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors ${
                        e.id === selectedId ? "bg-paper" : "hover:bg-paper/60"
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-[0.9rem] font-semibold text-charcoal">
                          <span className={`size-2 shrink-0 rounded-full ${DOT[e.publicStatus] ?? "bg-mist"}`} aria-hidden="true" />
                          <span className="truncate">{e.internalStatus}</span>
                        </span>
                        <span className="block truncate pl-4 text-[0.8rem] text-slate">
                          {e.area} · {timeAgo(e.minutesAgo)}
                        </span>
                      </span>
                      <span className="shrink-0 pt-0.5 text-[0.82rem] tabular-nums text-slate">{e.confidence.toFixed(2)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {ev && (
            <Card>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[0.75rem] font-bold uppercase tracking-[0.08em] text-slate">
                    Event · v{ev.version}
                    {ev.version > 1 ? " · Updated" : ""}
                  </p>
                  <p className="mt-0.5 text-[1.1rem] font-bold leading-snug text-charcoal">{ev.internalStatus}</p>
                </div>
                <span className="shrink-0 text-[0.82rem] text-slate">{timeAgo(ev.minutesAgo)}</span>
              </div>
              <p className="mt-1 text-[0.88rem] text-slate">
                {ev.area} · {ev.magnitude != null ? `M ${ev.magnitude.toFixed(1)} (indicative)` : "no magnitude"} ·{" "}
                {ev.maxMmi != null ? `max MMI ${ev.maxMmi.toFixed(1)}` : "not felt"}
              </p>
              <p className="text-[0.88rem] text-slate">
                {ev.precision === "preliminary" ? "Preliminary location" : "Lower precision"}, oval {ev.semiMajorKm.toFixed(1)} × {ev.semiMinorKm.toFixed(1)} km ·
                data {timeAgo(ev.updatedMinutesAgo)}
              </p>
              <p className="text-[0.88rem] text-slate">
                Public: {ev.publicStatus === "Hidden" ? "not shown" : ev.publicStatus}
                {ev.proposedLevel && ev.proposedLevel !== "green" ? ` · ${ev.proposedLevel === "red" ? "Red" : "Yellow"} proposed, waiting for approval` : ""}
              </p>
              <div className="mt-4">
                <Confidence value={ev.confidence} />
              </div>
              <dl className="mt-4 grid gap-2.5 text-[0.85rem]">
                <Part label="Stations (S)" weight="0.5" value={ev.breakdown.stations} detail={`${ev.triggered.length} of ${ev.stationsWorking} working triggered${ev.triggered.length === 1 ? " (one alone is not enough)" : ""}`} />
                <Part label="Seismoscopes (K)" weight="0.2" value={ev.breakdown.seismoscopes} detail={`${agree.length} of ${ev.scopeReadings.length} with a reading agree`} />
                <Part
                  label="People (P)"
                  weight="0.3"
                  value={ev.breakdown.people}
                  detail={`${ev.reportCount} of ${ev.reportsTotal} reports counted, ${ev.quartersReporting} ${ev.quartersReporting === 1 ? "quarter" : "quarters"}`}
                />
              </dl>
              <Link
                href={`/portal/events/${ev.id}`}
                className="mt-4 inline-flex text-sm font-semibold text-indigo underline underline-offset-2"
              >
                Open event timeline and history
              </Link>
            </Card>
          )}

          {/* Offline sensors (FR-FUS-11) */}
          {offline.length > 0 && (
            <Card tone="warn">
              <p className="font-bold text-charcoal">Coverage gap</p>
              {offline.map((s) => (
                <p key={s.id} className="mt-1 text-[0.88rem] text-charcoal/80">
                  <strong>{s.code}</strong> ({s.name}) offline since: {s.lastDataMinutesAgo != null ? timeAgo(s.lastDataMinutesAgo) : "unknown"}. Events near it are
                  located with lower precision. It does not lower an event&apos;s score: S counts working stations only.
                </p>
              ))}
            </Card>
          )}

          {/* Accuracy panel (FR-ORG-06) */}
          {ev?.truth && (
            <Card>
              <div className="flex items-center justify-between">
                <p className="font-bold text-charcoal">Accuracy (simulation)</p>
                <label className="flex cursor-pointer items-center gap-2 text-[0.82rem] text-slate">
                  <input type="checkbox" checked={showTruth} onChange={(e) => setShowTruth(e.target.checked)} className="size-4 accent-charcoal" />
                  Show true point
                </label>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Stat label="Location error" value={`${ev.truth.errorKm.toFixed(2)} km`} ok={ev.truth.errorKm < 3} />
                <Stat label="Timing error" value={ev.truth.timingErrorS != null ? `${ev.truth.timingErrorS.toFixed(2)} s` : "n/a"} ok={(ev.truth.timingErrorS ?? 0) < 2} />
                <Stat
                  label="Pranks held"
                  value={data.prankRejection != null ? `${Math.round(data.prankRejection * 100)}%` : "n/a"}
                  ok={data.prankRejection == null || data.prankRejection === 1}
                />
              </dl>
            </Card>
          )}

          {/* Drone task (FR-ALR-06, FR-ORG-13) */}
          {ev?.droneTask && (
            <Card>
              <p className="text-[0.75rem] font-bold uppercase tracking-[0.08em] text-forest">
                Drone task card ·{" "}
                {ev.droneTask.trigger === "issued" ? "issued with the alert" : ev.droneTask.trigger === "proposed" ? "ready if the alert is approved" : "suggestion"}
              </p>
              <p className="mt-1 font-bold text-charcoal">{ev.droneTask.title}</p>
              <p className="mt-1 text-[0.88rem] text-slate">{ev.droneTask.reason}.</p>
              <p className="mt-2 text-[0.88rem] text-slate">
                Optional, for the responding organisation: a drone can reach slopes and roads teams cannot reach safely, take photos and video of
                cracks, rockfall and damage, and show which roads are open, saving hours of ground survey.
              </p>
              <p className="mt-2 text-[0.88rem] text-slate">
                {ev.droneTask.partner}. AFKO does not fly drones and gives no flight plan: the area on the map is where a survey could help. The
                organisation decides whether to use it.
              </p>
              <p className="mt-2 text-[0.8rem] font-semibold text-charcoal">Before any flight (Order 157/PM):</p>
              <ul className="mt-1 list-disc pl-5 text-[0.8rem] text-slate">
                <li>certified drone operator</li>
                <li>licensed remote pilot</li>
                <li>valid insurance</li>
                <li>48 hours&apos; notice to the local authority</li>
              </ul>
              <button
                type="button"
                onClick={() => mapRef.current?.flyTo({ center: [ev.droneTask!.center.lon, ev.droneTask!.center.lat], zoom: 12.5, duration: 900 })}
                className="mt-3 text-sm font-semibold text-indigo underline underline-offset-2"
              >
                Show area on map
              </button>
              <Link
                href={`/portal/notifications?event=${ev.id}&kind=drone`}
                className="mt-3 ml-4 inline-flex text-sm font-semibold text-indigo underline underline-offset-2"
              >
                Send to a responder
              </Link>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

const DOT: Record<string, string> = {
  Confirmed: "bg-forest",
  "Under review": "bg-watch-strong",
  "Not confirmed": "bg-slate",
  Hidden: "bg-mist",
};

function Card({ children, tone }: { children: ReactNode; tone?: "warn" }) {
  return <section className={`rounded-[1.5rem] border p-5 ${tone === "warn" ? "border-watch-strong/40 bg-watch/15" : "border-mist/70 bg-white"}`}>{children}</section>;
}

function Part({ label, weight, value, detail }: { label: string; weight: string; value: number; detail: string }) {
  return (
    <div>
      <div className="flex justify-between gap-2">
        <dt className="font-semibold text-charcoal">
          {label} <span className="font-normal text-slate">× {weight}</span>
        </dt>
        <dd className="tabular-nums text-charcoal">{value.toFixed(2)}</dd>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-mist/40">
        <div className="h-full rounded-full bg-indigo" style={{ width: `${value * 100}%` }} />
      </div>
      <p className="mt-0.5 text-[0.78rem] text-slate">{detail}</p>
    </div>
  );
}

function Stat({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="rounded-2xl bg-paper px-2 py-3">
      <dd className={`text-[1.1rem] font-bold tabular-nums ${ok ? "text-forest" : "text-error"}`}>{value}</dd>
      <dt className="text-[0.72rem] leading-tight text-slate">{label}</dt>
    </div>
  );
}

function Legend() {
  const row = "flex items-center gap-2";
  return (
    <div className="pointer-events-none absolute bottom-10 left-3 hidden rounded-2xl bg-white/95 px-3.5 py-3 text-[0.75rem] text-charcoal shadow-[0_6px_18px_-10px_rgb(30_30_30/0.5)] sm:block">
      <SummitKeyRow className="mb-1" />
      <p className={row}>
        <svg viewBox="0 0 20 18" className="h-3.5 w-4" aria-hidden="true">
          <path d="M10 1 19 17H1Z" fill="#222a5e" />
        </svg>
        Station, triggered
      </p>
      <p className={`${row} mt-1`}>
        <svg viewBox="0 0 20 18" className="h-3.5 w-4" aria-hidden="true">
          <path d="M10 1 19 17H1Z" fill="#bac1cc" stroke="#54587b" strokeDasharray="2 2" />
        </svg>
        Station, offline
      </p>
      <p className={`${row} mt-1`}>
        <span className="ml-0.5 size-2.5 rotate-45 bg-forest" />
        Seismoscope agrees
      </p>
      <p className={`${row} mt-1`}>
        <span className="ml-0.5 size-2.5 rotate-45 bg-watch-strong" />
        Seismoscope does not agree
      </p>
      <p className={`${row} mt-1`}>
        <span className="ml-0.5 size-2.5 rotate-45 border border-slate bg-mist" />
        Seismoscope, no reading
      </p>
      <p className={`${row} mt-1`}>
        <span className="h-3 w-4 rounded-full border-[1.5px] border-dashed border-indigo bg-indigo/15" />
        Uncertainty oval
      </p>
      <p className={`${row} mt-1`}>
        <span className="w-4 text-center font-bold text-error">×</span>
        True epicentre (simulator)
      </p>
    </div>
  );
}
