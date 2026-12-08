/**
 * Public projection of AFKO data (FR-PUB-05, FR-PUB-14, NFR-SEC-04).
 * Only this shape ever reaches the public pages: no exact report locations,
 * no reporter identities, no raw sensor data, nothing from held or noise events.
 */
import "server-only";
import { connection } from "next/server";
import { nearestQuarter, QUARTER_BY_ID, QUARTERS } from "@/lib/map/quarters";
import { REPORT_TYPES, type ReportType } from "@/lib/reports";
import { supabaseAdmin } from "@/lib/supabase/server";

export type PublicReport = { quarterId: string; type: ReportType; mmi: number; minutesAgo: number };

export type PublicEvent = {
  id: string;
  minutesAgo: number;
  area: string;
  /** Neighbourhood-level zone only: centre rounded to ~1 km, never a precise point. */
  zone: { lat: number; lon: number; semiMajorKm: number; semiMinorKm: number; bearingDeg: number };
  precisionLabel: "Preliminary location" | "Lower precision";
  felt: number;
  reportCount: number;
  status: "Confirmed" | "Under review" | "Not confirmed";
  confidence: number;
  updatedMinutesAgo: number;
};

export type PublicQuarter = { id: string; name: string; town: string; lat: number; lon: number };

export type PublicAlert = {
  level: "green" | "yellow" | "red";
  message: string;
  areas: string[];
  approvedBy: string;
  updatedMinutesAgo: number;
  reviewPending: boolean;
};

export type PublicMapData = {
  alert: PublicAlert;
  events: PublicEvent[];
  reports: PublicReport[];
  quarters: PublicQuarter[];
  dataAgeMinutes: number;
};

const DAYS_30 = 30 * 24 * 3_600_000;
const round = (n: number, step: number) => Number((Math.round(n / step) * step).toFixed(4)); // no float tails like 4.1700000000000004
const minutesSince = (iso: string, now: number) => Math.max(0, (now - Date.parse(iso)) / 60_000);
const TYPES = new Set<string>(REPORT_TYPES.map((t) => t.id));

const NO_ALERT: PublicAlert = {
  level: "green",
  message: "No alert in force. Report anything unusual you feel, smell or see.",
  areas: ["Fako"],
  approvedBy: "",
  updatedMinutesAgo: 0,
  reviewPending: false,
};

