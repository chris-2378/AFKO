import "server-only";
import { connection } from "next/server";
import { ROLE_LABEL, ROLES } from "@/lib/auth/roles";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getPublicCharts } from "./content";

/**
 * Portal dashboard figures. Counts and averages only: no report, person or
 * phone number leaves this module. Pages decide who may see which block.
 */
export type Series = { label: string; value: number }[];

export type Pulse = {
  level: { level: "green" | "yellow" | "red"; areas: string[]; org: string | null; minutesAgo: number } | null;
  pending: number;
  stations: { working: number; total: number; offline: number };
  scopes: { working: number; total: number };
  events7d: { confirmed: number; review: number; hidden: number };
  avgConfidence: number | null;
  reports24h: Series;
  reportsToday: number;
  eventsWeek: Series;
  deliveries7d: { total: number; sent: number; confirmed: number; failed: number; byChannel: Series };
};

export type AdminPulse = {
  orgs: { total: number; verified: number; suspended: number; approvers: number };
  members: { total: number; byRole: Series };
  audit7d: Series;
  auditToday: number;
  actionMix: Series;
  pushPhones: number;
  smsSubscribers: number;
};

const H = 3600_000;
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const wat = (ms: number) => new Date(ms + H); // West Africa Time (UTC+1)

export async function getPulse(): Promise<Pulse> {
  await connection();
  const db = supabaseAdmin();
  const now = Date.now();
  const week = new Date(now - 7 * 24 * H).toISOString();
  const [charts, alert, pending, sensors, events, deliveries] = await Promise.all([
    getPublicCharts(),
    db.from("alerts").select("level,areas,decided_at,organisations:decided_by_org(short_name)").eq("status", "approved").order("decided_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("alerts").select("id", { count: "exact", head: true }).eq("status", "proposed"),
    db.from("sensors").select("kind,status"),
    db.from("events").select("public_status,status,confidence").gte("t_start", week).limit(5000),
    db.from("alert_deliveries").select("channel,status").gte("created_at", week).limit(10000),
  ]);

  const st = (sensors.data ?? []).filter((s) => s.kind === "station");
  const sc = (sensors.data ?? []).filter((s) => s.kind === "seismoscope");
  const working = (s: { status: string }) => s.status === "online" || s.status === "degraded";
  const ev = (events.data ?? []).filter((e) => e.status !== "Merged");
  const shown = ev.filter((e) => e.public_status !== "Hidden");
  const d = deliveries.data ?? [];
  const people = d.filter((x) => x.channel !== "app");
  const channels = ["push", "sms", "relay"] as const;
  const a = alert.data as { level: "green" | "yellow" | "red"; areas: string[] | null; decided_at: string; organisations: { short_name: string } | null } | null;

  return {
    level: a ? { level: a.level, areas: a.areas ?? [], org: a.organisations?.short_name ?? null, minutesAgo: Math.round((now - Date.parse(a.decided_at)) / 60_000) } : null,
    pending: pending.count ?? 0,
    stations: { working: st.filter(working).length, total: st.length, offline: st.filter((s) => s.status === "offline").length },
    scopes: { working: sc.filter(working).length, total: sc.length },
    events7d: {
      confirmed: ev.filter((e) => e.public_status === "Confirmed").length,
      review: ev.filter((e) => e.public_status === "Under review").length,
      hidden: ev.filter((e) => e.public_status === "Hidden").length,
    },
    avgConfidence: shown.length ? Math.round((shown.reduce((s, e) => s + Number(e.confidence ?? 0), 0) / shown.length) * 100) / 100 : null,
    reports24h: charts.reports_24h,
    reportsToday: charts.reports_24h.reduce((s, x) => s + x.value, 0),
    eventsWeek: charts.events_week,
    deliveries7d: {
      total: people.length,
      sent: people.filter((x) => x.status === "sent" || x.status === "delivered" || x.status === "confirmed").length,
      confirmed: people.filter((x) => x.status === "confirmed").length,
      failed: people.filter((x) => x.status === "failed" || x.status === "not_sent").length,
      byChannel: channels.map((c) => ({ label: c === "push" ? "Phone notification" : c === "sms" ? "SMS subscriber" : "Community relay", value: people.filter((x) => x.channel === c).length })),
    },
  };
}

/** What an audit action is, for the activity mix. */
export function actionGroup(action: string) {
  if (action.startsWith("alert.")) return "Alert decisions";
  if (action.startsWith("auth.")) return "Sign-ins";
  if (action.startsWith("member") || action.startsWith("profile") || action.startsWith("super_admin")) return "Members";
  if (action.startsWith("organisation") || action.startsWith("settings")) return "Organisations and settings";
  if (action.startsWith("verdict") || action.startsWith("post") || action.startsWith("rumour") || action.startsWith("news")) return "Verdicts and news";
  if (action.startsWith("sensor") || action.startsWith("seismoscope") || action.startsWith("relay")) return "Sensors and relay";
  if (action.startsWith("simulation")) return "Sensors and relay";
  return "Other";
}

export async function getAdminPulse(): Promise<AdminPulse> {
  await connection();
  const db = supabaseAdmin();
  const now = Date.now();
  const [orgs, profiles, audit, push, subs] = await Promise.all([
    db.from("organisations").select("verified,suspended,can_approve_alerts"),
    db.from("profiles").select("roles"),
    db.from("audit_log").select("action,created_at").gte("created_at", new Date(now - 7 * 24 * H).toISOString()).limit(20000),
    db.from("push_subscriptions").select("endpoint"),
    db.from("sms_subscribers").select("phone_hash").eq("active", true).eq("kind", "subscriber"),
  ]);
  const o = orgs.data ?? [];
  const p = profiles.data ?? [];
  const log = audit.data ?? [];

  const days: Series = [];
  for (let i = 6; i >= 0; i--) {
    const d = wat(now - i * 24 * H);
    const key = d.toISOString().slice(0, 10);
    days.push({ label: i === 0 ? "Today" : DAY_NAMES[d.getUTCDay()], value: log.filter((l) => wat(Date.parse(l.created_at)).toISOString().slice(0, 10) === key).length });
  }
  const mix = new Map<string, number>();
  for (const l of log) mix.set(actionGroup(l.action), (mix.get(actionGroup(l.action)) ?? 0) + 1);

  return {
    orgs: { total: o.length, verified: o.filter((x) => x.verified).length, suspended: o.filter((x) => x.suspended).length, approvers: o.filter((x) => x.can_approve_alerts && !x.suspended).length },
    members: {
      total: p.length,
      byRole: ROLES.map((r) => ({ label: ROLE_LABEL[r], value: p.filter((x) => (x.roles as string[] | null)?.includes(r)).length })).sort((a, b) => b.value - a.value),
    },
    audit7d: days,
    auditToday: days.at(-1)!.value,
    actionMix: [...mix.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    pushPhones: new Set((push.data ?? []).map((x) => x.endpoint)).size,
    smsSubscribers: new Set((subs.data ?? []).map((x) => x.phone_hash)).size,
  };
}
