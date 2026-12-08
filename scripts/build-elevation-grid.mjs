#!/usr/bin/env node
/**
 * Builds the Fako elevation grid used by FR-FUS-07 (src/lib/map/elevation-grid.json).
 * Source: SRTM 90 m through the public OpenTopoData API (1 request/second,
 * 100 points per request). Run once; the result is committed, so the app never
 * calls the API at run time.
 *
 *   node scripts/build-elevation-grid.mjs
 */
import { writeFileSync } from "node:fs";

const AREA = { minLat: 3.9, maxLat: 4.4, minLon: 8.9, maxLon: 9.5 };
const STEP = 0.01; // degrees, about 1.1 km
const rows = Math.round((AREA.maxLat - AREA.minLat) / STEP) + 1;
const cols = Math.round((AREA.maxLon - AREA.minLon) / STEP) + 1;

const points = [];
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) points.push([+(AREA.minLat + r * STEP).toFixed(4), +(AREA.minLon + c * STEP).toFixed(4)]);

const values = new Array(points.length).fill(0);
for (let i = 0; i < points.length; i += 100) {
  const batch = points.slice(i, i + 100);
  const url = `https://api.opentopodata.org/v1/srtm90m?locations=${batch.map(([a, b]) => `${a},${b}`).join("|")}`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) {
      const body = await res.json();
      body.results.forEach((x, j) => (values[i + j] = x.elevation == null ? 0 : Math.max(0, Math.round(x.elevation))));
      break;
    }
    if (attempt >= 5) throw new Error(`OpenTopoData ${res.status} at batch ${i / 100}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
  process.stdout.write(`\r${Math.min(i + 100, points.length)}/${points.length}`);
  await new Promise((r) => setTimeout(r, 1100));
}

writeFileSync(
  new URL("../src/lib/map/elevation-grid.json", import.meta.url),
  JSON.stringify({ source: "SRTM 90 m via OpenTopoData", ...AREA, step: STEP, rows, cols, values }),
);
console.log(`\nSaved ${rows}×${cols} grid, max ${Math.max(...values)} m.`);
