/**
 * One adapter per source (FR-ING-12). Each turns its input into the common
 * evidence record (SRS 5.1) or returns an error message for that item.
 */
import { createHash } from "node:crypto";
import { QUARTER_BY_ID } from "@/lib/map/quarters";

export type SensorRef = { id: string; code: string; kind: "station" | "seismoscope"; lat: number; lon: number; elevation_m: number | null };
export type EvidenceInsert = Record<string, unknown> & { id: string; t_earliest: string; t_latest: string };
type Result = { ok: true; row: EvidenceInsert; sensorCode?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AREA = { min_lat: 3.9, max_lat: 4.4, min_lon: 8.9, max_lon: 9.5 };
const iso = (ms: number) => new Date(ms).toISOString();
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const time = (v: unknown) => (typeof v === "string" || typeof v === "number" ? Date.parse(String(v)) : NaN);
const inArea = (lat: number, lon: number) => lat >= AREA.min_lat && lat <= AREA.max_lat && lon >= AREA.min_lon && lon <= AREA.max_lon;
const notFuture = (ms: number) => ms <= Date.now() + 2 * 60_000;
/** Simulator items carry a marker so `npm run sim -- reset` removes only them. */
const sim = (item: Record<string, unknown>) => (item.simulated === true ? { simulated: true } : {});

/** FR-ING-01/02: station picks. */
export function stationPick(item: Record<string, unknown>, sensors: Map<string, SensorRef>): Result {
  if (typeof item.id !== "string" || !UUID.test(item.id)) return { ok: false, error: "id must be a UUID" };
  const s = sensors.get(String(item.station ?? ""));
  if (!s || s.kind !== "station") return { ok: false, error: `unknown station ${String(item.station)}` };
  const phase = item.phase === "S" ? "S" : item.phase === "P" || item.phase == null ? "P" : null;
  if (!phase) return { ok: false, error: "phase must be P or S" };
  const t = time(item.time);
  if (!Number.isFinite(t) || !notFuture(t)) return { ok: false, error: "time must be a UTC time, not in the future" };
  if (item.amplitude_um != null && !(isNum(item.amplitude_um) && item.amplitude_um > 0)) return { ok: false, error: "amplitude_um must be positive" };
  return {
    ok: true,
    sensorCode: s.code,
    row: {
      id: item.id,
      source: "station",
      source_ref: s.code,
      sensor_id: s.id,
      lat: s.lat,
      lon: s.lon,
      location_uncertainty_m: 10,
      elevation_m: s.elevation_m,
      t_earliest: iso(t - 50),
      t_latest: iso(t + 50),
      clock_source: "gps",
      measurement: { phase, amplitude_um: item.amplitude_um ?? null, frequency_hz: item.frequency_hz ?? null, ...sim(item) },
      channel: item.channel === "simulator" ? "simulator" : "api",
    },
  };
}

/** FR-ING-04/05/06: seismoscope readings (portal, CSV or digital gateway). */
export function seismoscopeReading(item: Record<string, unknown>, sensors: Map<string, SensorRef>): Result {
  if (typeof item.id !== "string" || !UUID.test(item.id)) return { ok: false, error: "id must be a UUID" };
  const s = sensors.get(String(item.instrument ?? ""));
  if (!s || s.kind !== "seismoscope") return { ok: false, error: `unknown instrument ${String(item.instrument)}` };
  const read = time(item.read_at);
  const prev = time(item.previous_read_at);
  if (!Number.isFinite(read) || !notFuture(read)) return { ok: false, error: "read_at must be a time, not in the future" };
  if (!Number.isFinite(prev) || prev >= read) return { ok: false, error: "previous_read_at must be before read_at" };
  if (item.peak_mm == null || String(item.peak_mm).trim() === "") return { ok: false, error: "peak_mm is required" };
  const peak = Number(item.peak_mm);
  if (!Number.isFinite(peak) || peak < 0 || peak > 500) return { ok: false, error: "peak_mm must be 0–500" };
  const dirRaw = item.direction_deg == null ? "" : String(item.direction_deg).trim();
  const dir = dirRaw ? Number(dirRaw) : null;
  if (dir != null && !(Number.isFinite(dir) && dir >= 0 && dir < 360)) return { ok: false, error: "direction_deg must be 0–359" };
  const gateway = item.battery != null || item.data_quality != null;
  const clock = item.clock_source === "gps" || item.clock_source === "network" ? item.clock_source : "manual";
  return {
    ok: true,
    sensorCode: s.code,
    row: {
      id: item.id,
      source: "seismoscope",
      source_ref: s.code,
      sensor_id: s.id,
      lat: s.lat,
      lon: s.lon,
      location_uncertainty_m: 10,
      elevation_m: s.elevation_m,
      // a manual seismoscope only says "it moved between these two readings"
      t_earliest: iso(prev),
      t_latest: iso(read),
      clock_source: clock,
      measurement: {
        peak_mm: peak,
        direction_deg: dir,
        ...(gateway ? { battery: item.battery ?? null, data_quality: item.data_quality ?? null } : {}),
        photo_url: typeof item.photo_url === "string" ? item.photo_url : null,
        ...sim(item),
      },
      channel: item.channel === "portal" ? "portal" : item.channel === "simulator" ? "simulator" : "api",
    },
  };
}

/** FR-ING-08/11: trusted batches of reports (SMS gateway, relay box files, simulator). */
export function reportItem(item: Record<string, unknown>, hash: (v: string) => string): Result {
  if (typeof item.id !== "string" || !UUID.test(item.id)) return { ok: false, error: "id must be a UUID" };
  const t = time(item.time);
  if (!Number.isFinite(t) || !notFuture(t)) return { ok: false, error: "time must be a time, not in the future" };
  const mmi = item.mmi == null ? null : Number(item.mmi);
  if (mmi != null && !(mmi >= 1 && mmi <= 12)) return { ok: false, error: "mmi must be 1–12" };
  const q = item.quarter_id ? QUARTER_BY_ID[String(item.quarter_id)] : null;
  if (item.quarter_id && !q) return { ok: false, error: "unknown quarter_id" };
  let lat = isNum(item.lat) ? item.lat : null;
  let lon = isNum(item.lon) ? item.lon : null;
  if (lat != null && lon != null && !inArea(lat, lon)) return { ok: false, error: "location outside the monitored area" };
  let unc: number | null = isNum(item.accuracy_m) ? item.accuracy_m : lat != null ? 100 : null;
  if (lat == null && q) {
    lat = q.lat;
    lon = q.lon;
    unc = q.radiusM;
  }
  const channel = ["sms", "ussd", "relay", "simulator", "web"].includes(String(item.channel)) ? String(item.channel) : "api";
  const reporter = typeof item.reporter === "string" && item.reporter ? hash(item.reporter) : null;
  return {
    ok: true,
    row: {
      id: item.id,
      source: "report",
      source_ref: item.id,
      lat,
      lon,
      location_uncertainty_m: unc,
      quarter_id: q?.id ?? null,
      t_earliest: iso(t - 10 * 60_000),
      t_latest: iso(t + 5 * 60_000),
      clock_source: channel === "sms" || channel === "ussd" ? "network" : "device",
      intensity_mmi: mmi,
      measurement: { type: typeof item.type === "string" ? item.type : "shaking", note: typeof item.note === "string" ? item.note.slice(0, 500) : "", ...sim(item) },
      reporter_hash: reporter,
      channel,
    },
  };
}

/** FR-ING-13: satellite fire alerts (NASA FIRMS style) — working stub. */
export function fireAlert(item: Record<string, unknown>): Result {
  if (typeof item.id !== "string" || !UUID.test(item.id)) return { ok: false, error: "id must be a UUID" };
  const lat = Number(item.latitude);
  const lon = Number(item.longitude);
  if (!inArea(lat, lon)) return { ok: false, error: "location outside the monitored area" };
  const t = time(item.acq_time);
  if (!Number.isFinite(t)) return { ok: false, error: "acq_time must be a time" };
  return {
    ok: true,
    row: {
      id: item.id,
      source: "fire",
      source_ref: String(item.satellite ?? "FIRMS"),
      lat,
      lon,
      location_uncertainty_m: 375, // VIIRS pixel
      t_earliest: iso(t - 5 * 60_000),
      t_latest: iso(t + 5 * 60_000),
      clock_source: "network",
      measurement: { frp_mw: item.frp ?? null, confidence: item.confidence ?? null },
      channel: "api",
    },
  };
}

/** FR-ING-05: CSV with a header row (instrument,read_at,previous_read_at,peak_mm,direction_deg[,id]). */
export function parseCsv(text: string): Record<string, unknown>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const head = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = line.split(",").map((c) => c.trim());
    const o: Record<string, unknown> = Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""]));
    // same instrument + same reading time → same id, so a re-uploaded file adds nothing twice
    if (!o.id) {
      const h = createHash("sha1").update(`seismoscope|${o.instrument}|${o.read_at}`).digest("hex");
      o.id = `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    }
    return o;
  });
}
