"use client";

import { useMemo, useState, type Ref } from "react";
import { Layer, Marker, Popup, Source, type MapRef } from "react-map-gl/maplibre";
import type { OperationsMapData, OpsEvent } from "@/lib/data/operations";
import { ellipseFeature } from "@/lib/map/geo";
import { timeAgo } from "@/lib/reports";
import { AfkoMap } from "./afko-map";

export type OpsLayer = "stations" | "seismoscopes" | "gaps" | "events" | "heat" | "elevation" | "drone";

type Props = {
  data: OperationsMapData;
  /** The event the analyst is looking at: stations, seismoscopes and truth follow it. */
  event: OpsEvent | null;
  visible: Record<OpsLayer, boolean>;
  showTruth: boolean;
  mapRef: Ref<MapRef>;
};

type Selected = { kind: "station" | "seismoscope"; id: string } | null;

/** Analyst map (FR-ORG-03) on the Positron style. */
export default function OperationsMap({ data, event, visible, showTruth, mapRef }: Props) {
  const [selected, setSelected] = useState<Selected>(null);

  const geo = useMemo(() => {
    const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });
    const { summit } = data;
    return {
      elevation: fc(
        [...data.elevationBands].reverse().map((b) =>
          ellipseFeature(summit.lon, summit.lat, b.semiMajorKm, b.semiMinorKm, summit.bearingDeg, { label: b.label, opacity: b.opacity }),
        ),
      ),
      gap: fc(data.coverageGaps.map((g) => ({ type: "Feature", properties: { code: g.code }, geometry: { type: "Polygon", coordinates: [g.ring] } }))),
      heat: fc(
        data.heat.map((h) => ({ type: "Feature", properties: { w: h.weight }, geometry: { type: "Point", coordinates: [h.lon, h.lat] } })),
      ),
      // the selected event, plus faint ovals for the other public events
      ovals: fc(
        data.events
          .filter((e) => e.id === event?.id || e.publicStatus !== "Hidden")
          .map((e) =>
            ellipseFeature(e.lon, e.lat, e.semiMajorKm, e.semiMinorKm, e.bearingDeg, { id: e.id, lower: e.precision === "lower", selected: e.id === event?.id }),
          ),
      ),
      drone: fc(
        event?.droneTask
          ? [ellipseFeature(event.droneTask.center.lon, event.droneTask.center.lat, event.droneTask.semiMajorKm, event.droneTask.semiMinorKm, event.droneTask.bearingDeg)]
          : [],
      ),
    };
  }, [data, event]);

  const station = selected?.kind === "station" ? data.stations.find((s) => s.id === selected.id) : null;
  const scope = selected?.kind === "seismoscope" ? data.seismoscopes.find((s) => s.id === selected.id) : null;
  const picked = new Map((event?.triggered ?? []).map((t) => [t.code, t]));
  const readings = new Map((event?.scopeReadings ?? []).map((r) => [r.code, r]));
  const stationPick = station ? picked.get(station.code) : undefined;
  const scopeReading = scope ? readings.get(scope.code) : undefined;

  return (
    <AfkoMap
      styleName="operations"
      summitKey="mobile"
      mapRef={mapRef}
      initialBounds={[8.98, 4.0, 9.37, 4.25]}
      onClick={() => setSelected(null)}
    >
      <Source id="elevation" type="geojson" data={geo.elevation}>
        <Layer
          id="elevation-fill"
          type="fill"
          layout={{ visibility: visible.elevation ? "visible" : "none" }}
          paint={{ "fill-color": "#54587b", "fill-opacity": ["get", "opacity"] }}
        />
        <Layer
          id="elevation-line"
          type="line"
          layout={{ visibility: visible.elevation ? "visible" : "none" }}
          paint={{ "line-color": "#54587b", "line-opacity": 0.35, "line-width": 1 }}
        />
      </Source>

      <Source id="gap" type="geojson" data={geo.gap}>
        <Layer id="gap-fill" type="fill" layout={{ visibility: visible.gaps ? "visible" : "none" }} paint={{ "fill-color": "#c0392b", "fill-opacity": 0.08 }} />
        <Layer
          id="gap-line"
          type="line"
          layout={{ visibility: visible.gaps ? "visible" : "none" }}
          paint={{ "line-color": "#c0392b", "line-width": 1.5, "line-dasharray": [3, 2], "line-opacity": 0.8 }}
        />
      </Source>

      <Source id="heat" type="geojson" data={geo.heat}>
        <Layer
          id="heat"
          type="heatmap"
          layout={{ visibility: visible.heat ? "visible" : "none" }}
          paint={{
            "heatmap-weight": ["get", "w"],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 9, 0.7, 14, 1.6],
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 9, 10, 12, 22, 15, 40],
            "heatmap-opacity": 0.75,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(84,88,123,0)",
              0.2,
              "rgba(84,88,123,0.4)",
              0.5,
              "rgba(242,153,74,0.6)",
              0.8,
              "rgba(214,96,64,0.75)",
              1,
              "rgba(192,57,43,0.85)",
            ],
          }}
        />
      </Source>

      <Source id="drone" type="geojson" data={geo.drone}>
        <Layer
          id="drone-line"
          type="line"
          layout={{ visibility: visible.drone ? "visible" : "none" }}
          paint={{ "line-color": "#106111", "line-width": 2, "line-dasharray": [1, 1.5] }}
        />
      </Source>

      <Source id="ovals" type="geojson" data={geo.ovals}>
        <Layer
          id="oval-fill"
          type="fill"
          layout={{ visibility: visible.events ? "visible" : "none" }}
          paint={{ "fill-color": "#222a5e", "fill-opacity": ["case", ["!", ["get", "selected"]], 0.03, ["get", "lower"], 0.06, 0.14] }}
        />
        <Layer
          id="oval-line"
          type="line"
          layout={{ visibility: visible.events ? "visible" : "none" }}
          paint={{
            "line-color": "#222a5e",
            "line-width": ["case", ["!", ["get", "selected"]], 1, ["get", "lower"], 1.4, 2],
            "line-opacity": ["case", ["get", "selected"], 1, 0.35],
            "line-dasharray": [2, 1.5],
          }}
        />
      </Source>

      {/* best-fit point: only for events located from 3+ stations, always inside its oval */}
      {visible.events && event?.precision === "preliminary" && (
        <Marker longitude={event.lon} latitude={event.lat} anchor="center">
          <span className="pointer-events-none block size-3.5 rounded-full border-2 border-white bg-indigo shadow" title="Best-fit location" />
        </Marker>
      )}

      {showTruth && event?.truth && (
        <Marker longitude={event.truth.lon} latitude={event.truth.lat} anchor="center">
          <span className="pointer-events-none grid size-5 place-items-center text-[1.1rem] font-bold leading-none text-error" title="Simulator true epicentre">
            ×
          </span>
        </Marker>
      )}

      {visible.drone && event?.droneTask && (
        <Marker longitude={event.droneTask.center.lon + 0.03} latitude={event.droneTask.center.lat + 0.012} anchor="left">
          <span className="pointer-events-none rounded-full bg-forest px-2.5 py-1 text-[0.7rem] font-bold text-white">Drone task area (suggestion)</span>
        </Marker>
      )}

      {visible.stations &&
        data.stations.map((s) => {
          const off = s.status === "offline";
          return (
            <Marker
              key={s.id}
              longitude={s.lon}
              latitude={s.lat}
              anchor="bottom"
              onClick={(ev) => {
                ev.originalEvent.stopPropagation();
                setSelected({ kind: "station", id: s.id });
              }}
            >
              <button type="button" aria-label={`Station ${s.code}, ${s.status}`} className="flex flex-col items-center">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[0.68rem] font-bold leading-none ${off ? "bg-mist text-slate" : "bg-charcoal text-white"}`}
                >
                  {s.code}
                  {off && " · offline"}
                </span>
                <svg viewBox="0 0 20 18" className="mt-0.5 h-[18px] w-5" aria-hidden="true">
                  <path
                    d="M10 1 19 17H1L10 1Z"
                    fill={off ? "#bac1cc" : picked.has(s.code) ? "#222a5e" : "#ffffff"}
                    stroke={off ? "#54587b" : "#222a5e"}
                    strokeWidth="1.5"
                    strokeDasharray={off ? "2 2" : undefined}
                  />
                  {s.status === "degraded" && <circle cx="10" cy="12" r="2.4" fill="#f2c94c" />}
                </svg>
              </button>
            </Marker>
          );
        })}

      {visible.seismoscopes &&
        data.seismoscopes.map((s) => {
          const r = readings.get(s.code);
          return (
          <Marker
            key={s.id}
            longitude={s.lon}
            latitude={s.lat}
            anchor="center"
            onClick={(ev) => {
              ev.originalEvent.stopPropagation();
              setSelected({ kind: "seismoscope", id: s.id });
            }}
          >
            <button
              type="button"
              aria-label={`Seismoscope ${s.name}`}
              className={`block size-3.5 rotate-45 border-2 ${
                !r ? "border-slate bg-mist" : r.agrees ? "border-white bg-forest" : "border-white bg-watch-strong"
              } shadow`}
            />
          </Marker>
          );
        })}

      {station && (
        <Popup longitude={station.lon} latitude={station.lat} anchor="top" offset={8} closeButton={false} closeOnClick={false} className="afko-popup" maxWidth="250px">
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.08em] text-slate">Seismic station · {station.code}</p>
          <p className="font-bold text-charcoal">{station.name}</p>
          <p className="mt-1 text-[0.85rem] text-slate">
            {station.status === "offline"
              ? `Offline since: ${station.lastDataMinutesAgo != null ? timeAgo(station.lastDataMinutesAgo) : "unknown"}`
              : `${station.status === "degraded" ? "Degraded · " : ""}Last data ${station.lastDataMinutesAgo != null ? timeAgo(station.lastDataMinutesAgo) : "never"}`}
          </p>
          <p className="text-[0.85rem] text-slate">
            {stationPick
              ? `P-wave picked · fit error ${stationPick.residualS != null ? `${stationPick.residualS > 0 ? "+" : ""}${stationPick.residualS.toFixed(2)} s` : "n/a"}`
              : "Did not pick this event"}
          </p>
          {station.elevationM != null && <p className="text-[0.85rem] text-slate">Elevation {station.elevationM} m</p>}
        </Popup>
      )}
      {scope && (
        <Popup longitude={scope.lon} latitude={scope.lat} anchor="top" offset={10} closeButton={false} closeOnClick={false} className="afko-popup" maxWidth="250px">
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.08em] text-slate">Seismoscope</p>
          <p className="font-bold text-charcoal">{scope.name}</p>
          <p className="mt-1 text-[0.85rem] text-slate">
            {scopeReading
              ? `Peak ${scopeReading.peakMm} mm${scopeReading.directionDeg != null ? ` toward ${scopeReading.directionDeg}°` : ""} · ${scopeReading.agrees ? "agrees with event" : "does not agree"}`
              : `No reading for this event${scope.status !== "online" ? ` · ${scope.status}` : ""}`}
          </p>
          {scopeReading && <p className="text-[0.85rem] text-slate">Read {timeAgo(scopeReading.readMinutesAgo)}</p>}
        </Popup>
      )}

      {visible.events && event && (
        <Marker longitude={event.lon - 0.012} latitude={event.lat + 0.022} anchor="bottom">
          <span className="pointer-events-none rounded-full bg-white/95 px-2.5 py-1 text-[0.7rem] font-semibold text-indigo shadow">
            {event.precision === "preliminary" ? "Preliminary location" : "Lower precision"} · ±{event.semiMajorKm.toFixed(1)} km
          </span>
        </Marker>
      )}
    </AfkoMap>
  );
}
