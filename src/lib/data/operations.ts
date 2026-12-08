/**
 * Analyst projection (FR-ORG-03): exact layers for authorised organisations.
 * Must only run after a server-side role check (Supabase Auth + RLS) once
 * sign-in exists; until then the analyst page is in simulation mode.
 */
import "server-only";
import { elevationAt } from "@/lib/map/elevation";
import { connection } from "next/server";
import { distanceKm, ellipseRing } from "@/lib/map/geo";
import { supabaseAdmin } from "@/lib/supabase/server";

export type SensorStatus = "online" | "degraded" | "offline" | "maintenance";

export type OpsStation = { id: string; code: string; name: string; lat: number; lon: number; elevationM: number | null; status: SensorStatus; lastDataMinutesAgo: number | null };
export type OpsScope = { id: string; code: string; name: string; lat: number; lon: number; status: SensorStatus; lastDataMinutesAgo: number | null };

export type OpsEvent = {
  id: string;
  minutesAgo: number;
  updatedMinutesAgo: number;
  version: number;
  area: string;
  lat: number;
  lon: number;
  semiMajorKm: number;
  semiMinorKm: number;
  bearingDeg: number;
  precision: "preliminary" | "lower";
  magnitude: number | null;
  maxMmi: number | null;
  internalStatus: string;
  publicStatus: string;
  confidence: number;
  breakdown: { stations: number; seismoscopes: number; people: number };
  stationsWorking: number;
  triggered: { code: string; residualS: number | null }[];
  scopeReadings: { code: string; peakMm: number; directionDeg: number | null; agrees: boolean; readMinutesAgo: number }[];
  reportCount: number;
  reportsTotal: number;
  quartersReporting: number;
  offline: { code: string; name: string; sinceMinutesAgo: number | null }[];
  proposedLevel: "green" | "yellow" | "red" | null;
  /** Simulation only: the simulator's true epicentre and the errors against it (FR-ORG-06). */
  truth: { lat: number; lon: number; errorKm: number; timingErrorS: number | null } | null;
  droneTask: { title: string; trigger: "issued" | "proposed" | "confirmed"; reason: string; partner: string; center: { lat: number; lon: number }; semiMajorKm: number; semiMinorKm: number; bearingDeg: number } | null;
};

export type OperationsMapData = {
  stations: OpsStation[];
  seismoscopes: OpsScope[];
  events: OpsEvent[];
  heat: { lat: number; lon: number; weight: number; minutesAgo: number }[];
  coverageGaps: { code: string; label: string; ring: [number, number][] }[];
  elevationBands: typeof ELEVATION_BANDS;
  summit: typeof SUMMIT;
  prankRejection: number | null;
};

export type OperationsEventDetails = {
  event: {
    id: string;
    area: string;
    status: string;
    publicStatus: string;
    version: number;
    confidence: number;
    lat: number | null;
    lon: number | null;
    precision: "preliminary" | "lower" | null;
    fitErrorS: number | null;
    tStart: string;
    tEnd: string;
    updatedAt: string;
    breakdown: Record<string, unknown>;
    offlineSensors: { code: string; name: string; since: string | null }[];
    truth: { errorKm: number; timingErrorS: number | null } | null;
  };
  evidence: {
    id: string;
    source: string;
    sourceRef: string | null;
    tEarliest: string;
    tLatest: string;
    receivedAt: string;
    phase: string | null;
    intensityMmi: number | null;
    quality: string;
    qualityReason: string | null;
    residualS: number | null;
    channel: string | null;
    elevationM: number | null;
    quarterId: string | null;
    detail: string | null;
    media: { kind: "photo" | "voice"; url: string; durationS: number | null }[];
  }[];
  versions: { version: number; reason: string | null; createdAt: string; snapshot: Record<string, unknown> }[];
};

