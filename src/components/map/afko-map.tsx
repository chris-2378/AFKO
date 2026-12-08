"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import Map, {
  AttributionControl,
  Marker,
  NavigationControl,
  ScaleControl,
  type MapLayerMouseEvent,
  type MapRef,
} from "react-map-gl/maplibre";
import { setWorkerUrl, type Map as MaplibreMap, type StyleSpecification } from "maplibre-gl";
import { useAfkoMapMode } from "@/hooks/use-online";
import {
  AFKO_MAP_ATTRIBUTION,
  AFKO_MAP_CENTER,
  AFKO_MAX_BOUNDS,
  AFKO_ONLINE_MAP_STYLES,
  type AfkoOnlineMapStyleName,
} from "@/lib/map/map-config";
import { loadCleanStyle } from "@/lib/map/clean-style";
import { loadOfflineStyle } from "@/lib/map/offline-map";
import { useLang } from "@/lib/i18n/client";
import { SUMMIT, SummitKeyRow, SummitSymbol } from "./summit";

type AfkoMapProps = {
  styleName?: AfkoOnlineMapStyleName;
  children?: ReactNode;
  mapRef?: Ref<MapRef>;
  interactiveLayerIds?: string[];
  onClick?: (e: MapLayerMouseEvent) => void;
  onMoveEnd?: () => void;
  initialZoom?: number;
  /** [west, south, east, north]: open the map fitted to this area */
  initialBounds?: [number, number, number, number];
  /** shown over the map when offline and no Fako map is saved */
  offlineFallback?: ReactNode;
  className?: string;
  /** small "Mount Cameroon summit" key: "always", or "mobile" when the page's own legend shows it on larger screens */
  summitKey?: "always" | "mobile";
};

// Served from public/vendor (copied on dev/build), see scripts/copy-maplibre-worker.mjs.
setWorkerUrl("/vendor/maplibre-gl-worker.mjs");

/**
 * One map for every AFKO page. Online it uses OpenFreeMap; with no
 * connection it switches to the saved Fako PMTiles map automatically.
 */
