# AFKO Map Implementation Guide

## Purpose

This guide explains how to implement the AFKO map using OpenFreeMap direct links, live location, event layers, report privacy, and the offline Fako map.

It follows the AFKO Software Requirements Specification:

- AFKO is a free, offline-first platform for Mount Cameroon.
- The public app must work on low-cost Android phones, 2G/3G/4G, and during power or network interruptions.
- The organisation portal must show stations, seismoscopes, coverage gaps, event points, uncertainty ovals, exact report heatmaps, and elevation bands.
- The public app must show reported cases grouped by neighbourhood, without exposing exact reporter locations or identities.
- The offline map must be a single Fako map file built from OpenStreetMap data.
- The prototype uses Next.js, TypeScript, Supabase, Leaflet/react-leaflet, Leaflet.heat, PMTiles, and protomaps-leaflet.

AFKO must never claim to predict eruptions. It must always show confidence, precision, and data age beside a result.

## Map strategy

AFKO uses two map modes:

| Mode        | Technology                   | Use                                                           |
| ----------- | ---------------------------- | ------------------------------------------------------------- |
| Online map  | MapLibre GL JS + OpenFreeMap | Public map, analyst map, live event layers, and live location |
| Offline map | PMTiles + protomaps-leaflet  | Fako map when there is no internet connection                 |

OpenFreeMap provides the online basemap styles. PMTiles provides the offline Fako basemap required by the SRS.

Use OpenFreeMap only when the device has internet. When offline, switch automatically to the local PMTiles file.

## OpenFreeMap direct links

Use these direct MapLibre style URLs.

| AFKO view                  | OpenFreeMap style | Direct link                                   |
| -------------------------- | ----------------- | --------------------------------------------- |
| Public/community map       | Liberty           | https://tiles.openfreemap.org/styles/liberty  |
| Analyst/operations map     | Positron          | https://tiles.openfreemap.org/styles/positron |
| Optional high-contrast map | Bright            | https://tiles.openfreemap.org/styles/bright   |
| Optional night mode        | Dark              | https://tiles.openfreemap.org/styles/dark     |
| Optional terrain view      | Fiord 3D          | https://tiles.openfreemap.org/styles/fiord-3d |

Use **Liberty** as the default public map. Use **Positron** for the organisation portal and analyst dashboard.

Do not use the Dark or Fiord 3D styles as defaults. They are optional views only.

## Install dependencies

Run:

```bash
pnpm add maplibre-gl react-map-gl maplibre-gl-pmtiles protomaps-leaflet leaflet react-leaflet leaflet.heat
pnpm add -D @types/leaflet
```

If you use npm instead of pnpm:

```bash
npm install maplibre-gl react-map-gl maplibre-gl-pmtiles protomaps-leaflet leaflet react-leaflet leaflet.heat
npm install -D @types/leaflet
```

Import the MapLibre CSS once in the root layout:

```tsx
// src/app/layout.tsx
import "maplibre-gl/dist/maplibre-gl.css";
```

## Map configuration

Create a single map configuration file. Do not place map URLs directly inside components.

Create:

```ts
// src/lib/map/map-config.ts

export const AFKO_MAP_CENTER = {
  latitude: 4.152,
  longitude: 9.242,
  zoom: 10.5,
} as const;

export const AFKO_MAP_BOUNDS = {
  minLatitude: 3.9,
  maxLatitude: 4.4,
  minLongitude: 8.9,
  maxLongitude: 9.5,
} as const;

export const AFKO_ONLINE_MAP_STYLES = {
  public:
    "[https://tiles.openfreemap.org/styles/liberty](https://tiles.openfreemap.org/styles/liberty)",
  operations:
    "[https://tiles.openfreemap.org/styles/positron](https://tiles.openfreemap.org/styles/positron)",
  bright:
    "[https://tiles.openfreemap.org/styles/bright](https://tiles.openfreemap.org/styles/bright)",
  dark: "[https://tiles.openfreemap.org/styles/dark](https://tiles.openfreemap.org/styles/dark)",
  terrain:
    "[https://tiles.openfreemap.org/styles/fiord-3d](https://tiles.openfreemap.org/styles/fiord-3d)",
} as const;

export type AfkoOnlineMapStyleName = keyof typeof AFKO_ONLINE_MAP_STYLES;

export const AFKO_OFFLINE_MAP_URL = "/maps/fako.pmtiles";

export const AFKO_MAP_ATTRIBUTION =
  '© <a href="[https://www.openstreetmap.org/copyright](https://www.openstreetmap.org/copyright)">OpenStreetMap contributors</a>';
```

