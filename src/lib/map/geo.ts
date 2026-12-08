/** Small geometry helpers (no extra library needed). */

const KM_PER_DEG_LAT = 110.574;
const kmPerDegLon = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180);

/**
 * An ellipse as a closed GeoJSON ring.
 * `bearingDeg` is the direction of the major axis, clockwise from north.
 */
export function ellipseRing(
  lon: number,
  lat: number,
  semiMajorKm: number,
  semiMinorKm: number,
  bearingDeg = 0,
  steps = 72,
): [number, number][] {
  const theta = (bearingDeg * Math.PI) / 180;
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const a = semiMajorKm * Math.cos(t);
    const b = semiMinorKm * Math.sin(t);
    // rotate: major axis along bearing (north = +y)
    const east = a * Math.sin(theta) + b * Math.cos(theta);
    const north = a * Math.cos(theta) - b * Math.sin(theta);
    ring.push([lon + east / kmPerDegLon(lat), lat + north / KM_PER_DEG_LAT]);
  }
  return ring;
}

export function ellipseFeature(
  lon: number,
  lat: number,
  semiMajorKm: number,
  semiMinorKm: number,
  bearingDeg = 0,
  properties: Record<string, unknown> = {},
): GeoJSON.Feature<GeoJSON.Polygon> {
  return {
    type: "Feature",
    properties,
    geometry: { type: "Polygon", coordinates: [ellipseRing(lon, lat, semiMajorKm, semiMinorKm, bearingDeg)] },
  };
}

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

/** Seeded random numbers so demo data is identical on server and browser. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
