import "server-only";
import { distanceKm } from "@/lib/map/geo";
import { elevationAt } from "@/lib/map/elevation";
import { nearestQuarter } from "@/lib/map/quarters";
import { supabaseAdmin } from "@/lib/supabase/server";
import { problem, verify, type Packet } from "./packet";

export type MeshResult = { accepted: number; duplicates: number; rejected: { id: string | null; reason: string }[]; evidence: number; window: { fromMs: number; toMs: number } | null };

/**
 * Stores packets that arrived through the mesh. Unsigned or changed packets are refused.
 * A packet already received over another route only raises its route count.
 * Ground-motion readings from real (not simulated) flights become evidence for the engine.
 */
export async function ingestPackets(packets: unknown[], gateway: string, opts: { simulated?: boolean } = {}): Promise<MeshResult> {
  const db = supabaseAdmin();
  const out: MeshResult = { accepted: 0, duplicates: 0, rejected: [], evidence: 0, window: null };
  const seenNodes = new Set<string>([gateway]);
  for (const raw of packets.slice(0, 500)) {
    const why = problem(raw);
    const p = raw as Packet;
    if (why) {
      out.rejected.push({ id: typeof p?.id === "string" ? p.id : null, reason: why });
      continue;
    }
    if (!verify(p)) {
      out.rejected.push({ id: p.id, reason: "bad signature: not from a known drone, or changed on the way" });
      continue;
    }
    for (const h of p.hops) if (typeof h?.node === "string") seenNodes.add(h.node.slice(0, 40));

    const { data: existing } = await db.from("mesh_packets").select("id,routes_seen").eq("id", p.id).maybeSingle();
    if (existing) {
      await db.from("mesh_packets").update({ routes_seen: existing.routes_seen + 1 }).eq("id", p.id);
      out.duplicates++;
      continue;
    }
    const row = {
      id: p.id,
      drone: p.drone,
      seq: p.seq,
      kind: p.kind,
      observed_at: new Date(p.t).toISOString(),
      lat: p.lat,
      lon: p.lon,
      alt_m: typeof p.alt_m === "number" ? p.alt_m : null,
      data: p.data,
      hops: p.hops.map((h) => ({ node: String(h.node).slice(0, 40), t: String(h.t).slice(0, 40), rssi: typeof h.rssi === "number" ? h.rssi : null })),
      gateway,
      simulated: !!opts.simulated,
      evidence_id: null as string | null,
    };
    // a ground-motion reading is felt shaking measured where no ground device is: it counts like a trusted report
    const mmi = Number(p.data.mmi);
    if (!opts.simulated && p.kind === "ground_motion" && Number.isFinite(mmi) && mmi >= 1 && mmi <= 12) {
      const t = Date.parse(p.t);
      const q = nearestQuarter(p.lat, p.lon);
      const { error } = await db.from("evidence").insert({
        id: p.id,
        source: "report",
        source_ref: `drone:${p.drone}:${p.seq}`,
        lat: p.lat,
        lon: p.lon,
        location_uncertainty_m: 30,
        elevation_m: elevationAt(p.lat, p.lon),
        quarter_id: distanceKm(p.lat, p.lon, q.lat, q.lon) < 3 ? q.id : null,
        t_earliest: new Date(t - 30_000).toISOString(),
        t_latest: new Date(t + 30_000).toISOString(),
        clock_source: "gps",
        intensity_mmi: Math.round(mmi * 10) / 10,
        measurement: { type: "shaking", channel: "drone", drone: p.drone, hops: p.hops.length, peak_ms2: p.data.peak_ms2 ?? null },
        trust: 1.5,
        quality: "ok",
        reporter_hash: `drone:${p.drone}`,
        channel: "api",
      });
      if (!error) {
        row.evidence_id = p.id;
        out.evidence++;
        out.window = { fromMs: Math.min(out.window?.fromMs ?? t, t), toMs: Math.max(out.window?.toMs ?? t, t) };
      }
    }
    const { error } = await db.from("mesh_packets").insert(row);
    if (error) out.rejected.push({ id: p.id, reason: "could not save" });
    else out.accepted++;
  }
  if (seenNodes.size) await db.from("mesh_nodes").update({ last_seen_at: new Date().toISOString() }).in("code", [...seenNodes]);
  return out;
}
