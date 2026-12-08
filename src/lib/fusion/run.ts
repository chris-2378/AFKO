import "server-only";
import { isDeepStrictEqual } from "node:util";
import { supabaseAdmin } from "@/lib/supabase/server";
import { configFromSettings } from "./config";
import { fuse, type Evidence, type FusedEvent, type Sensor } from "./engine";

const H = 3_600_000;

type EvidenceRow = {
  id: string;
  source: Evidence["source"];
  source_ref: string | null;
  sensor_id: string | null;
  lat: number | null;
  lon: number | null;
  location_uncertainty_m: number | null;
  quarter_id: string | null;
  t_earliest: string;
  t_latest: string;
  intensity_mmi: number | null;
  measurement: Record<string, unknown>;
  trust: number;
  quality: string;
  reporter_hash: string | null;
  corrects_id: string | null;
  received_at: string;
  event_id: string | null;
};

type EventRow = {
  id: string;
  version: number;
  area: string | null;
  status: string;
  public_status: string;
  confidence: number;
  lat: number | null;
  lon: number | null;
  semi_major_km: number | null;
  semi_minor_km: number | null;
  bearing_deg: number | null;
  precision: string | null;
  fit_error_s: number | null;
  magnitude: number | null;
  max_mmi: number | null;
  proposed_level: string | null;
  t_start: string;
  t_end: string;
  breakdown: Record<string, unknown>;
  offline_sensors: { code: string; name: string; since: string | null }[];
};

// One fusion run at a time per server instance, so two batches never create twin events.
let queue: Promise<unknown> = Promise.resolve();
export function runFusion(fromMs: number, toMs: number, reason: string) {
  const job = queue.then(() => fuseWindow(fromMs, toMs, reason));
  queue = job.catch(() => {});
  return job;
}

/**
 * Re-fuses every piece of evidence between `fromMs` and `toMs` (padded so
 * late windows and neighbouring evidence are included), then saves events.
 * Re-scoring keeps every earlier state in event_versions (FR-FUS-09).
 */
