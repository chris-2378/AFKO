import "server-only";
import { randomUUID } from "node:crypto";
import { distanceKm } from "@/lib/map/geo";
import { SUMMIT } from "@/lib/sim/places";
import { ingestPackets } from "./ingest";
import { loadNodes } from "./nodes";
import { sign, type Packet } from "./packet";
import { routeFrom, type MeshNode } from "./route";

export type FlightPoint = { lat: number; lon: number; route: string[] | null; stored: boolean };
export type Flight = {
  drone: string;
  points: FlightPoint[];
  sent: number;
  delivered: number;
  storedAndForwarded: number;
  duplicatesDropped: number;
  rejected: number;
  avgHops: number;
};

/**
 * Simulated drone flight over the upper slopes, where ground devices are far apart.
 * At each point the drone takes readings and sends a signed packet into the mesh. Out of
 * radio reach it keeps packets and sends them when back in reach (store and forward).
 * Some packets also reach a second gateway by another route, to show duplicates being
 * dropped. Packets are marked simulated: they never become evidence.
 */
export async function simulateFlight(): Promise<Flight> {
  const nodes = await loadNodes();
  const drone = "AFKO-D1";
  // from Buea up towards the summit, across the western slopes, and back down to Limbe
  const legs: [number, number][] = [
    [4.155, 9.235],
    [4.185, 9.205],
    [SUMMIT.lat - 0.01, SUMMIT.lon + 0.01],
    [4.17, 9.1],
    [4.11, 9.08],
    [4.06, 9.15],
    [4.035, 9.2],
  ];
  const pts: [number, number][] = [];
  for (let i = 0; i < legs.length - 1; i++)
    for (let k = 0; k < 3; k++) pts.push([legs[i][0] + ((legs[i + 1][0] - legs[i][0]) * k) / 3, legs[i][1] + ((legs[i + 1][1] - legs[i][1]) * k) / 3]);
  pts.push(legs[legs.length - 1]);

  const t0 = Date.now() - pts.length * 60_000;
  const byGateway = new Map<string, Packet[]>();
  const waiting: Omit<Packet, "sig" | "hops" | "ttl">[] = [];
  const points: FlightPoint[] = [];
  let hopsTotal = 0;
  let routed = 0;
  let stored = 0;
  const deliver = (p: Omit<Packet, "sig" | "hops" | "ttl">, route: MeshNode[], at: number) => {
    const hops = route.map((n, i) => ({ node: n.code, t: new Date(at + (i + 1) * 400).toISOString(), rssi: -70 - Math.round(Math.random() * 40) }));
    const full: Packet = { ...p, ttl: 8 - hops.length, hops, sig: sign({ ...p, ttl: 8, hops: [] }) };
    const gw = route[route.length - 1].code;
    byGateway.set(gw, [...(byGateway.get(gw) ?? []), full]);
    hopsTotal += hops.length;
    routed++;
  };

  pts.forEach(([lat, lon], i) => {
    const at = t0 + i * 60_000;
    const nearSummit = distanceKm(lat, lon, SUMMIT.lat, SUMMIT.lon);
    const p: Omit<Packet, "sig" | "hops" | "ttl"> = {
      v: 1,
      id: randomUUID(),
      drone,
      seq: i,
      t: new Date(at).toISOString(),
      lat: Math.round(lat * 1e5) / 1e5,
      lon: Math.round(lon * 1e5) / 1e5,
      alt_m: Math.round(1200 + Math.max(0, 3000 - nearSummit * 300)),
      kind: i % 3 === 0 ? "ground_motion" : i % 3 === 1 ? "gas" : "thermal",
      data:
        i % 3 === 0
          ? { mmi: Math.round((1 + Math.random() * 1.5) * 10) / 10, peak_ms2: Math.round(Math.random() * 0.05 * 1000) / 1000 }
          : i % 3 === 1
            ? { so2_ppm: Math.round((nearSummit < 3 ? 2 + Math.random() * 4 : Math.random() * 0.4) * 100) / 100, h2s_ppm: Math.round(Math.random() * 0.2 * 100) / 100 }
            : { ground_temp_c: Math.round((nearSummit < 3 ? 35 + Math.random() * 25 : 18 + Math.random() * 6) * 10) / 10 },
    };
    const route = routeFrom(lat, lon, nodes, 5);
    if (!route) {
      waiting.push(p);
      stored++;
      points.push({ lat, lon, route: null, stored: true });
      return;
    }
    // back in reach: first send what was kept on board, then this reading
    for (const w of waiting.splice(0)) deliver(w, route, at);
    deliver(p, route, at);
    // sometimes a second gateway hears it too, over another route
    const other = nodes.filter((n) => n.role === "gateway" && n.code !== route[route.length - 1].code).find((g) => distanceKm(lat, lon, g.lat, g.lon) <= 9);
    if (other) {
      const hops = [{ node: other.code, t: new Date(at + 500).toISOString(), rssi: -112 }];
      byGateway.set(other.code, [...(byGateway.get(other.code) ?? []), { ...p, ttl: 7, hops, sig: sign({ ...p, ttl: 8, hops: [] }) }]);
    }
    points.push({ lat, lon, route: route.map((n) => n.code), stored: false });
  });

  let delivered = 0;
  let duplicates = 0;
  let rejected = 0;
  let sent = 0;
  for (const [gw, list] of byGateway) {
    sent += list.length;
    const r = await ingestPackets(list, gw, { simulated: true });
    delivered += r.accepted;
    duplicates += r.duplicates;
    rejected += r.rejected.length;
  }
  return { drone, points, sent, delivered, storedAndForwarded: stored - waiting.length, duplicatesDropped: duplicates, rejected, avgHops: routed ? Math.round((hopsTotal / routed) * 10) / 10 : 0 };
}