/** Approximate elevation bands of Mount Cameroon (demo shapes, not survey data). */
const ELEVATION_BANDS = [
  { label: "Above 3,000 m", semiMajorKm: 4, semiMinorKm: 2.4, opacity: 0.2 },
  { label: "2,000–3,000 m", semiMajorKm: 9, semiMinorKm: 5.2, opacity: 0.14 },
  { label: "1,000–2,000 m", semiMajorKm: 15, semiMinorKm: 9, opacity: 0.09 },
  { label: "500–1,000 m", semiMajorKm: 21, semiMinorKm: 13, opacity: 0.05 },
];
const SUMMIT = { lat: 4.203, lon: 9.17, bearingDeg: 40 };
const DAYS_7 = 7 * 24 * 3_600_000;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Detailed event view, including instrument arrivals and immutable event snapshots. */
export async function getOperationsEventDetails(id: string): Promise<OperationsEventDetails | null> {
  await connection();
  const db = supabaseAdmin();
  const { data: row, error: eventError } = await db.from("events").select("*").eq("id", id).maybeSingle();
  if (eventError) throw new Error(`Could not load event: ${eventError.message}`);
  if (!row) return null;

  const [evidenceRes, versionsRes, truthRes] = await Promise.all([
    db
      .from("evidence")
      .select("id,source,source_ref,t_earliest,t_latest,received_at,measurement,intensity_mmi,quality,quality_reason,channel,elevation_m,quarter_id,lat,lon")
      .eq("event_id", id)
      .order("t_earliest", { ascending: true }),
    db.from("event_versions").select("version,reason,created_at,snapshot").eq("event_id", id).order("version", { ascending: false }),
    db.from("settings").select("value").eq("key", "sim_truth").maybeSingle(),
  ]);
  if (evidenceRes.error) throw new Error(`Could not load event evidence: ${evidenceRes.error.message}`);
  if (versionsRes.error) throw new Error(`Could not load event history: ${versionsRes.error.message}`);
  if (truthRes.error) throw new Error(`Could not load simulator truth: ${truthRes.error.message}`);

  const breakdown = (row.breakdown ?? {}) as Record<string, unknown> & {
    originMs?: number;
    residuals?: { code: string; residualS: number }[];
  };
  const residuals = new Map((breakdown.residuals ?? []).map((r) => [r.code, r.residualS]));
  // photos and voice notes: private files, shown through 15-minute signed links
  const reportIds = (evidenceRes.data ?? []).filter((e) => e.source === "report").map((e) => e.id as string);
  const mediaByEvidence = new Map<string, { kind: "photo" | "voice"; url: string; durationS: number | null }[]>();
  if (reportIds.length) {
    const { data: media } = await db.from("report_media").select("evidence_id,kind,path,duration_s").in("evidence_id", reportIds).order("created_at");
    if (media?.length) {
      const { data: signed } = await db.storage.from("report-media").createSignedUrls(media.map((m) => m.path), 900);
      media.forEach((m, i) => {
        const url = signed?.[i]?.signedUrl;
        if (!url) return;
        mediaByEvidence.set(m.evidence_id, [...(mediaByEvidence.get(m.evidence_id) ?? []), { kind: m.kind, url, durationS: m.duration_s }]);
      });
    }
  }
  const describe = (source: string, m: Record<string, unknown>): string | null => {
    if (source === "seismoscope") return `peak ${m.peak_mm ?? "?"} mm${typeof m.direction_deg === "number" ? `, direction ${m.direction_deg}°` : ""}${m.battery != null ? `, battery ${m.battery}%` : ""}`;
    if (source === "phone_shake") return `peak ${m.peak_ms2} m/s² for ${m.duration_s} s, sensor confidence ${m.confidence}`;
    if (source === "station") return `amplitude ${m.amplitude_um ?? "?"} µm, ${m.frequency_hz ?? "?"} Hz`;
    if (source === "report") {
      const parts = [String(m.type ?? "shaking")];
      if (Array.isArray(m.sounds) && m.sounds.length) parts.push(`heard: ${m.sounds.join(", ")}`);
      if (Array.isArray(m.signs) && m.signs.length) parts.push(`saw: ${m.signs.join(", ")}`);
      if (typeof m.note === "string" && m.note) parts.push(`“${m.note}”`);
      return parts.join(" · ");
    }
    return null;
  };
  const evidence = (evidenceRes.data ?? []).map((item) => {
    const measurement = (item.measurement ?? {}) as Record<string, unknown>;
    const sourceRef = item.source_ref as string | null;
    return {
      id: item.id as string,
      source: item.source as string,
      sourceRef,
      tEarliest: item.t_earliest as string,
      tLatest: item.t_latest as string,
      receivedAt: item.received_at as string,
      phase: typeof measurement.phase === "string" ? measurement.phase : null,
      intensityMmi: item.intensity_mmi as number | null,
      quality: item.quality as string,
      qualityReason: item.quality_reason as string | null,
      residualS: sourceRef && measurement.phase === "P" ? (residuals.get(sourceRef) ?? null) : null,
      channel: (item.channel as string | null) ?? null,
      elevationM: (item.elevation_m as number | null) ?? (item.lat != null && item.lon != null ? elevationAt(item.lat as number, item.lon as number) : null),
      quarterId: (item.quarter_id as string | null) ?? null,
      detail: describe(item.source as string, measurement),
      media: mediaByEvidence.get(item.id as string) ?? [],
    };
  });

  const originMs = typeof breakdown.originMs === "number" ? breakdown.originMs : Date.parse(row.t_start);
  const truthItems = Array.isArray(truthRes.data?.value) ? (truthRes.data.value as Record<string, unknown>[]) : [];
  const matchingTruth = truthItems.find((truth) => {
    const time = typeof truth.time === "string" ? Date.parse(truth.time) : NaN;
    const lat = typeof truth.lat === "number" ? truth.lat : NaN;
    const lon = typeof truth.lon === "number" ? truth.lon : NaN;
    return (
      Number.isFinite(time) &&
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      Math.abs(time - originMs) < 3 * 60_000 &&
      row.lat != null &&
      row.lon != null &&
      distanceKm(lat, lon, row.lat, row.lon) < 20
    );
  });
  const truthTime = typeof matchingTruth?.time === "string" ? Date.parse(matchingTruth.time) : NaN;
  const truthLat = typeof matchingTruth?.lat === "number" ? matchingTruth.lat : NaN;
  const truthLon = typeof matchingTruth?.lon === "number" ? matchingTruth.lon : NaN;
  const truth =
    row.lat != null && row.lon != null && Number.isFinite(truthTime) && Number.isFinite(truthLat) && Number.isFinite(truthLon)
      ? {
          errorKm: r2(distanceKm(truthLat, truthLon, row.lat, row.lon)),
          timingErrorS: typeof breakdown.originMs === "number" ? r2(Math.abs(originMs - truthTime) / 1000) : null,
        }
      : null;

  return {
    event: {
      id: row.id as string,
      area: (row.area as string | null) ?? "Fako",
      status: row.status as string,
      publicStatus: row.public_status as string,
      version: row.version as number,
      confidence: row.confidence as number,
      lat: row.lat as number | null,
      lon: row.lon as number | null,
      precision: row.precision as "preliminary" | "lower" | null,
      fitErrorS: row.fit_error_s as number | null,
      tStart: row.t_start as string,
      tEnd: row.t_end as string,
      updatedAt: row.updated_at as string,
      breakdown,
      offlineSensors: (row.offline_sensors ?? []) as { code: string; name: string; since: string | null }[],
      truth,
    },
    evidence,
    versions: (versionsRes.data ?? []).map((version) => ({
      version: version.version as number,
      reason: version.reason as string | null,
      createdAt: version.created_at as string,
      snapshot: version.snapshot as Record<string, unknown>,
    })),
  };
}

