"use client";

import { useRef } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { useLang } from "@/lib/i18n/client";
import { AfkoMap } from "./afko-map";

/** Full-screen map with a fixed centre pin: the user moves the map under the pin. */
export default function LocationPickerMap({
  start,
  onPick,
  onCancel,
}: {
  start: { lat: number; lon: number } | null;
  onPick: (lat: number, lon: number) => void;
  onCancel: () => void;
}) {
  const fr = useLang().lang === "fr";
  const ref = useRef<MapRef>(null);

  return (
    <div className="flex size-full flex-col">
      <div className="relative min-h-0 flex-1">
        <AfkoMap
          mapRef={ref}
          styleName="public"
          initialBounds={start ? [start.lon - 0.01, start.lat - 0.01, start.lon + 0.01, start.lat + 0.01] : [9.2, 4.08, 9.33, 4.19]}
        />
        {/* centre pin */}
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
          <svg viewBox="0 0 32 44" className="h-11 w-8 drop-shadow-[0_6px_6px_rgb(0_0_0/0.3)]">
            <path d="M16 43S2 26.5 2 16a14 14 0 1 1 28 0c0 10.5-14 27-14 27Z" fill="#1e1e1e" />
            <circle cx="16" cy="16" r="5.5" fill="#a0ff9f" />
          </svg>
        </div>
        <p className="pointer-events-none absolute inset-x-0 top-4 mx-auto w-fit rounded-full bg-white/95 px-4 py-2 text-[0.9rem] font-semibold text-charcoal shadow-[0_6px_18px_-10px_rgb(30_30_30/0.5)]">
          {fr ? "Déplacez la carte pour placer le point" : "Move the map to put the pin where it happened"}
        </p>
      </div>
      <div className="flex justify-center border-t border-mist/60 bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex w-full max-w-md gap-2">
          <button type="button" onClick={onCancel} className="btn flex-1 border border-mist text-charcoal hover:border-slate">
            {fr ? "Annuler" : "Cancel"}
          </button>
          <button
            type="button"
            onClick={() => {
              const c = ref.current?.getCenter();
              if (c) onPick(c.lat, c.lng);
            }}
            className="btn btn-dark flex-[2]"
          >
            {fr ? "Utiliser ce lieu" : "Use this place"}
          </button>
        </div>
      </div>
    </div>
  );
}