The map centre is near Buea. The bounds cover Mount Cameroon, Buea, Limbe, Tiko, and Mutengene.

## Online map component

Create a reusable online map component.

```tsx
// src/components/map/AfkoOnlineMap.tsx

"use client";

import Map, {
  NavigationControl,
  ScaleControl,
  AttributionControl,
} from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";

import {
  AFKO_MAP_CENTER,
  AFKO_ONLINE_MAP_STYLES,
  type AfkoOnlineMapStyleName,
} from "@/lib/map/map-config";

type AfkoOnlineMapProps = {
  styleName?: AfkoOnlineMapStyleName;
  children?: React.ReactNode;
};

export function AfkoOnlineMap({
  styleName = "public",
  children,
}: AfkoOnlineMapProps) {
  return (
    <Map
      mapStyle={AFKO_ONLINE_MAP_STYLES[styleName]}
      initialViewState={AFKO_MAP_CENTER}
      style={{ width: "100%", height: "100%" }}
      attributionControl={false}
      reuseMaps
    >
      <AttributionControl compact />
      <NavigationControl showCompass={false} />
      <ScaleControl />

      {children}
    </Map>
  );
}
```

Use this component wherever the user has an internet connection.

## Public map

The public map uses the **Liberty** style.

It displays:

- Current alert status.
- Recent event areas.
- Reported cases grouped by neighbourhood.
- Report heatmap.
- Event uncertainty zone, when available.
- Official organisation updates.

It must not display:

- Exact reporter locations.
- Reporter names.
- Phone numbers.
- Raw seismic waveform data.
- Raw seismoscope traces.
- Exact sensor locations, unless an authorised organisation chooses to publish them.

Create:

```tsx
// src/components/map/PublicEventMap.tsx

"use client";

import { useMap } from "react-map-gl/maplibre";
import { AfkoOnlineMap } from "./AfkoOnlineMap";

type PublicEventMapProps = {
  neighbourhoodClusters: {
    neighbourhood: string;
    latitude: number;
    longitude: number;
    reportCount: number;
    averageIntensity: number;
  }[];
  eventZones: {
    id: string;
    latitude: number;
    longitude: number;
    uncertaintyRadiusKm: number;
    confidenceLabel: "Low" | "Medium" | "High";
    status: string;
  }[];
};

export function PublicEventMap({
  neighbourhoodClusters,
  eventZones,
}: PublicEventMapProps) {
  return (
    <AfkoOnlineMap styleName="public">
      {eventZones.map((event) => (
        <EventUncertaintyCircle key={event.id} event={event} />
      ))}

      {neighbourhoodClusters.map((cluster) => (
        <NeighbourhoodReportMarker
          key={cluster.neighbourhood}
          cluster={cluster}
        />
      ))}
    </AfkoOnlineMap>
  );
}

function EventUncertaintyCircle({
  event,
}: {
  event: {
    id: string;
    latitude: number;
    longitude: number;
    uncertaintyRadiusKm: number;
    confidenceLabel: string;
    status: string;
  };
}) {
  const { current: map } = useMap();

  if (!map) return null;

  return null;
}

function NeighbourhoodReportMarker({
  cluster,
}: {
  cluster: {
    neighbourhood: string;
    latitude: number;
    longitude: number;
    reportCount: number;
    averageIntensity: number;
  };
}) {
  return null;
}
```