export function AfkoMap({
  styleName = "public",
  children,
  mapRef,
  interactiveLayerIds,
  onClick,
  onMoveEnd,
  initialZoom,
  initialBounds,
  offlineFallback,
  className,
  summitKey = "always",
}: AfkoMapProps) {
  const mode = useAfkoMapMode();
  const fr = useLang().lang === "fr";
  const [offline, setOffline] = useState<{ style: StyleSpecification | null; checked: boolean }>({ style: null, checked: false });
  const dark = styleName === "dark" || styleName === "terrain";
  // online style, cleaned of missing sprite images; falls back to the plain URL if that fails
  const styleUrl = AFKO_ONLINE_MAP_STYLES[styleName];
  const [online, setOnline] = useState<{ url: string; style: StyleSpecification | string } | null>(null);
  // where the summit is relative to the view: null = on screen, else the screen angle towards it
  const mapObj = useRef<MaplibreMap | null>(null);
  const [summitAway, setSummitAway] = useState<number | null>(null);
  const trackSummit = (map: MaplibreMap) => {
    const pt = map.project([SUMMIT.lon, SUMMIT.lat]);
    const { clientWidth: w, clientHeight: h } = map.getContainer();
    const inside = pt.x >= 8 && pt.y >= 8 && pt.x <= w - 8 && pt.y <= h - 8;
    setSummitAway(inside ? null : Math.round((Math.atan2(pt.y - h / 2, pt.x - w / 2) * 180) / Math.PI));
  };

  useEffect(() => {
    if (mode === "offline") return;
    let cancelled = false;
    loadCleanStyle(styleUrl)
      .then((style) => !cancelled && setOnline({ url: styleUrl, style }))
      .catch(() => !cancelled && setOnline({ url: styleUrl, style: styleUrl }));
    return () => {
      cancelled = true;
    };
  }, [mode, styleUrl]);

  useEffect(() => {
    if (mode !== "offline") return;
    let cancelled = false;
    loadOfflineStyle(dark ? "dark" : "light")
      .then((style) => !cancelled && setOffline({ style, checked: true }))
      .catch(() => !cancelled && setOffline({ style: null, checked: true }));
    return () => {
      cancelled = true;
    };
  }, [mode, dark]);

  if (mode === "offline" && !offline.style) {
    return (
      <div className={`grid size-full place-items-center bg-paper p-6 text-center ${className ?? ""}`}>
        {offline.checked ? offlineFallback ?? <OfflineNoMap /> : <p className="text-slate">{fr ? "Ouverture de la carte hors ligne…" : "Opening the offline map…"}</p>}
      </div>
    );
  }

  // first online load: wait for the style (later switches keep the old one until the new one is ready)
  if (mode !== "offline" && !online) {
    return <div className={`grid size-full place-items-center bg-paper text-[0.9rem] font-semibold text-slate ${className ?? ""}`}>{fr ? "Chargement de la carte…" : "Loading map…"}</div>;
  }

  return (
    <div className={`relative size-full ${className ?? ""}`}>
      <Map
        ref={mapRef}
        mapStyle={mode === "offline" && offline.style ? offline.style : (online?.style ?? styleUrl)}
        initialViewState={
          initialBounds
            ? { bounds: initialBounds, fitBoundsOptions: { padding: { top: 70, bottom: 50, left: 40, right: 40 }, maxZoom: 12.6 } }
            : { ...AFKO_MAP_CENTER, zoom: initialZoom ?? AFKO_MAP_CENTER.zoom }
        }
        maxBounds={AFKO_MAX_BOUNDS}
        minZoom={8.5}
        maxZoom={17}
        style={{ width: "100%", height: "100%" }}
        attributionControl={false}
        dragRotate={false}
        pitchWithRotate={false}
        touchPitch={false}
        cooperativeGestures={false}
        interactiveLayerIds={interactiveLayerIds}
        onClick={onClick}
        onMoveEnd={(e) => {
          trackSummit(e.target);
          onMoveEnd?.();
        }}
        onLoad={(e) => {
          // some OpenFreeMap styles name sprite images they do not ship (e.g. "wood-pattern" in Dark)
          const map = e.target;
          mapObj.current = map;
          trackSummit(map);
          map.setMissingStyleImageResolver((id) => {
            if (!map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
          });
        }}
        reuseMaps
      >
        <AttributionControl compact customAttribution={AFKO_MAP_ATTRIBUTION} position="bottom-right" />
        <NavigationControl showCompass={false} position="bottom-right" />
        <ScaleControl position="bottom-left" unit="metric" />
        {/* the summit on every map, drawn first so every other mark sits above it */}
        <Marker longitude={SUMMIT.lon} latitude={SUMMIT.lat} anchor="center">
          <span
            role="img"
            data-summit="marker"
            aria-label={fr ? "Sommet du mont Cameroun, 4 040 m" : `${SUMMIT.name}, 4,040 m`}
            title={fr ? "Sommet du mont Cameroun (4 040 m)" : `${SUMMIT.name} (4,040 m)`}
            className="pointer-events-auto block"
          >
            <SummitSymbol />
          </span>
        </Marker>
        {children}
      </Map>
      {/* map key for the summit; off screen it points the way and a tap brings it into view */}
      <button
        type="button"
        data-summit="key"
        onClick={() => mapObj.current?.flyTo({ center: [SUMMIT.lon, SUMMIT.lat], zoom: Math.min(mapObj.current.getZoom(), 11.5), duration: 900 })}
        aria-label={
          fr
            ? summitAway === null
              ? "Le sommet du mont Cameroun (4 040 m) est sur la carte"
              : "Montrer le sommet du mont Cameroun sur la carte"
            : summitAway === null
              ? `${SUMMIT.name} (4,040 m) is shown on the map`
              : `Show ${SUMMIT.name} on the map`
        }
        className={`absolute bottom-[4.25rem] left-3 z-[1] flex items-center gap-1.5 rounded-full bg-white/95 py-1 pl-1.5 pr-2.5 text-[0.72rem] font-semibold text-charcoal shadow-[0_6px_18px_-10px_rgb(30_30_30/0.5)] sm:bottom-9 ${summitKey === "mobile" ? (summitAway === null ? "sm:hidden" : "sm:bottom-auto sm:top-16") : ""}`}
      >
        <SummitKeyRow />
        {summitAway !== null && (
          <span className="flex items-center gap-1 border-l border-mist pl-1.5 text-[#8a0f78]">
            <svg viewBox="0 0 16 16" className="size-3.5" style={{ transform: `rotate(${summitAway}deg)` }} aria-hidden="true">
              <path d="M2 8h10M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="hidden min-[400px]:inline">{fr ? "toucher pour voir" : "tap to show"}</span>
          </span>
        )}
      </button>
    </div>
  );
}

function OfflineNoMap() {
  const fr = useLang().lang === "fr";
  return (
    <div className="max-w-xs">
      <p className="font-display text-[1.4rem] leading-tight text-charcoal">{fr ? "Vous êtes hors ligne" : "You are offline"}</p>
      <p className="mt-2 text-[0.95rem] text-slate">
        {fr
          ? "La carte du Fako n’est pas encore enregistrée sur ce téléphone. Au prochain passage en ligne, touchez « Enregistrer » sous « Carte hors ligne du Fako »."
          : "The map of Fako is not saved on this phone yet. Next time you are online, tap “Save” under “Offline map of Fako”."}
      </p>
    </div>
  );
}
