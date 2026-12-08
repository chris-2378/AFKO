import "server-only";
import { connection } from "next/server";
import { bandOf, ELEVATION_BANDS } from "@/lib/map/elevation";
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Public findings, news and rumour checks (FR-PUB-03, -04, -06, -07).
 * Only what organisations chose to publish; no reporter data.
 */
export type OrgRef = { id: string; name: string; shortName: string; verified: boolean };
export type PublicVerdict = { org: OrgRef; verdict: string; summary: string; publishedAt: string };
export type FindingEvent = {
  id: string;
  area: string | null;
  tStart: string;
  maxMmi: number | null;
  status: "Confirmed" | "Under review" | "Not confirmed";
  confidence: number;
  reports: number;
  official: { level: "green" | "yellow" | "red"; org: string } | null;
  verdicts: PublicVerdict[];
};
export type PublicPost = {
  id: string;
  org: OrgRef;
  category: "Update" | "Advisory" | "Event" | "Rumour check";
  title: string;
  body: string;
  rumour: string | null;
  label: "True" | "False" | "Misleading" | "Under review" | null;
  lang: "en" | "fr";
  publishedAt: string;
};

const org = (o: { id: string; name: string; short_name: string; verified: boolean }): OrgRef => ({ id: o.id, name: o.name, shortName: o.short_name, verified: o.verified });