async function fuseWindow(fromMs: number, toMs: number, reason: string) {
  const t0 = performance.now();
  const db = supabaseAdmin();
  const from = new Date(fromMs - 6 * H).toISOString();
  const to = new Date(toMs + 6 * H).toISOString();

  const [ev, sens, sett] = await Promise.all([
    db.from("evidence").select("*").gte("t_latest", from).lte("t_earliest", to).neq("quality", "rejected").limit(5000),
    db.from("sensors").select("id,kind,code,name,lat,lon,status,last_data_at"),
    db.from("settings").select("key,value"),
  ]);
  if (ev.error) throw new Error(ev.error.message);
  if (sens.error) throw new Error(sens.error.message);
  const cfg = configFromSettings((sett.data ?? []) as { key: string; value: Record<string, unknown> }[]);

  // An event is always fused whole: if the window touches part of an event (for example a
  // long seismoscope window), pull in the rest of that event's evidence too.
  const rows = ev.data as EvidenceRow[];
  const have = new Set(rows.map((r) => r.id));
  const seenEvents = new Set<string>();
  for (let round = 0; round < 3; round++) {
    const missingEvents = [...new Set(rows.map((r) => r.event_id).filter((x): x is string => !!x && !seenEvents.has(x)))];
    if (!missingEvents.length) break;
    missingEvents.forEach((x) => seenEvents.add(x));
    const more = await db.from("evidence").select("*").in("event_id", missingEvents).neq("quality", "rejected").limit(5000);
    if (more.error) throw new Error(more.error.message);
    for (const r of more.data as EvidenceRow[]) {
      if (have.has(r.id)) continue;
      have.add(r.id);
      rows.push(r);
    }
  }
  const corrected = new Set(rows.map((r) => r.corrects_id).filter(Boolean));
  const live = rows.filter((r) => !corrected.has(r.id)); // a correction replaces what it corrects
  const trust = await reporterTrust(live);

  const evidence: Evidence[] = live.map((r) => ({
    id: r.id,
    source: r.source,
    sensorId: r.sensor_id,
    sourceRef: r.source_ref,
    lat: r.lat,
    lon: r.lon,
    uncertaintyM: r.location_uncertainty_m,
    quarterId: r.quarter_id,
    tEarliest: Date.parse(r.t_earliest),
    tLatest: Date.parse(r.t_latest),
    mmi: r.intensity_mmi,
    measurement: r.measurement ?? {},
    trust: r.reporter_hash ? (trust.get(r.reporter_hash) ?? r.trust) : r.trust,
    reporterHash: r.reporter_hash,
    receivedAt: Date.parse(r.received_at),
    previousEventId: r.event_id,
  }));
  const sensors: Sensor[] = (sens.data ?? []).map((s) => ({
    id: s.id,
    kind: s.kind,
    code: s.code,
    name: s.name,
    lat: s.lat,
    lon: s.lon,
    status: s.status,
    lastDataAt: s.last_data_at ? Date.parse(s.last_data_at) : null,
  }));

  const byId = new Map(evidence.map((e) => [e.id, e]));
  const fused = fuse(evidence, sensors, cfg);
  const fuseMs = performance.now() - t0;

  // ---------- save ----------
  const prevIds = [...new Set(live.map((r) => r.event_id).filter((x): x is string => !!x))];
  const prevEvents = new Map<string, EventRow>();
  if (prevIds.length) {
    const { data, error } = await db
      .from("events")
      .select("id,version,area,status,public_status,confidence,lat,lon,semi_major_km,semi_minor_km,bearing_deg,precision,fit_error_s,magnitude,max_mmi,proposed_level,t_start,t_end,breakdown,offline_sensors")
      .in("id", prevIds);
    if (error) throw new Error(`Could not load previous events: ${error.message}`);
    for (const e of (data ?? []) as EventRow[]) prevEvents.set(e.id, e);
  }

  const claimed = new Set<string>();
  const results: {
    id: string;
    status: FusedEvent["status"];
    publicStatus: FusedEvent["publicStatus"];
    confidence: number;
    proposedLevel: FusedEvent["proposedLevel"];
    precision: FusedEvent["precision"];
    version: number;
    members: number;
    sources: Partial<Record<Evidence["source"], number>>;
    originMs: number;
    lat: number | null;
    lon: number | null;
  }[] = [];
  for (const f of fused) {
    // keep the identity of the earlier event that holds most of this group's evidence
    const counts = new Map<string, number>();
    for (const id of f.memberIds) {
      const prev = byId.get(id)?.previousEventId;
      if (prev && prevEvents.has(prev) && !claimed.has(prev)) counts.set(prev, (counts.get(prev) ?? 0) + 1);
    }
    const existingId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const row = eventRow(f);
    let id: string;
    let version = 1;
    if (existingId) {
      claimed.add(existingId);
      const prev = prevEvents.get(existingId)!;
      const changed =
        prev.area !== row.area ||
        prev.status !== f.status ||
        prev.public_status !== f.publicStatus ||
        Math.abs(prev.confidence - f.confidence) >= 0.01 ||
        prev.lat !== row.lat ||
        prev.lon !== row.lon ||
        prev.semi_major_km !== row.semi_major_km ||
        prev.semi_minor_km !== row.semi_minor_km ||
        prev.bearing_deg !== row.bearing_deg ||
        prev.precision !== row.precision ||
        prev.fit_error_s !== row.fit_error_s ||
        prev.magnitude !== row.magnitude ||
        prev.max_mmi !== row.max_mmi ||
        prev.proposed_level !== row.proposed_level ||
        prev.t_start !== row.t_start ||
        prev.t_end !== row.t_end ||
        !isDeepStrictEqual(prev.breakdown, row.breakdown) ||
        !isDeepStrictEqual(prev.offline_sensors, row.offline_sensors);
      id = existingId;
      version = prev.version;
      if (changed) {
        const { data: snap, error: snapshotError } = await db.from("events").select("*").eq("id", id).single();
        if (snapshotError || !snap) throw new Error(`Could not capture event version: ${snapshotError?.message ?? "event not found"}`);
        const { error: historyError } = await db.from("event_versions").insert({ event_id: id, version: prev.version, snapshot: snap, reason });
        if (historyError && historyError.code !== "23505") throw new Error(`Could not save event history: ${historyError.message}`);
        version = prev.version + 1;
        const { data: updated, error: updateError } = await db
          .from("events")
          .update({ ...row, version, updated_at: new Date().toISOString() })
          .eq("id", id)
          .eq("version", prev.version)
          .select("id")
          .maybeSingle();
        if (updateError) throw new Error(`Could not save event update: ${updateError.message}`);
        if (!updated) throw new Error("Event changed while fusion was running; retry with the latest evidence.");
      }
    } else {
      const { data, error } = await db.from("events").insert(row).select("id").single();
      if (error) throw new Error(error.message);
      id = data.id;
    }
    const originMs = typeof f.breakdown.originMs === "number" ? f.breakdown.originMs : f.tStart;
    const sources: Partial<Record<Evidence["source"], number>> = {};
    for (const memberId of f.memberIds) {
      const source = byId.get(memberId)?.source;
      if (source) sources[source] = (sources[source] ?? 0) + 1;
    }
    results.push({
      id,
      status: f.status,
      publicStatus: f.publicStatus,
      confidence: f.confidence,
      proposedLevel: f.proposedLevel,
      precision: f.precision,
      version,
      members: f.memberIds.length,
      sources,
      originMs,
      lat: f.lat,
      lon: f.lon,
    });

    // link evidence and record quality flags (append-only trigger allows these columns)
    const toLink = f.memberIds.filter((m) => byId.get(m)?.previousEventId !== id);
    for (let i = 0; i < toLink.length; i += 200) {
      await db.from("evidence").update({ event_id: id }).in("id", toLink.slice(i, i + 200));
    }
    const byReason = new Map<string, string[]>();
    for (const [eid, q] of Object.entries(f.evidenceQuality)) {
      const k = `${q.quality}|${q.reason ?? ""}`;
      byReason.set(k, [...(byReason.get(k) ?? []), eid]);
    }
    for (const [k, ids] of byReason) {
      const [quality, reasonText] = k.split("|");
      await db.from("evidence").update({ quality, quality_reason: reasonText || null }).in("id", ids);
    }

    await proposeAlert(id, f);
  }

  // events that lost all their evidence (merged into another) are hidden, never deleted
  const orphaned = [...prevEvents.keys()].filter((k) => !claimed.has(k));
  if (orphaned.length) await db.from("events").update({ public_status: "Hidden", status: "Merged into another event" }).in("id", orphaned);

  return { events: results, evidence: evidence.length, fuseMs: Math.round(fuseMs), totalMs: Math.round(performance.now() - t0) };
}