export async function getPublicMapData(): Promise<PublicMapData> {
  await connection(); // always fresh, never prerendered
  const db = supabaseAdmin();
  const now = Date.now();
  const since = new Date(now - DAYS_30).toISOString();

  const [eventsRes, reportsRes, alert] = await Promise.all([
    db
      .from("events")
      .select("id,area,lat,lon,semi_major_km,semi_minor_km,bearing_deg,precision,max_mmi,public_status,confidence,breakdown,t_start,updated_at")
      .in("public_status", ["Confirmed", "Under review", "Not confirmed"])
      .gte("t_start", since)
      .order("t_start", { ascending: false })
      .limit(50),
    db
      .from("evidence")
      .select("id,quarter_id,lat,lon,intensity_mmi,measurement,t_earliest,t_latest,received_at,corrects_id,quality,event_id,events(public_status)")
      .eq("source", "report")
      .neq("quality", "rejected")
      .gte("t_latest", since)
      .order("received_at", { ascending: false })
      .limit(3000),
    getPublicAlert(),
  ]);
  if (eventsRes.error) throw new Error(eventsRes.error.message);
  if (reportsRes.error) throw new Error(reportsRes.error.message);

  type ReportRow = {
    id: string;
    quarter_id: string | null;
    lat: number | null;
    lon: number | null;
    intensity_mmi: number | null;
    measurement: { type?: string };
    t_earliest: string;
    t_latest: string;
    received_at: string;
    corrects_id: string | null;
    quality: string;
    event_id: string | null;
    events: { public_status: string } | null;
  };
  const rows = reportsRes.data as unknown as ReportRow[];
  const corrected = new Set(rows.map((r) => r.corrects_id).filter(Boolean));
  const reports: PublicReport[] = [];
  const perEvent = new Map<string, number>();
  for (const r of rows) {
    if (corrected.has(r.id)) continue; // a later report from the same phone replaces it
    if (r.events?.public_status === "Hidden") continue; // held bursts never reach the public
    const quarterId = r.quarter_id ?? (r.lat != null && r.lon != null ? nearestQuarter(r.lat, r.lon).id : null);
    if (!quarterId || !QUARTER_BY_ID[quarterId]) continue;
    const type = TYPES.has(String(r.measurement?.type)) ? (r.measurement.type as ReportType) : "other";
    // the time people said it happened: 10 minutes after the start of the window (SRS 5.1)
    const happened = Date.parse(r.t_earliest) + 10 * 60_000;
    reports.push({ quarterId, type, mmi: Math.round((r.intensity_mmi ?? 1) * 10) / 10, minutesAgo: Math.round(Math.max(0, (now - happened) / 60_000)) });
    if (r.event_id) perEvent.set(r.event_id, (perEvent.get(r.event_id) ?? 0) + 1);
  }

  type EventRow = {
    id: string;
    area: string | null;
    lat: number | null;
    lon: number | null;
    semi_major_km: number | null;
    semi_minor_km: number | null;
    bearing_deg: number | null;
    precision: "preliminary" | "lower" | null;
    max_mmi: number | null;
    public_status: PublicEvent["status"];
    confidence: number;
    breakdown: { originMs?: number | null };
    t_start: string;
    updated_at: string;
  };
  const events: PublicEvent[] = (eventsRes.data as EventRow[])
    .filter((e) => e.lat != null && e.lon != null)
    .map((e) => {
      const origin = typeof e.breakdown?.originMs === "number" ? e.breakdown.originMs : Date.parse(e.t_start);
      return {
        id: e.id,
        minutesAgo: Math.round(Math.max(0, (now - origin) / 60_000)),
        area: e.area ?? "Fako",
        zone: {
          lat: round(e.lat!, 0.01),
          lon: round(e.lon!, 0.01),
          // public zone is never smaller than ~2 km, so it stays neighbourhood-level
          semiMajorKm: Math.max(2.5, (e.semi_major_km ?? 2) + 0.6),
          semiMinorKm: Math.max(2, (e.semi_minor_km ?? 2) + 0.6),
          bearingDeg: e.bearing_deg ?? 0,
        },
        precisionLabel: e.precision === "preliminary" ? "Preliminary location" : "Lower precision",
        felt: e.max_mmi ?? 1,
        reportCount: perEvent.get(e.id) ?? 0,
        status: e.public_status,
        confidence: e.confidence,
        updatedMinutesAgo: Math.round(minutesSince(e.updated_at, now)),
      };
    });

  const latest = [rows[0]?.received_at, ...(eventsRes.data as EventRow[]).map((e) => e.updated_at)].filter(Boolean) as string[];
  return {
    alert,
    events,
    reports,
    quarters: QUARTERS.map(({ id, name, town, lat, lon }) => ({ id, name, town, lat, lon })),
    dataAgeMinutes: latest.length ? Math.round(Math.min(...latest.map((t) => minutesSince(t, now)))) : 0,
  };
}

/** Status panel (FR-PUB-01, FR-ALR-03): the approved level, or "expert review" while one waits. */
export async function getPublicAlert(): Promise<PublicAlert> {
  await connection();
  const db = supabaseAdmin();
  const now = Date.now();
  const [alertRes, pendingRes] = await Promise.all([
    db
      .from("alerts")
      .select("level,message,areas,decided_at,organisations:decided_by_org(short_name)")
      .eq("status", "approved")
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db.from("alerts").select("id", { count: "exact", head: true }).eq("status", "proposed").in("level", ["yellow", "red"]),
  ]);
  if (alertRes.error) throw new Error(alertRes.error.message);
  if (pendingRes.error) throw new Error(pendingRes.error.message);
  const a = alertRes.data as unknown as { level: PublicAlert["level"]; message: string; areas: string[]; decided_at: string | null; organisations: { short_name: string } | null } | null;
  const reviewPending = (pendingRes.count ?? 0) > 0;
  if (a)
    return {
      level: a.level,
      message: reviewPending
        ? `Expert review required. Official warning not issued. Current official level remains ${a.level}. ${a.message}`
        : a.message,
      areas: a.areas.length ? a.areas : ["Fako"],
      approvedBy: a.organisations?.short_name ?? "an authorised organisation",
      updatedMinutesAgo: Math.round(a.decided_at ? minutesSince(a.decided_at, now) : 0),
      reviewPending,
    };
  return reviewPending ? { ...NO_ALERT, message: "Expert review required. Official warning not issued.", reviewPending: true } : NO_ALERT;
}
