"use client";

import { useMemo, useState, type Ref } from "react";
import { Layer, Marker, Popup, Source, type MapRef } from "react-map-gl/maplibre";
import { ellipseFeature } from "@/lib/map/geo";
import type { AfkoOnlineMapStyleName } from "@/lib/map/map-config";
import type { PublicEvent } from "@/lib/data/public";
import { useLang } from "@/lib/i18n/client";
import { precisionWord, reportTypeWord } from "@/lib/i18n/words";
import { intensityWord, type ReportType } from "@/lib/reports";
import { AfkoMap } from "./afko-map";

export type QuarterCluster = {
  id: string;
  name: string;
  town: string;
  lat: number;
  lon: number;
  count: number;
  avgMmi: number;
  byType: Partial<Record<ReportType, number>>;
  latestMinutesAgo: number;
};

type Props = {
  clusters: QuarterCluster[];
  events: PublicEvent[];
  styleName: AfkoOnlineMapStyleName;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  mapRef: Ref<MapRef>;
};

/**
 * Public map (FR-PUB-05): reports grouped by neighbourhood, a
 * neighbourhood-level heatmap and event zones. No individual report is drawn.
 */
export default function PublicCasesMap({ clusters, events, styleName, selectedId, onSelect, mapRef }: Props) {
  const { lang } = useLang();
  const fr = lang === "fr";
  const heat = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: clusters.map((c) => ({
        type: "Feature",
        properties: { weight: c.count },
        geometry: { type: "Point", coordinates: [c.lon, c.lat] },
      })),
    }),
    [clusters],
  );

  const zones = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: events.map((e) =>
        ellipseFeature(e.zone.lon, e.zone.lat, e.zone.semiMajorKm, e.zone.semiMinorKm, e.zone.bearingDeg, {
          id: e.id,
          lower: e.precisionLabel === "Lower precision",
        }),
      ),
    }),
    [events],
  );

  const max = Math.max(1, ...clusters.map((c) => c.count));
  // open on the area with reports (computed once, so filters do not move the map)
  const [initialBounds] = useState<[number, number, number, number] | undefined>(() =>
    clusters.length
      ? [
          Math.min(...clusters.map((c) => c.lon)) - 0.02,
          Math.min(...clusters.map((c) => c.lat)) - 0.02,
          Math.max(...clusters.map((c) => c.lon)) + 0.02,
          Math.max(...clusters.map((c) => c.lat)) + 0.02,
        ]
      : undefined,
  );
  const selected = clusters.find((c) => c.id === selectedId) ?? null;
  const dark = styleName === "dark" || styleName === "terrain";

  return (
    <AfkoMap styleName={styleName} mapRef={mapRef} initialBounds={initialBounds} onClick={() => onSelect(null)} summitKey="mobile">
      <Source id="report-heat" type="geojson" data={heat}>
        <Layer
          id="report-heat"
          type="heatmap"
          maxzoom={14}
          paint={{
            "heatmap-weight": ["interpolate", ["linear"], ["get", "weight"], 0, 0, max, 1],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 13, 1.4],
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 9, 26, 12, 60, 14, 90],
            "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.55, 14, 0],
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(84,88,123,0)",
              0.25,
              "rgba(84,88,123,0.35)",
              0.55,
              "rgba(242,153,74,0.55)",
              0.85,
              "rgba(214,96,64,0.7)",
              1,
              "rgba(192,57,43,0.8)",
            ],
          }}
        />
      </Source>

      <Source id="event-zones" type="geojson" data={zones}>
        <Layer
          id="event-zone-fill"
          type="fill"
          paint={{ "fill-color": dark ? "#a0ff9f" : "#222a5e", "fill-opacity": ["case", ["get", "lower"], 0.05, 0.1] }}
        />
        <Layer
          id="event-zone-line"
          type="line"
          paint={{
            "line-color": dark ? "#a0ff9f" : "#222a5e",
            "line-width": 1.6,
            "line-opacity": 0.8,
            "line-dasharray": [2, 2],
          }}
        />
      </Source>

      {events.map((e) => (
        <Marker key={e.id} longitude={e.zone.lon} latitude={e.zone.lat} anchor="center">
          <span className="pointer-events-none rounded-full bg-white/95 px-2.5 py-1 text-[0.72rem] font-semibold text-indigo shadow-[0_2px_8px_rgb(0_0_0/0.15)]">
            {precisionWord(e.precisionLabel, lang)}
          </span>
        </Marker>
      ))}

      {clusters.map((c) => {
        const size = Math.round(28 + Math.sqrt(c.count / max) * 18);
        const active = c.id === selectedId;
        return (
          <Marker
            key={c.id}
            longitude={c.lon}
            latitude={c.lat}
            anchor="center"
            onClick={(ev) => {
              ev.originalEvent.stopPropagation();
              onSelect(c.id);
            }}
          >
            <button
              type="button"
              aria-label={`${c.name}: ${c.count} ${fr ? "signalement" : "report"}${c.count === 1 ? "" : "s"}`}
              className={`grid place-items-center rounded-full text-[0.85rem] font-bold tabular-nums text-white transition-transform hover:scale-105 ${
                active ? "bg-charcoal ring-4 ring-mint" : "bg-indigo ring-2 ring-white"
              }`}
              style={{ width: size, height: size }}
            >
              {c.count}
            </button>
          </Marker>
        );
      })}

      {selected && (
        <Popup
          longitude={selected.lon}
          latitude={selected.lat}
          anchor="bottom"
          offset={30}
          closeButton={false}
          closeOnClick={false}
          maxWidth="260px"
          className="afko-popup"
        >
          <p className="text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-slate">{selected.town}</p>
          <p className="font-display text-[1.25rem] leading-tight text-charcoal">{selected.name}</p>
          <p className="mt-1 text-[0.9rem] text-charcoal">
            <strong>{selected.count}</strong> {fr ? "signalement" : "report"}
            {selected.count === 1 ? "" : "s"} · {intensityWord(selected.avgMmi, lang)}
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.8rem] text-slate">
            {Object.entries(selected.byType).map(([t, n]) => (
              <li key={t}>
                {reportTypeWord(t, lang)} {n}
              </li>
            ))}
          </ul>
        </Popup>
      )}
    </AfkoMap>
  );
}
