/**
 * Quarters (neighbourhoods) used for grouping reports and for the
 * "choose my quarter" option. Centre points come from OpenStreetMap
 * (Nominatim, Dec 2026); the team should confirm the list (SRS 2.6). `radiusM` becomes the
 * report's location_uncertainty_m when a quarter is chosen.
 */
export type Quarter = {
  id: string;
  name: string;
  town: string;
  lat: number;
  lon: number;
  radiusM: number;
};

export const QUARTERS: Quarter[] = [
  { id: "buea-town", name: "Buea Town", town: "Buea", lat: 4.1633, lon: 9.2384, radiusM: 800 },
  { id: "great-soppo", name: "Great Soppo", town: "Buea", lat: 4.1535, lon: 9.2563, radiusM: 700 },
  { id: "bokwango", name: "Bokwango", town: "Buea", lat: 4.1343, lon: 9.2212, radiusM: 800 },
  { id: "bonduma", name: "Bonduma", town: "Buea", lat: 4.1631, lon: 9.266, radiusM: 600 },
  { id: "molyko", name: "Molyko", town: "Buea", lat: 4.1591, lon: 9.2805, radiusM: 800 },
  { id: "mile-16", name: "Bolifamba (Mile 16)", town: "Buea", lat: 4.148, lon: 9.3025, radiusM: 800 },
  { id: "muea", name: "Muea", town: "Buea", lat: 4.1704, lon: 9.3071, radiusM: 900 },
  { id: "mutengene", name: "Mutengene", town: "Tiko", lat: 4.0901, lon: 9.317, radiusM: 1200 },
  { id: "tiko", name: "Tiko", town: "Tiko", lat: 4.0756, lon: 9.365, radiusM: 1500 },
  { id: "ekona", name: "Ekona", town: "Muyuka", lat: 4.2306, lon: 9.3309, radiusM: 1200 },
  { id: "limbe-down-beach", name: "Down Beach", town: "Limbe", lat: 4.0, lon: 9.2114, radiusM: 900 },
  { id: "bota", name: "Bota", town: "Limbe", lat: 4.0124, lon: 9.1879, radiusM: 900 },
  { id: "idenau", name: "Idenau", town: "Idenau", lat: 4.2086, lon: 8.9888, radiusM: 1500 },
];

export const QUARTER_BY_ID = Object.fromEntries(QUARTERS.map((q) => [q.id, q])) as Record<string, Quarter>;

/** Nearest quarter to a point: used to group a GPS or map-pin report for the public map. */
export function nearestQuarter(lat: number, lon: number): Quarter {
  let best = QUARTERS[0];
  let bestD = Infinity;
  for (const q of QUARTERS) {
    const d = (q.lat - lat) ** 2 + ((q.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}
