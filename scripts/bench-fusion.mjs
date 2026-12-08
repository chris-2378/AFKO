#!/usr/bin/env node
/**
 * NFR-PER-03 check: fuses 1,000 synthetic evidence records (one strong event, background
 * reports, a prank burst, noise) with the real engine and prints the time.
 *   node scripts/bench-fusion.mjs [count]
 */
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";
const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } });
const { fuse } = await jiti.import("../src/lib/fusion/engine.ts");
const { DEFAULT_CONFIG } = await jiti.import("../src/lib/fusion/config.ts");

const N = Number(process.argv[2] ?? 1000);
const t0 = Date.parse("2026-12-01T10:00:00Z");
const sensors = [
  ["BUE", 4.163, 9.226], ["EKN", 4.222, 9.318], ["LIM", 4.03, 9.205], ["BKG", 4.07, 9.06], ["IDN", 4.232, 9.01],
].map(([code, lat, lon], i) => ({ id: `s${i}`, kind: "station", code, name: code, lat, lon, status: "online", lastDataAt: t0 }));
const ev = [];
let k = 0;
const base = (o) => ({ id: `e${k++}`, sensorId: null, sourceRef: null, lat: null, lon: null, uncertaintyM: 500, elevationM: 500, quarterId: null, intensityMmi: null, measurement: {}, trust: 1, quality: "ok", reporterHash: null, eventId: null, receivedAt: t0 + 60_000, ...o });
for (const [i, s] of sensors.slice(0, 4).entries()) ev.push(base({ source: "station", sensorId: s.id, tEarliest: t0 + 2000 + i * 700, tLatest: t0 + 2000 + i * 700, measurement: { phase: "P", amplitude_um: 40 } }));
const Q = [["buea-town", 4.1633, 9.2384], ["molyko", 4.1591, 9.2805], ["mutengene", 4.0901, 9.317], ["limbe-down-beach", 4.0, 9.2114]];
while (ev.length < N) {
  const [q, lat, lon] = Q[ev.length % Q.length];
  const t = t0 + (Math.random() < 0.7 ? Math.random() * 8 : Math.random() * 600) * 60_000;
  ev.push(base({ source: "report", lat: lat + (Math.random() - 0.5) * 0.01, lon: lon + (Math.random() - 0.5) * 0.01, quarterId: q, intensityMmi: 3 + Math.random() * 2, tEarliest: t - 600_000, tLatest: t + 300_000, reporterHash: `r${ev.length}` }));
}
for (let run = 0; run < 3; run++) {
  const a = performance.now();
  const out = fuse(ev, sensors, DEFAULT_CONFIG);
  console.log(`${ev.length} records → ${out.length} events in ${(performance.now() - a).toFixed(0)} ms`);
}
