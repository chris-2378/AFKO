/**
 * Ingestion API (FR-ING-01/02/04/05/06/08/11/13). Partners, gateways and the
 * scenario simulator send data here with the ingest key:
 *
 *   POST /api/ingest   Authorization: Bearer <INGEST_API_KEY>
 *   { "source": "sensors" | "station" | "seismoscope" | "report" | "phone_shake" | "fire" | "truth", "items": [...] }
 *   or Content-Type: text/csv with ?source=seismoscope
 *
 * Every item becomes one evidence record; repeats of an id are ignored
 * (NFR-RES-02). Fusion then re-scores the affected time window.
 */
import { timingSafeEqual } from "node:crypto";
import { fireAlert, parseCsv, phoneShake, reportItem, seismoscopeReading, stationPick, type EvidenceInsert, type SensorRef } from "@/lib/ingest/adapters";
import { runFusion } from "@/lib/fusion/run";
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 60;
const MAX_ITEMS = 2000;

function authorised(request: Request) {
  const key = process.env.INGEST_API_KEY;
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!key || given.length !== key.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(key));
}

export async function POST(request: Request) {
  if (!authorised(request)) return Response.json({ error: "Missing or wrong ingest key." }, { status: 401 });

  const url = new URL(request.url);
  let source = url.searchParams.get("source") ?? "";
  let items: Record<string, unknown>[];
  try {
    if ((request.headers.get("content-type") ?? "").includes("text/csv")) {
      items = parseCsv(await request.text());
    } else {
      const body = (await request.json()) as { source?: string; items?: unknown };
      source = body.source ?? source;
      if (!Array.isArray(body.items)) throw new Error();
      items = body.items as Record<string, unknown>[];
    }
  } catch {
    return Response.json({ error: "Body must be JSON {source, items: [...]} or CSV." }, { status: 400 });
  }
  if (!items.length) return Response.json({ error: "No items." }, { status: 400 });
  if (items.length > MAX_ITEMS) return Response.json({ error: `At most ${MAX_ITEMS} items per request.` }, { status: 413 });

  const db = supabaseAdmin();

  if (source === "sensors") return upsertSensors(items);
  if (source === "truth") return saveTruth(items);

  const sensorRows = await db.from("sensors").select("id,code,kind,lat,lon,elevation_m");
  if (sensorRows.error) return Response.json({ error: sensorRows.error.message }, { status: 500 });
  const sensors = new Map((sensorRows.data as SensorRef[]).map((s) => [s.code, s]));

  const rows: EvidenceInsert[] = [];
  const rejected: { index: number; error: string }[] = [];
  const touched = new Map<string, number>(); // sensor code → latest data time
  items.forEach((item, index) => {
    const r =
      source === "station"
        ? stationPick(item, sensors)
        : source === "seismoscope"
          ? seismoscopeReading(item, sensors)
          : source === "report"
            ? reportItem(item, reporterHash)
            : source === "phone_shake"
              ? phoneShake(item, reporterHash)
              : source === "fire"
              ? fireAlert(item)
              : ({ ok: false, error: `unknown source "${source}"` } as const);
    if (!r.ok) return rejected.push({ index, error: r.error });
    // simulator history only: when the evidence "arrived", so a backfilled week replays
    // like a real one (late-evidence windows, FR-FUS-10). Real feeds always get the server time.
    if (item.simulated === true && typeof item.received_at === "string") {
      const at = Date.parse(item.received_at);
      if (Number.isFinite(at) && at <= Date.now() && at >= Date.parse(r.row.t_earliest)) r.row.received_at = new Date(at).toISOString();
    }
    rows.push(r.row);
    if (r.sensorCode) touched.set(r.sensorCode, Math.max(touched.get(r.sensorCode) ?? 0, Date.parse(r.row.t_latest)));
  });

  let accepted = 0;
  if (rows.length) {
    const { data, error } = await db.from("evidence").upsert(rows, { onConflict: "id", ignoreDuplicates: true }).select("id");
    if (error) return Response.json({ error: error.message, rejected }, { status: 500 });
    accepted = data?.length ?? 0;
  }
  // a sensor that sends data is alive
  for (const [code, ms] of touched) {
    const at = new Date(Math.min(ms, Date.now())).toISOString();
    await db
      .from("sensors")
      .update({ last_data_at: at })
      .eq("code", code)
      .neq("status", "maintenance")
      .or(`last_data_at.is.null,last_data_at.lt.${at}`); // only ever moves forward
  }

  let fusion = null;
  if (accepted && url.searchParams.get("fuse") !== "0") {
    const times = rows.flatMap((r) => [Date.parse(r.t_earliest), Date.parse(r.t_latest)]);
    fusion = await runFusion(Math.min(...times), Math.max(...times), `new ${source} evidence`);
  }
  return Response.json({ accepted, duplicates: rows.length - accepted, rejected, fusion }, { status: rejected.length && !rows.length ? 400 : 200 });
}

/** Register or update sensors (positions, status, heartbeat). */
async function upsertSensors(items: Record<string, unknown>[]) {
  const rows = [];
  for (const [index, s] of items.entries()) {
    const ok =
      typeof s.code === "string" &&
      /^[A-Z0-9-]{2,12}$/.test(s.code) &&
      (s.kind === "station" || s.kind === "seismoscope") &&
      typeof s.name === "string" &&
      typeof s.lat === "number" &&
      typeof s.lon === "number";
    if (!ok) return Response.json({ error: `sensor ${index}: needs code (A–Z, 0–9), kind, name, lat, lon` }, { status: 400 });
    rows.push({
      code: s.code,
      kind: s.kind,
      name: s.name,
      lat: s.lat,
      lon: s.lon,
      elevation_m: typeof s.elevation_m === "number" ? s.elevation_m : null,
      status: ["online", "degraded", "offline", "maintenance"].includes(String(s.status)) ? s.status : "online",
      last_data_at: typeof s.last_data_at === "string" ? s.last_data_at : null,
    });
  }
  const { data, error } = await supabaseAdmin().from("sensors").upsert(rows, { onConflict: "code" }).select("code");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ sensors: data.length });
}

/** Simulator only: the true epicentre, so the accuracy panel can measure location error. */
async function saveTruth(items: Record<string, unknown>[]) {
  const db = supabaseAdmin();
  const { data } = await db.from("settings").select("value").eq("key", "sim_truth").maybeSingle();
  const list = Array.isArray(data?.value) ? (data.value as Record<string, unknown>[]) : [];
  const merged = [...list.filter((t) => !items.some((i) => i.label === t.label)), ...items].slice(-50);
  const { error } = await db.from("settings").upsert({ key: "sim_truth", value: merged, updated_at: new Date().toISOString() });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ truth: merged.length });
}