export async function getFindings(days = 7, limit = 12): Promise<FindingEvent[]> {
  await connection();
  const db = supabaseAdmin();
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const { data: events, error } = await db
    .from("events")
    .select("id,area,t_start,max_mmi,public_status,confidence,breakdown")
    .in("public_status", ["Confirmed", "Under review", "Not confirmed"])
    .gte("t_start", since)
    .order("t_start", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Findings: ${error.message}`);
  const ids = (events ?? []).map((e) => e.id);
  if (!ids.length) return [];
  const [v, a] = await Promise.all([
    db.from("verdicts").select("event_id,verdict,summary,published_at,organisations!inner(id,name,short_name,verified,suspended)").in("event_id", ids).eq("organisations.suspended", false),
    db.from("alerts").select("event_id,level,organisations:decided_by_org(short_name)").in("event_id", ids).eq("status", "approved"),
  ]);
  if (v.error) throw new Error(`Verdicts: ${v.error.message}`);
  return (events ?? []).map((e) => {
    const b = (e.breakdown ?? {}) as { reportsCounted?: number };
    const official = (a.data ?? []).find((x) => x.event_id === e.id);
    return {
      id: e.id,
      area: e.area,
      tStart: e.t_start,
      maxMmi: e.max_mmi,
      status: e.public_status,
      confidence: e.confidence,
      reports: b.reportsCounted ?? 0,
      official: official ? { level: official.level, org: (official.organisations as unknown as { short_name: string } | null)?.short_name ?? "" } : null,
      verdicts: (v.data ?? [])
        .filter((x) => x.event_id === e.id)
        .map((x) => ({ org: org(x.organisations as unknown as Parameters<typeof org>[0]), verdict: x.verdict, summary: x.summary, publishedAt: x.published_at }))
        .sort((p, q) => p.org.shortName.localeCompare(q.org.shortName)),
    };
  });
}

export async function getPosts(limit = 100): Promise<PublicPost[]> {
  await connection();
  const { data, error } = await supabaseAdmin()
    .from("posts")
    .select("id,category,title,body,rumour,verdict_label,lang,published_at,organisations!inner(id,name,short_name,verified,suspended)")
    .eq("organisations.suspended", false)
    .order("published_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`News: ${error.message}`);
  return (data ?? []).map((p) => ({
    id: p.id,
    org: org(p.organisations as unknown as Parameters<typeof org>[0]),
    category: p.category,
    title: p.title,
    body: p.body,
    rumour: p.rumour,
    label: p.verdict_label,
    lang: p.lang,
    publishedAt: p.published_at,
  }));
}

// ---------------------------------------------------------------- organisation findings cards (FR-PUB-03, FR-ORG-10)

export const PUBLIC_CHARTS = [
  { id: "reports_24h", label: "Reports in the last 24 hours", labelFr: "Signalements des dernières 24 heures" },
  { id: "reports_7d", label: "Reports in the last 7 days", labelFr: "Signalements des 7 derniers jours" },
  { id: "events_week", label: "Events this week", labelFr: "Événements cette semaine" },
  { id: "intensity_by_area", label: "Felt intensity by area", labelFr: "Intensité ressentie par zone" },
  { id: "intensity_by_elevation", label: "Felt intensity by elevation", labelFr: "Intensité ressentie selon l’altitude" },
] as const;
export type PublicChartId = (typeof PUBLIC_CHARTS)[number]["id"];

/** Aggregates only: counts and averages, never a single report, place or person (FR-PUB-14). */
export type ChartData = {
  reports_24h: { label: string; value: number }[];
  reports_7d: { label: string; value: number }[];
  events_week: { label: string; value: number }[];
  intensity_by_area: { label: string; value: number; count: number }[];
  intensity_by_elevation: { label: string; value: number; count: number }[];
};
export type OrgCard = OrgRef & {
  logoUrl: string | null;
  charts: PublicChartId[];
  verdicts: { eventId: string; area: string | null; tStart: string; verdict: string; summary: string; publishedAt: string }[];
  posts: number;
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dayKey = (ms: number) => new Date(ms + 3600_000).toISOString().slice(0, 10); // West Africa Time (UTC+1)

export async function getPublicCharts(): Promise<ChartData> {
  await connection();
  const db = supabaseAdmin();
  const now = Date.now();
  const since = new Date(now - 7 * 86400_000).toISOString();
  const [{ data: ev, error }, { data: evs, error: eventsError }] = await Promise.all([
    db
      .from("evidence")
      .select("source,quarter_id,intensity_mmi,t_earliest,t_latest,elevation_m,quality")
      .in("source", ["report", "phone_shake"])
      .gte("t_latest", since)
      .neq("quality", "rejected")
      .limit(5000),
    db.from("events").select("t_start,public_status").in("public_status", ["Confirmed", "Under review", "Not confirmed"]).gte("t_start", since).limit(2000),
  ]);
  if (error) throw new Error(`Charts: ${error.message}`);
  if (eventsError) throw new Error(`Charts: ${eventsError.message}`);
  const reports = (ev ?? []).filter((r) => r.quality === "ok");
  const at = (r: { t_earliest: string; t_latest: string }) => (Date.parse(r.t_earliest) + Date.parse(r.t_latest)) / 2;

  const hours = Array.from({ length: 24 }, (_, i) => ({ label: `${String(new Date(now - (23 - i) * 3600_000 + 3600_000).getUTCHours()).padStart(2, "0")}h`, value: 0 }));
  for (const r of reports) {
    const h = Math.floor((now - at(r)) / 3600_000);
    if (h >= 0 && h < 24) hours[23 - h].value++;
  }
  const days = Array.from({ length: 7 }, (_, i) => {
    const ms = now - (6 - i) * 86400_000;
    return { key: dayKey(ms), label: DAY_NAMES[new Date(ms + 3600_000).getUTCDay()], value: 0 };
  });
  for (const r of reports) {
    const d = days.find((x) => x.key === dayKey(at(r)));
    if (d) d.value++;
  }
  const eventDays = days.map((d) => ({ ...d, value: 0 }));
  for (const e of evs ?? []) {
    const d = eventDays.find((x) => x.key === dayKey(Date.parse(e.t_start)));
    if (d) d.value++;
  }

  const byTown = new Map<string, number[]>();
  for (const r of reports) {
    if (r.intensity_mmi == null || !r.quarter_id) continue;
    const q = QUARTER_BY_ID[r.quarter_id];
    if (!q) continue;
    byTown.set(q.town, [...(byTown.get(q.town) ?? []), r.intensity_mmi]);
  }
  const byBand = new Map<string, number[]>();
  for (const r of reports) {
    const band = ELEVATION_BANDS.find((b) => b.id === bandOf(r.elevation_m));
    if (r.intensity_mmi == null || !band) continue;
    byBand.set(band.label, [...(byBand.get(band.label) ?? []), r.intensity_mmi]);
  }
  const avg = (xs: number[]) => Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10;
  return {
    reports_24h: hours,
    reports_7d: days.map(({ label, value }) => ({ label, value })),
    events_week: eventDays.map(({ label, value }) => ({ label, value })),
    intensity_by_area: [...byTown].map(([label, xs]) => ({ label, value: avg(xs), count: xs.length })).sort((a, b) => b.value - a.value).slice(0, 6),
    intensity_by_elevation: ELEVATION_BANDS.filter((b) => byBand.has(b.label)).map((b) => ({ label: b.label, value: avg(byBand.get(b.label)!), count: byBand.get(b.label)!.length })),
  };
}

/** One card per active organisation that has published something or chosen public charts. */
export async function getOrgCards(): Promise<OrgCard[]> {
  await connection();
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 14 * 86400_000).toISOString();
  const [{ data: orgs, error }, { data: verdicts }, { data: posts }] = await Promise.all([
    db.from("organisations").select("id,name,short_name,verified,logo_url,public_charts").eq("suspended", false).order("short_name"),
    db.from("verdicts").select("event_id,verdict,summary,published_at,organisation_id,events(area,t_start)").gte("published_at", since).order("published_at", { ascending: false }),
    db.from("posts").select("organisation_id").gte("published_at", since),
  ]);
  if (error) throw new Error(`Organisations: ${error.message}`);
  return (orgs ?? [])
    .map((o) => ({
      ...org(o),
      logoUrl: o.logo_url,
      charts: ((o.public_charts ?? []) as string[]).filter((c): c is PublicChartId => PUBLIC_CHARTS.some((p) => p.id === c)),
      verdicts: (verdicts ?? [])
        .filter((v) => v.organisation_id === o.id)
        .slice(0, 4)
        .map((v) => {
          const e = v.events as unknown as { area: string | null; t_start: string } | null;
          return { eventId: v.event_id, area: e?.area ?? null, tStart: e?.t_start ?? v.published_at, verdict: v.verdict, summary: v.summary, publishedAt: v.published_at };
        }),
      posts: (posts ?? []).filter((p) => p.organisation_id === o.id).length,
    }))
    .filter((o) => o.verdicts.length || o.posts || o.charts.length)
    .sort((a, b) => Number(b.verified) - Number(a.verified) || b.verdicts.length - a.verdicts.length);
}