For the hackathon, implement the markers and uncertainty circles using MapLibre GeoJSON sources and layers. Do not draw a precise event point without an uncertainty zone.

## Analyst map

The analyst map uses the **Positron** style.

It displays:

- Seismic stations.
- Seismoscopes.
- Offline or degraded sensors.
- Coverage gaps.
- Event points.
- Event uncertainty ovals.
- Exact report heatmap.
- Elevation bands.
- Drone survey task areas, when available.

Create:

```tsx
// src/components/map/AnalystEventMap.tsx

"use client";

import { AfkoOnlineMap } from "./AfkoOnlineMap";

type AnalystEventMapProps = {
  stations: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    status: "online" | "degraded" | "offline" | "maintenance";
    lastDataAt: string | null;
  }[];

  seismoscopes: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    status: string;
    lastDataAt: string | null;
  }[];

  events: {
    id: string;
    latitude: number;
    longitude: number;
    uncertaintyRadiusKm: number;
    confidence: number;
    status: string;
  }[];

  reportHeatmap: {
    latitude: number;
    longitude: number;
    weight: number;
  }[];

  droneMissionAreas?: {
    id: string;
    geojson: GeoJSON.FeatureCollection;
  }[];
};

export function AnalystEventMap({
  stations,
  seismoscopes,
  events,
  reportHeatmap,
  droneMissionAreas,
}: AnalystEventMapProps) {
  return (
    <AfkoOnlineMap styleName="operations">
      {/* Add station, seismoscope, event, heatmap, and drone layers here */}
    </AfkoOnlineMap>
  );
}
```

Offline sensors must appear greyed out with the text:

```text
Offline since: [time]
```

The analyst must be able to see which sensors were offline during an event and how that reduced confidence.

## Live location

AFKO uses browser Geolocation for live location.

The public user can choose:

- Use precise GPS location.
- Choose a location manually on the map.
- Select a known quarter or neighbourhood.
- Submit without location, marked as “location unknown.”

AFKO must show a clear permission popup before requesting location.

Example permission message:

```text
AFKO uses your location only to place this report on the monitoring map and improve local hazard awareness.
```

Create:

```ts
// src/lib/location/geolocation.ts

export type AfkoLocation = {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  timestamp: string;
};

export function getCurrentLocation(): Promise<AfkoLocation> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Location is not supported on this device."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyMeters: position.coords.accuracy ?? null,
          timestamp: new Date(position.timestamp).toISOString(),
        });
      },
      (error) => {
        reject(new Error(error.message));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      },
    );
  });
}

export function watchLiveLocation(
  onLocation: (location: AfkoLocation) => void,
  onError: (error: GeolocationPositionError) => void,
): number {
  return navigator.geolocation.watchPosition(
    (position) => {
      onLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy ?? null,
        timestamp: new Date(position.timestamp).toISOString(),
      });
    },
    onError,
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 5000,
    },
  );
}

export function stopWatchingLocation(watchId: number): void {
  navigator.geolocation.clearWatch(watchId);
}
```

## Live location privacy

Live location is sensitive.

Apply these rules:

- Ask permission before accessing location.
- Never send location silently.
- Allow approximate location.
- Allow map-pin location.
- Allow submission without location.
- Do not show exact reporter locations publicly.
- Show neighbourhood totals publicly.
- Show exact locations only to authorised organisation roles.
- Expire live-location records automatically.
- Stop watching location when the user leaves the tracking screen.

For public reporting, use `getCurrentLocation()`.

For responders, field teams, or authorised live tracking, use `watchLiveLocation()`.

## Supabase live-location table

Create this table only for authorised live tracking.

