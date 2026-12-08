/**
 * Small, explainable seismology formulas used by the fusion engine.
 * All results are labelled "indicative" wherever they are shown.
 */
import { distanceKm } from "@/lib/map/geo";
import type { FusionConfig } from "./config";

export const hypoKm = (epiKm: number, depthKm: number) => Math.sqrt(epiKm * epiKm + depthKm * depthKm);

/**
 * Local magnitude from one station amplitude (Hutton & Boore 1987 form).
 * `amplitudeUm` is peak ground displacement in micrometres; ×2.08 converts to
 * Wood-Anderson millimetres (gain 2080).
 */
export function localMagnitude(amplitudeUm: number, hypDistKm: number) {
  return Math.log10(2.08 * amplitudeUm) + 1.11 * Math.log10(hypDistKm) + 0.00189 * hypDistKm - 2.09;
}

/** Inverse of localMagnitude, used by the simulator. */
export function amplitudeForMagnitude(ml: number, hypDistKm: number) {
  return 10 ** (ml - 1.11 * Math.log10(hypDistKm) - 0.00189 * hypDistKm + 2.09) / 2.08;
}

/**
 * Expected felt intensity (MMI) at a distance: a simple intensity–distance
 * relation tuned for shallow events. FR-FUS-06 compares each report with it.
 */
export function expectedMmi(magnitude: number, hypDistKm: number) {
  return Math.min(12, Math.max(1, 3.0 + 1.5 * magnitude - 3.0 * Math.log10(Math.max(1, hypDistKm))));
}

/** Magnitude that best explains a set of felt reports (used when no station located the event). */
export function magnitudeFromReports(reports: { mmi: number; hypKm: number }[]) {
  if (!reports.length) return null;
  const est = reports.map((r) => (r.mmi - 3.0 + 3.0 * Math.log10(Math.max(1, r.hypKm))) / 1.5);
  return est.reduce((a, b) => a + b, 0) / est.length;
}

export type Pick = { code: string; lat: number; lon: number; t: number /* ms UTC */ };

export type Location = {
  lat: number;
  lon: number;
  originMs: number;
  rmsS: number;
  semiMajorKm: number;
  semiMinorKm: number;
  bearingDeg: number;
  residuals: { code: string; residualS: number }[];
};

/**
 * FR-FUS-02 / FR-FUS-03: test grid points every `gridSpacingM` over the map
 * area; at each, the origin time is the mean of (arrival − travel time) and
 * the misfit is the RMS of what is left. The best point is the epicentre;
 * the grid points that fit almost as well define the uncertainty oval.
 */
export function gridLocate(picks: Pick[], cfg: FusionConfig): Location | null {
  if (picks.length < 3) return null;
  const { min_lat, max_lat, min_lon, max_lon } = cfg.mapArea;
  const lat0 = (min_lat + max_lat) / 2;
  const dLat = cfg.gridSpacingM / 110_574;
  const dLon = cfg.gridSpacingM / (111_320 * Math.cos((lat0 * Math.PI) / 180));
  const v = cfg.waveSpeedKmS;

  // With few stations a mirror solution far outside the network can fit as well as the
  // true one. A source that several stations felt lies near at least one of them, so
  // points far from every triggered station pay a penalty (in seconds per km).
  const NEAR_KM = 12;
  const PENALTY_S_PER_KM = 0.03;

  type P = { lat: number; lon: number; origin: number; rms: number; score: number };
  const pts: P[] = [];
  let best: P | null = null;
  for (let lat = min_lat; lat <= max_lat; lat += dLat) {
    for (let lon = min_lon; lon <= max_lon; lon += dLon) {
      const d = picks.map((p) => distanceKm(lat, lon, p.lat, p.lon));
      const o = picks.map((p, i) => p.t - (hypoKm(d[i], cfg.depthKm) / v) * 1000);
      const origin = o.reduce((a, b) => a + b, 0) / o.length;
      const rms = Math.sqrt(o.reduce((a, b) => a + (b - origin) ** 2, 0) / o.length) / 1000;
      const score = rms + PENALTY_S_PER_KM * Math.max(0, Math.min(...d) - NEAR_KM);
      const pt = { lat, lon, origin, rms, score };
      pts.push(pt);
      if (!best || score < best.score) best = pt;
    }
  }
  if (!best) return null;

  // "almost as well": within a margin above the best misfit
  const margin = Math.max(0.08, best.score * 0.6);
  const good = pts.filter((p) => p.score <= best.score + margin);
  const kx = 111.32 * Math.cos((best.lat * Math.PI) / 180);
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of good) {
    const x = (p.lon - best.lon) * kx;
    const y = (p.lat - best.lat) * 110.574;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
  }
  sxx /= good.length;
  syy /= good.length;
  sxy /= good.length;
  const tr = (sxx + syy) / 2;
  const det = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy ** 2);
  const l1 = tr + det;
  const l2 = Math.max(0, tr - det);
  const thetaEast = 0.5 * Math.atan2(2 * sxy, sxx - syy); // angle of major axis from east
  const minAxis = cfg.gridSpacingM / 1000;

  return {
    lat: best.lat,
    lon: best.lon,
    originMs: best.origin,
    rmsS: best.rms,
    semiMajorKm: Math.max(minAxis, 2 * Math.sqrt(l1)),
    semiMinorKm: Math.max(minAxis, 2 * Math.sqrt(l2)),
    bearingDeg: (90 - (thetaEast * 180) / Math.PI + 360) % 180,
    residuals: picks.map((p) => ({
      code: p.code,
      residualS: (p.t - best.origin - (hypoKm(distanceKm(best.lat, best.lon, p.lat, p.lon), cfg.depthKm) / v) * 1000) / 1000,
    })),
  };
}

/** Compass bearing from point A to point B, degrees from north. */
export function azimuth(lat1: number, lon1: number, lat2: number, lon2: number) {
  const y = (lon2 - lon1) * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  const x = lat2 - lat1;
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function compass(deg: number) {
  return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(deg / 45) % 8];
}
