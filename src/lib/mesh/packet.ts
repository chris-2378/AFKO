import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Drone packet format (version 1), the contract with the drone and ground-device firmware.
 *
 * The drone fills everything except `hops` and signs it: sig = HMAC-SHA256(key, canonical JSON
 * of the packet without `sig` and `hops`), hex. Each ground device that passes the packet on
 * appends { node, t, rssi } to `hops` and lowers `ttl` by one (dropping it at 0). A gateway
 * (a device with internet) POSTs batches to /api/mesh. The same packet may arrive over several
 * routes; the server keeps the first and counts the others.
 */
export type Hop = { node: string; t: string; rssi?: number };
export type Packet = {
  v: 1;
  id: string; // uuid, made by the drone
  drone: string;
  seq: number;
  t: string; // when the reading was taken (ISO)
  lat: number;
  lon: number;
  alt_m?: number;
  kind: "ground_motion" | "gas" | "thermal" | "observation" | "status";
  data: Record<string, unknown>;
  ttl: number;
  hops: Hop[];
  sig: string;
};

export const MAX_HOPS = 8;

/** Server key for drone signatures: MESH_KEY, or the ingestion key when MESH_KEY is not set. */
function key() {
  const k = process.env.MESH_KEY || process.env.INGEST_API_KEY;
  if (!k) throw new Error("MESH_KEY (or INGEST_API_KEY) is not set.");
  return k;
}

/** Stable JSON: keys sorted at every level, so drone and server sign the same bytes. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v);
}

const signed = (p: Omit<Packet, "sig" | "hops" | "ttl"> & Partial<Packet>) => {
  // ttl and hops change along the way, so they are not signed
  const { sig: _s, hops: _h, ttl: _t, ...rest } = p as Packet;
  void _s;
  void _h;
  void _t;
  return canonical(rest);
};

export function sign(p: Omit<Packet, "sig">): string {
  return createHmac("sha256", key()).update(signed(p)).digest("hex");
}

export function verify(p: Packet): boolean {
  if (typeof p.sig !== "string" || !/^[0-9a-f]{64}$/.test(p.sig)) return false;
  const want = Buffer.from(sign(p), "hex");
  const got = Buffer.from(p.sig, "hex");
  return want.length === got.length && timingSafeEqual(want, got);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ["ground_motion", "gas", "thermal", "observation", "status"];

/** Shape check before the signature check. Returns a reason when the packet is unusable. */
export function problem(p: unknown): string | null {
  const x = p as Packet;
  if (!x || typeof x !== "object") return "not an object";
  if (x.v !== 1) return "unknown version";
  if (!UUID.test(String(x.id))) return "bad id";
  if (typeof x.drone !== "string" || !x.drone || x.drone.length > 40) return "bad drone";
  if (!Number.isInteger(x.seq) || x.seq < 0) return "bad seq";
  if (!Number.isFinite(Date.parse(x.t))) return "bad time";
  if (Date.parse(x.t) > Date.now() + 5 * 60_000) return "time in the future";
  if (!Number.isFinite(x.lat) || !Number.isFinite(x.lon) || Math.abs(x.lat) > 90 || Math.abs(x.lon) > 180) return "bad position";
  if (!KINDS.includes(x.kind)) return "bad kind";
  if (!x.data || typeof x.data !== "object" || JSON.stringify(x.data).length > 4000) return "bad data";
  if (!Array.isArray(x.hops) || x.hops.length > MAX_HOPS) return "bad hops";
  return null;
}
