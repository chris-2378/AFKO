import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { MeshNode } from "./route";

/** Devices with internet that upload for the mesh (they also keep relaying). */
const GATEWAYS = new Set(["BUE", "SC-UB", "LIM"]);

/** The mesh is built from the ground devices AFKO already has. Adds any that are missing. */
export async function ensureNodes(): Promise<void> {
  const db = supabaseAdmin();
  const [{ data: sensors }, { data: nodes }] = await Promise.all([
    db.from("sensors").select("id,code,name,kind,lat,lon"),
    db.from("mesh_nodes").select("code"),
  ]);
  const have = new Set((nodes ?? []).map((n) => n.code));
  const add = (sensors ?? [])
    .filter((s) => !have.has(s.code) && !/^TEST-/.test(s.code))
    .map((s) => ({
      code: s.code,
      name: s.name,
      role: GATEWAYS.has(s.code) ? "gateway" : "relay",
      lat: s.lat,
      lon: s.lon,
      range_km: s.kind === "station" ? 12 : 8, // station masts reach further
      sensor_id: s.id,
    }));
  if (add.length) await db.from("mesh_nodes").insert(add);
}

export async function loadNodes(): Promise<(MeshNode & { lastSeenAt: string | null })[]> {
  const { data } = await supabaseAdmin().from("mesh_nodes").select("code,name,role,lat,lon,range_km,last_seen_at").order("code");
  return (data ?? []).map((n) => ({ code: n.code, name: n.name, role: n.role, lat: n.lat, lon: n.lon, rangeKm: n.range_km, lastSeenAt: n.last_seen_at }));
}