function eventRow(f: FusedEvent) {
  return {
    area: f.area,
    lat: f.lat,
    lon: f.lon,
    semi_major_km: f.semiMajorKm,
    semi_minor_km: f.semiMinorKm,
    bearing_deg: f.bearingDeg,
    precision: f.precision,
    fit_error_s: f.fitErrorS,
    magnitude: f.magnitude,
    max_mmi: f.maxMmi,
    status: f.status,
    public_status: f.publicStatus,
    confidence: f.confidence,
    breakdown: f.breakdown,
    offline_sensors: f.offlineSensors.map((s) => ({ code: s.code, name: s.name, since: s.sinceMs ? new Date(s.sinceMs).toISOString() : null })),
    proposed_level: f.proposedLevel,
    t_start: new Date(f.tStart).toISOString(),
    t_end: new Date(f.tEnd).toISOString(),
  };
}

/** SRS 5.4: confirmed history → 1.3, linked to rejected bursts → 0.3, otherwise as stored. */
async function reporterTrust(rows: EvidenceRow[]) {
  const hashes = [...new Set(rows.filter((r) => r.reporter_hash && r.source === "report").map((r) => r.reporter_hash!))];
  const out = new Map<string, number>();
  if (!hashes.length) return out;
  const db = supabaseAdmin();
  for (let i = 0; i < hashes.length; i += 200) {
    const { data } = await db
      .from("evidence")
      .select("reporter_hash, event_id, events(status)")
      .in("reporter_hash", hashes.slice(i, i + 200))
      .not("event_id", "is", null)
      .lt("received_at", new Date(Date.now() - 24 * H).toISOString()); // history only, not the current burst
    for (const r of (data ?? []) as unknown as { reporter_hash: string; events: { status: string } | null }[]) {
      const st = r.events?.status;
      if (st === "Suspected prank: held") out.set(r.reporter_hash, 0.3);
      else if (st === "Confirmed felt event" && out.get(r.reporter_hash) !== 0.3) out.set(r.reporter_hash, 1.3);
    }
  }
  return out;
}

