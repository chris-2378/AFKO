/**
 * One place for every map setting (NFR-SCA-02). Components never hold map URLs.
 * Online basemaps: OpenFreeMap. Offline basemap: one PMTiles file of Fako.
 */

export const AFKO_MAP_CENTER = {
  latitude: 4.152,
  longitude: 9.242,
  zoom: 10.5,
} as const;

/** Mount Cameroon, Buea, Limbe, Tiko and Mutengene. */
export const AFKO_MAP_BOUNDS = {
  minLatitude: 3.9,
  maxLatitude: 4.4,
  minLongitude: 8.9,
  maxLongitude: 9.5,
} as const;

/** [west, south, east, north] with a little room to pan past the edges. */
export const AFKO_MAX_BOUNDS: [number, number, number, number] = [
  AFKO_MAP_BOUNDS.minLongitude - 0.15,
  AFKO_MAP_BOUNDS.minLatitude - 0.12,
  AFKO_MAP_BOUNDS.maxLongitude + 0.15,
  AFKO_MAP_BOUNDS.maxLatitude + 0.12,
];

/**
 * OpenFreeMap style URLs.
 * Liberty is the public default, Positron the analyst default.
 * Note: "fiord-3d" returns 404 on OpenFreeMap (checked Dec 2026); "fiord" is the live style.
 */
export const AFKO_ONLINE_MAP_STYLES = {
  public: "https://tiles.openfreemap.org/styles/liberty",
  operations: "https://tiles.openfreemap.org/styles/positron",
  bright: "https://tiles.openfreemap.org/styles/bright",
  dark: "https://tiles.openfreemap.org/styles/dark",
  terrain: "https://tiles.openfreemap.org/styles/fiord",
} as const;

export type AfkoOnlineMapStyleName = keyof typeof AFKO_ONLINE_MAP_STYLES;

/** Optional views a public user can switch to (Liberty stays the default). */
export const PUBLIC_STYLE_OPTIONS: { name: AfkoOnlineMapStyleName; label: string }[] = [
  { name: "public", label: "Standard" },
  { name: "bright", label: "High contrast" },
  { name: "dark", label: "Night" },
  { name: "terrain", label: "Fiord" },
];

/** The offline Fako map: build it with `npm run map:offline` (see scripts/build-fako-map.mjs). */
export const AFKO_OFFLINE_MAP_URL = "/maps/fako.pmtiles";
export const AFKO_OFFLINE_CACHE = "afko-offline-map-v1";

export const AFKO_MAP_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';