export async function getOperationsMapData(): Promise<OperationsMapData> {
  await connection();
  const db = supabaseAdmin();
  const now = Date.now();
  const mins = (iso: string | null) => (iso ? Math.max(0, (now - Date.parse(iso)) / 60_000) : null);

  const [sens, evs, heat, truthRes, alerts] = await Promise.all([
    db.from("sensors").select("id,kind,code,name,lat,lon,elevation_m,status,last_data_at").order("code"),
    db
      .from("events")
      .select("*")
      .neq("status", "Merged into another event")
      .gte("t_start", new Date(now - DAYS_7).toISOString())
      .order("t_start", { ascending: false })
      .limit(40),
    db
      .from("evidence")
      .select("lat,lon,intensity_mmi,trust,t_earliest,quality")
      .eq("source", "report")
      .neq("quality", "rejected")
      .not("lat", "is", null)
      .gte("t_latest", new Date(now - 24 * 3_600_000).toISOString())
      .limit(3000),
    db.from("settings").select("value").eq("key", "sim_truth").maybeSingle(),
    db.from("alerts").select("event_id,status,level").in("status", ["proposed", "approved"]),
  ]);
  for (const r of [sens, evs, heat]) if (r.error) throw new Error(r.error.message);

  const sensors = sens.data ?? [];
  const stations: OpsStation[] = sensors
    .filter((s) => s.kind === "station")
    .map((s) => ({ id: s.id, code: s.code, name: s.name, lat: s.lat, lon: s.lon, elevationM: s.elevation_m, status: s.status, lastDataMinutesAgo: mins(s.last_data_at) }));
  const seismoscopes: OpsScope[] = sensors
    .filter((s) => s.kind === "seismoscope")
    .map((s) => ({ id: s.id, code: s.code, name: s.name, lat: s.lat, lon: s.lon, status: s.status, lastDataMinutesAgo: mins(s.last_data_at) }));

  const truths = (Array.isArray(truthRes.data?.value) ? truthRes.data.value : []) as { label: string; time: string; lat: number; lon: number }[];

  type Row = {
    id: string;
    area: string | null;
    lat: number | null;
    lon: number | null;
    semi_major_km: number | null;
    semi_minor_km: number | null;
    bearing_deg: number | null;
    precision: "preliminary" | "lower" | null;
    magnitude: number | null;
    max_mmi: number | null;
    status: string;
    public_status: string;
    confidence: number;
    breakdown: Record<string, unknown>;
    offline_sensors: { code: string; name: string; since: string | null }[];
    proposed_level: OpsEvent["proposedLevel"];
    t_start: string;
    updated_at: string;
    version: number;
  };

  const events: OpsEvent[] = (evs.data as Row[])
    .filter((e) => e.lat != null && e.lon != null)
    .map((e) => {
      const b = e.breakdown as {
        S?: number;
        K?: number;
        P?: number;
        stationsWorking?: number;
        residuals?: { code: string; residualS: number }[];
        triggeredCodes?: string[];
        scopeReadings?: { code: string; peakMm: number; directionDeg: number | null; agrees: boolean; readAtMs: number }[];
        reportsCounted?: number;
        reportsTotal?: number;
        quarters?: number;
        originMs?: number | null;
      };
      const origin = typeof b.originMs === "number" ? b.originMs : Date.parse(e.t_start);
      // match the simulator's truth by time (within 3 minutes) and place (within 20 km)
      const t = truths.find((x) => Math.abs(Date.parse(x.time) - origin) < 3 * 60_000 && distanceKm(x.lat, x.lon, e.lat!, e.lon!) < 20);
      const confirmed = e.status === "Confirmed felt event";
      const alert = (alerts.data ?? []).filter((a) => a.event_id === e.id).sort((a, b) => Number(b.status === "approved") - Number(a.status === "approved"))[0];
      return {
        id: e.id,
        minutesAgo: Math.round(Math.max(0, (now - origin) / 60_000)),
        updatedMinutesAgo: Math.round(mins(e.updated_at) ?? 0),
        version: e.version,
        area: e.area ?? "Fako",
        lat: e.lat!,
        lon: e.lon!,
        semiMajorKm: r2(e.semi_major_km ?? 2),
        semiMinorKm: r2(e.semi_minor_km ?? 2),
        bearingDeg: e.bearing_deg ?? 0,
        precision: e.precision ?? "lower",
        magnitude: e.magnitude,
        maxMmi: e.max_mmi,
        internalStatus: e.status,
        publicStatus: e.public_status,
        confidence: e.confidence,
        breakdown: { stations: b.S ?? 0, seismoscopes: b.K ?? 0, people: b.P ?? 0 },
        stationsWorking: b.stationsWorking ?? 0,
        triggered: (b.triggeredCodes ?? b.residuals?.map((r) => r.code) ?? []).map((code) => ({
          code,
          residualS: b.residuals?.find((r) => r.code === code)?.residualS ?? null,
        })),
        scopeReadings: (b.scopeReadings ?? []).map((s) => ({
          code: s.code,
          peakMm: s.peakMm,
          directionDeg: s.directionDeg,
          agrees: s.agrees,
          readMinutesAgo: Math.round(Math.max(0, (now - s.readAtMs) / 60_000)),
        })),
        reportCount: b.reportsCounted ?? 0,
        reportsTotal: b.reportsTotal ?? 0,
        quartersReporting: b.quarters ?? 0,
        offline: (e.offline_sensors ?? []).map((s) => ({ code: s.code, name: s.name, sinceMinutesAgo: mins(s.since) })),
        proposedLevel: e.proposed_level,
        truth: t
          ? { lat: t.lat, lon: t.lon, errorKm: r2(distanceKm(t.lat, t.lon, e.lat!, e.lon!)), timingErrorS: typeof b.originMs === "number" ? r2(Math.abs(b.originMs - Date.parse(t.time)) / 1000) : null }
          : null,
        // FR-ALR-06: a survey card is issued with a Watch/Danger alert (proposed or approved),
        // or for a confirmed event; it is a suggestion for licensed partners only
        droneTask: alert || confirmed
          ? {
              title: `Survey ${e.area ?? "the event area"} for fresh rockfall or ground cracks`,
              trigger: alert ? (alert.status === "approved" ? "issued" : "proposed") : "confirmed",
              reason: alert
                ? `${alert.level === "red" ? "Danger" : "Watch"} alert ${alert.status === "approved" ? "approved" : "proposed, waiting for an approver"}; confidence ${e.confidence.toFixed(2)}`
                : `Confirmed felt event, confidence ${e.confidence.toFixed(2)}`,
              partner: "Licensed drone partner (to be assigned)",
              center: { lat: e.lat!, lon: e.lon! },
              semiMajorKm: Math.max(1, e.semi_major_km ?? 2),
              semiMinorKm: Math.max(0.8, e.semi_minor_km ?? 2),
              bearingDeg: e.bearing_deg ?? 0,
            }
          : null,
      } satisfies OpsEvent;
    })
    // public-facing events first, then held ones, newest first within each
    .sort((a, b) => Number(a.publicStatus === "Hidden") - Number(b.publicStatus === "Hidden") || a.minutesAgo - b.minutesAgo);

  // FR-FUS-11: area around each offline station that no working station covers
  const coverageGaps = stations
    .filter((s) => s.status === "offline")
    .map((s) => ({ code: s.code, label: `Coverage gap around ${s.name} (${s.code} offline)`, ring: ellipseRing(s.lon, s.lat, 9, 7, 0, 48) as [number, number][] }));

  // pranks held without any alert proposed or approved (FR-FIL-07)
  const withAlert = new Set((alerts.data ?? []).map((a) => a.event_id));
  const held = events.filter((e) => e.internalStatus === "Suspected prank: held");
  const prankRejection = held.length ? held.filter((e) => !withAlert.has(e.id)).length / held.length : null;

  return {
    stations,
    seismoscopes,
    events,
    heat: (heat.data ?? []).map((h) => ({
      lat: h.lat,
      lon: h.lon,
      weight: ((h.quality === "low" ? 0.3 : 1) * h.trust * (h.intensity_mmi ?? 2)) / 5,
      minutesAgo: Math.round(mins(h.t_earliest) ?? 0),
    })),
    coverageGaps,
    elevationBands: ELEVATION_BANDS,
    summit: SUMMIT,
    prankRejection,
  };
}
