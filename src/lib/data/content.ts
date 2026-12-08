import "server-only";
import { connection } from "next/server";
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