```sql
create table public.live_locations (
  id uuid primary key default gen_random_uuid(),
  subject_type text not null
    check (subject_type in ('responder', 'field_team', 'drone_mission')),
  subject_id uuid not null,
  latitude double precision not null,
  longitude double precision not null,
  accuracy_m double precision,
  heading_deg double precision,
  speed_mps double precision,
  recorded_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes'
);

create index live_locations_subject_idx
on public.live_locations (subject_type, subject_id);

create index live_locations_recorded_at_idx
on public.live_locations (recorded_at desc);
```

Enable Row Level Security:

```sql
alter table public.live_locations
enable row level security;
```

Only authorised users may insert their own location:

```sql
create policy "authorised users can insert own live location"
on public.live_locations
for insert
with check (
  auth.uid() = subject_id
  and exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role in ('responder', 'field_team')
  )
);
```

Only authorised organisation roles may view live locations:

```sql
create policy "authorised users can view live locations"
on public.live_locations
for select
using (
  exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.role in ('analyst', 'responder', 'admin')
  )
);
```

## Realtime updates

Use Supabase Realtime for live map updates.

For the hackathon, use this approach:

- Send frequent location updates through Supabase Realtime Broadcast.
- Save only a periodic “last known location” row in Postgres.
- Update the map without refreshing the page.

Recommended update frequency:

| Data type                         | Update frequency               |
| --------------------------------- | ------------------------------ |
| Live responder location broadcast | Every 3–5 seconds              |
| Last known location database save | Every 15–30 seconds            |
| Seismic station evidence          | Immediately on arrival         |
| Seismoscope evidence              | Immediately on arrival         |
| Eyewitness report                 | Immediately after sync         |
| Event re-score                    | Immediately after new evidence |

This keeps the demo inside Supabase free-tier limits.

## Event layers

AFKO must display event evidence in layers.

| Layer                   | Public app               | Analyst portal             |
| ----------------------- | ------------------------ | -------------------------- |
| Seismic stations        | No                       | Yes                        |
| Seismoscopes            | No                       | Yes                        |
| Offline sensors         | No                       | Yes                        |
| Coverage gaps           | No                       | Yes                        |
| Event uncertainty zone  | Yes, neighbourhood-level | Yes, exact zone            |
| Report heatmap          | Neighbourhood-level      | Exact heatmap              |
| Drone mission area      | Only if published        | Yes                        |
| Elevation bands         | No                       | Yes                        |
| Live responder location | No                       | Yes, authorised roles only |

The public app must never expose raw sensor data or exact reporter locations.

## Event uncertainty zone

AFKO must show an uncertainty oval or circle around every located event.

Do not show a single precise dot as if it were exact.

For an event located from three or more P-wave arrivals:

- Show the best-fit point.
- Draw an uncertainty oval covering grid points that fit almost as well.
- Label it “Preliminary location.”
- Show confidence as Low, Medium, or High.
- Show data age.

For fewer than three working stations:

- Use the weighted centre of the strongest seismoscope readings and reports.
- Draw a larger circle.
- Label it “Lower precision.”
- Do not send a public alert from reports alone.

## Offline map

The SRS requires an offline Fako map built from OpenStreetMap data and packed into one PMTiles file.

Use:

```text
/public/maps/fako.pmtiles
```

Create the offline map component:

```tsx
// src/components/map/AfkoOfflineMap.tsx

"use client";

import { MapContainer, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";

import {
  AFKO_MAP_CENTER,
  AFKO_MAP_ATTRIBUTION,
  AFKO_OFFLINE_MAP_URL,
} from "@/lib/map/map-config";

export function AfkoOfflineMap() {
  return (
    <MapContainer
      center={[AFKO_MAP_CENTER.latitude, AFKO_MAP_CENTER.longitude]}
      zoom={11}
      style={{ width: "100%", height: "100%" }}
    >
      <TileLayer
        url={AFKO_OFFLINE_MAP_URL}
        attribution={AFKO_MAP_ATTRIBUTION}
      />
    </MapContainer>
  );
}
```

The offline map must support:

