/**
 * One adapter per source (FR-ING-12). Each turns its input into the common
 * evidence record (SRS 5.1) or returns an error message for that item.
 */
import { createHash } from "node:crypto";
import { elevationAt } from "@/lib/map/elevation";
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
  // FR-ING-01: station ID, phase, UTC arrival time, amplitude and frequency are all required
  const phase = item.phase === "S" ? "S" : item.phase === "P" ? "P" : null;
  if (!phase) return { ok: false, error: "phase is required and must be P or S" };
  const t = time(item.time);
  if (!Number.isFinite(t) || !notFuture(t)) return { ok: false, error: "time must be a UTC time, not in the future" };
  if (!(isNum(item.amplitude_um) && item.amplitude_um > 0)) return { ok: false, error: "amplitude_um is required and must be positive (micrometres)" };
  if (!(isNum(item.frequency_hz) && item.frequency_hz > 0 && item.frequency_hz <= 100)) return { ok: false, error: "frequency_hz is required and must be between 0 and 100" };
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
      measurement: { phase, amplitude_um: item.amplitude_um, frequency_hz: item.frequency_hz, ...sim(item) },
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
      elevation_m: lat != null && lon != null ? elevationAt(lat, lon) : null,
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

/**
 * FR-ING-09: a shaking summary from a phone's motion sensor (peak acceleration,
 * duration, confidence). Intensity from peak ground acceleration with Wald et al. (1999);
 * trust is lower than a person's answer, because a phone can be knocked.
 */
export function phoneShake(item: Record<string, unknown>, hash: (v: string) => string): Result {
  if (typeof item.id !== "string" || !UUID.test(item.id)) return { ok: false, error: "id must be a UUID" };
  const t = time(item.at);
  if (!Number.isFinite(t) || !notFuture(t)) return { ok: false, error: "at must be a time, not in the future" };
  const peak = Number(item.peak_ms2);
  const duration = Number(item.duration_s);
  const confidence = Number(item.confidence);
  if (!(peak > 0 && peak <= 20)) return { ok: false, error: "peak_ms2 must be 0–20" };
  if (!(duration >= 0.5 && duration <= 120)) return { ok: false, error: "duration_s must be 0.5–120" };
  if (!(confidence >= 0 && confidence <= 1)) return { ok: false, error: "confidence must be 0–1" };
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
  if (lat == null || lon == null) return { ok: false, error: "an approximate location (quarter or GPS) is required" };
  const pgaCm = peak * 100;
  const wald = pgaCm < 59 ? 2.2 * Math.log10(pgaCm) + 1 : 3.66 * Math.log10(pgaCm) - 1.66;
  const mmi = Math.round(Math.min(10, Math.max(1, wald)) * 10) / 10;
  const reporter = typeof item.device === "string" && item.device ? hash(item.device) : null;
  return {
    ok: true,
    row: {
      id: item.id,
      source: "phone_shake",
      source_ref: item.id,
      lat,
      lon,
      location_uncertainty_m: unc,
      elevation_m: elevationAt(lat, lon),
      quarter_id: q?.id ?? null,
      t_earliest: iso(t - 30_000),
      t_latest: iso(t + duration * 1000 + 30_000),
      clock_source: "device",
      intensity_mmi: mmi,
      measurement: { peak_ms2: Math.round(peak * 1000) / 1000, duration_s: Math.round(duration * 10) / 10, confidence: Math.round(confidence * 100) / 100, mmi_method: "Wald et al. 1999 (PGA)", ...sim(item) },
      trust: Math.round((0.4 + 0.5 * confidence) * 100) / 100,
      reporter_hash: reporter,
      channel: item.channel === "simulator" ? "simulator" : "web",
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
