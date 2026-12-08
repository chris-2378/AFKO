/**
 * FR-FUS-07: elevation of any point in the monitored area, from a pre-processed
 * SRTM grid of Fako (scripts/build-elevation-grid.mjs), and the bands used to
 * summarise felt intensity by height on the mountain.
 */
import grid from "./elevation-grid.json";

type Grid = { minLat: number; maxLat: number; minLon: number; maxLon: number; step: number; rows: number; cols: number; values: number[] };
const G = grid as Grid;

/** Metres above sea level (bilinear between grid points), or null outside the grid. */
export function elevationAt(lat: number, lon: number): number | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const y = (lat - G.minLat) / G.step;
  const x = (lon - G.minLon) / G.step;
  if (y < 0 || x < 0 || y > G.rows - 1 || x > G.cols - 1) return null;
  const r0 = Math.floor(y);
  const c0 = Math.floor(x);
  const r1 = Math.min(r0 + 1, G.rows - 1);
  const c1 = Math.min(c0 + 1, G.cols - 1);
  const v = (r: number, c: number) => G.values[r * G.cols + c];
  const fy = y - r0;
  const fx = x - c0;
  const top = v(r0, c0) * (1 - fx) + v(r0, c1) * fx;
  const bottom = v(r1, c0) * (1 - fx) + v(r1, c1) * fx;
  return Math.round(top * (1 - fy) + bottom * fy);
}

export const ELEVATION_BANDS = [
  { id: "coast", label: "Below 500 m", min: 0, max: 500, places: "Limbe, Tiko, Idenau" },
  { id: "low", label: "500–1,000 m", min: 500, max: 1000, places: "Mutengene, Muea, Mile 16, lower Buea" },
  { id: "mid", label: "1,000–2,000 m", min: 1000, max: 2000, places: "upper Buea, Bokwango, Bonakanda" },
  { id: "high", label: "Above 2,000 m", min: 2000, max: 99999, places: "upper slopes and summit" },
] as const;

export type ElevationBandId = (typeof ELEVATION_BANDS)[number]["id"];

export function bandOf(elevationM: number | null): ElevationBandId | null {
  if (elevationM == null) return null;
  return ELEVATION_BANDS.find((b) => elevationM >= b.min && elevationM < b.max)?.id ?? null;
}