- Viewing the last cached status.
- Viewing cached events.
- Viewing safety guidance.
- Viewing emergency contacts.
- Creating a new report while offline.
- Saving the report in the outbox.
- Syncing the report when internet returns.

The offline banner must say:

```text
Offline: showing information from [time]. New reports are saved and will send automatically.
```

## Map mode switching

Create a hook that detects connectivity and selects the correct map.

```ts
// src/hooks/useAfkoMapMode.ts

"use client";

import { useEffect, useState } from "react";

export type AfkoMapMode = "online" | "offline";

export function useAfkoMapMode(): AfkoMapMode {
  const [mode, setMode] = useState<AfkoMapMode>("online");

  useEffect(() => {
    const updateMode = () => {
      setMode(navigator.onLine ? "online" : "offline");
    };

    updateMode();

    window.addEventListener("online", updateMode);
    window.addEventListener("offline", updateMode);

    return () => {
      window.removeEventListener("online", updateMode);
      window.removeEventListener("offline", updateMode);
    };
  }, []);

  return mode;
}
```

Use it like this:

```tsx
"use client";

import { useAfkoMapMode } from "@/hooks/useAfkoMapMode";
import { AfkoOnlineMap } from "@/components/map/AfkoOnlineMap";
import { AfkoOfflineMap } from "@/components/map/AfkoOfflineMap";

export function AfkoMapContainer() {
  const mode = useAfkoMapMode();

  return mode === "online" ? (
    <AfkoOnlineMap styleName="public">
      {/* Public event layers */}
    </AfkoOnlineMap>
  ) : (
    <AfkoOfflineMap />
  );
}
```

## Attribution

Always display attribution visibly.

Use:

```text
© OpenStreetMap contributors
```

For OpenFreeMap, retain the required attribution. For offline PMTiles, retain OpenStreetMap attribution as well.

## Security and privacy rules

The map must follow AFKO security requirements.

- Enable Row Level Security on every table.
- Public endpoints may accept reports but must not expose raw data.
- Exact reporter locations are visible only to authorised organisations.
- The public sees neighbourhood totals, not individual pins.
- Phone numbers are stored only as salted hashes.
- Phone hashes older than 90 days are deleted; reports remain without them.
- Secret keys stay in environment variables.
- Rate-limit public report and SMS endpoints.
- Do not expose Supabase service-role keys to the browser.
- Protect analyst, responder, and admin routes with server-side role checks.
- Use signed URLs for private media.
- Do not expose internal database IDs unnecessarily.

## Demo map behaviour

For the hackathon demo, the map must show:

1. A simulated tremor near Mount Cameroon.
2. Four of five seismic stations detecting the P-wave.
3. One station shown as offline.
4. Seismoscope readings agreeing with the event.
5. About 50 reports from Buea and Mutengene.
6. An event uncertainty oval.
7. A report heatmap.
8. A confidence score.
9. A coverage-gap warning.
10. A proposed drone survey task card.

The judge must see that the event is located with an uncertainty oval and that confidence is High in the accuracy panel.

## Acceptance checklist

- [ ] OpenFreeMap Liberty loads on the public map.
- [ ] OpenFreeMap Positron loads on the analyst map.
- [ ] Map attribution is visible.
- [ ] Public map shows neighbourhood-level reports only.
- [ ] Analyst map shows stations, seismoscopes, offline sensors, and coverage gaps.
- [ ] Event uncertainty oval is visible.
- [ ] Confidence is visible as a number and a word.
- [ ] Offline PMTiles map loads without internet.
- [ ] Report form works offline.
- [ ] Report syncs once and does not duplicate.
- [ ] Live location requires explicit permission.
- [ ] Exact reporter location is not publicly visible.
- [ ] Supabase Realtime updates the map without refresh.
- [ ] Drone survey task appears only for a confirmed event or a seismoscope-supported unverified event.
- [ ] Public app works on a 360 px screen.
- [ ] Map and event information remain understandable within five seconds.