/** FR-ALR-01: propose a level; only an approver can publish it (FR-ALR-02). */
async function proposeAlert(eventId: string, f: FusedEvent) {
  const db = supabaseAdmin();
  if (!f.proposedLevel || f.proposedLevel === "green") {
    // the evidence no longer supports an open proposal: withdraw it (approved alerts stay for people to change)
    const { data, error } = await db.from("alerts").update({ status: "superseded" }).eq("event_id", eventId).eq("status", "proposed").select("id");
    if (error) throw new Error(`Could not withdraw alert proposal: ${error.message}`);
    if (data?.length) {
      const { error: auditError } = await db.from("audit_log").insert({ action: "alert.withdrawn", target_type: "event", target_id: eventId, details: { status: f.status } });
      if (auditError) throw new Error(`Could not record alert withdrawal: ${auditError.message}`);
    }
    return;
  }
  const { data, error: loadError } = await db.from("alerts").select("id,level,status,message,areas").eq("event_id", eventId).in("status", ["proposed", "approved"]);
  if (loadError) throw new Error(`Could not load alert proposals: ${loadError.message}`);
  const message =
    f.proposedLevel === "red" ? "Follow evacuation guidance from civil protection now." : `Shaking felt near ${f.area}. Stay alert and follow official updates.`;
  const areas = Object.values((f.breakdown.quarterNames ?? {}) as Record<string, string>);
  const same = (data ?? []).find((a) => a.level === f.proposedLevel);
  if (same) {
    // keep an open proposal current; an approved alert is only changed by people
    if (same.status === "proposed" && (same.message !== message || JSON.stringify(same.areas) !== JSON.stringify(areas))) {
      const { error } = await db.from("alerts").update({ message, areas }).eq("id", same.id);
      if (error) throw new Error(`Could not update alert proposal: ${error.message}`);
      const { error: auditError } = await db.from("audit_log").insert({
        action: "alert.proposal_updated",
        target_type: "alert",
        target_id: same.id,
        details: { level: f.proposedLevel, previous_areas: same.areas, areas, confidence: f.confidence },
      });
      if (auditError) throw new Error(`Could not record alert proposal update: ${auditError.message}`);
    }
    return;
  }
  const { error: replaceError } = await db.from("alerts").update({ status: "superseded" }).eq("event_id", eventId).eq("status", "proposed");
  if (replaceError) throw new Error(`Could not replace previous alert proposal: ${replaceError.message}`);
  const { data: proposal, error: proposalError } = await db
    .from("alerts")
    .insert({ event_id: eventId, level: f.proposedLevel, status: "proposed", message, areas })
    .select("id")
    .single();
  if (proposalError) throw new Error(`Could not create alert proposal: ${proposalError.message}`);
  const { error: auditError } = await db.from("audit_log").insert({
    action: "alert.proposed",
    target_type: "alert",
    target_id: proposal.id,
    details: { event_id: eventId, level: f.proposedLevel, confidence: f.confidence },
  });
  if (auditError) throw new Error(`Could not record alert proposal: ${auditError.message}`);
}
