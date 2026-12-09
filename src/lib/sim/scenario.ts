import "server-only";
import { randomUUID } from "node:crypto";
import { distanceKm } from "@/lib/map/geo";
import { QUARTERS, QUARTER_BY_ID } from "@/lib/map/quarters";
import { elevationAt } from "@/lib/map/elevation";
import type { Evidence, Sensor } from "@/lib/fusion/engine";
import { amplitudeForMagnitude, azimuth, expectedMmi, hypoKm } from "@/lib/fusion/seismology";

/**
 * Simulation scenarios. A plan is what Ndemi (or the built-in generator) decides
 * happened; `synthesise` turns it into realistic evidence from several sources
 * (stations, seismoscopes, web/SMS/USSD/relay reports, phone shake sensors and the
 * organisation's own field observations), using the same physics as the engine.
 */
export const KINDS = ["felt_earthquake", "small_quake_not_felt", "felt_without_instruments", "prank_burst", "instrument_noise"] as const;
export type Kind = (typeof KINDS)[number];
export const CHANNELS = ["web", "sms", "ussd", "relay", "shake"] as const;
export type Channel = (typeof CHANNELS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  felt_earthquake: "Felt earthquake",
  small_quake_not_felt: "Small earthquake, not felt",
  felt_without_instruments: "People feel shaking, instruments quiet",
  prank_burst: "Burst of false reports",
  instrument_noise: "One instrument glitch",
};

export type Plan = {
  title: string;
  story: string;
  kind: Kind;
  near_quarter: string;
  offset_km: number;
  direction_deg: number;
  magnitude: number;
  depth_km: number;
  stations_offline: string[];
  seismoscopes_disagree: string[];
  reports: { quarter_id: string; count: number; channel: Channel }[];
  org_observations: { quarter_id: string; text: string; mmi: number }[];
  expected_outcome: string;
};

export type OrgInfo = { id: string; short_name: string; name: string; kind: string; about: string | null };
export type PastRun = { kind: string; near_quarter: string; magnitude: number; status: string; confidence: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.866;

/** Makes any plan (from Ndemi or not) safe and within Fako. */
export function cleanPlan(raw: Partial<Plan> & Record<string, unknown>, sensors: Sensor[]): Plan {
  const qids = new Set(QUARTERS.map((q) => q.id));
  const stationCodes = new Set(sensors.filter((s) => s.kind === "station").map((s) => s.code));
  const scopeCodes = new Set(sensors.filter((s) => s.kind === "seismoscope").map((s) => s.code));
  const kind = (KINDS as readonly string[]).includes(String(raw.kind)) ? (raw.kind as Kind) : "felt_earthquake";
  const near = qids.has(String(raw.near_quarter)) ? String(raw.near_quarter) : "buea-town";
  let total = 0;
  const reports = (Array.isArray(raw.reports) ? raw.reports : [])
    .map((r) => ({
      quarter_id: String(r?.quarter_id ?? ""),
      count: Math.round(clamp(num(r?.count, 0), 0, 40)),
      channel: ((CHANNELS as readonly string[]).includes(String(r?.channel)) ? r.channel : "web") as Channel,
    }))
    .filter((r) => qids.has(r.quarter_id) && r.count > 0)
    .filter((r) => (total += r.count) <= 160)
    .slice(0, 20);
  return {
    title: String(raw.title ?? KIND_LABEL[kind]).slice(0, 100),
    story: String(raw.story ?? "").slice(0, 600),
    kind,
    near_quarter: near,
    offset_km: clamp(num(raw.offset_km, 2), 0, 15),
    direction_deg: ((num(raw.direction_deg, 0) % 360) + 360) % 360,
    magnitude: Math.round(clamp(num(raw.magnitude, 2.5), 0.5, 5.5) * 10) / 10,
    depth_km: clamp(num(raw.depth_km, 5), 1, 20),
    stations_offline: [...new Set((Array.isArray(raw.stations_offline) ? raw.stations_offline : []).map(String))].filter((c) => stationCodes.has(c)),
    seismoscopes_disagree: [...new Set((Array.isArray(raw.seismoscopes_disagree) ? raw.seismoscopes_disagree : []).map(String))].filter((c) => scopeCodes.has(c)),
    reports,
    org_observations: (Array.isArray(raw.org_observations) ? raw.org_observations : [])
      .map((o) => ({ quarter_id: String(o?.quarter_id ?? ""), text: String(o?.text ?? "").slice(0, 200), mmi: Math.round(clamp(num(o?.mmi, 3), 1, 10) * 10) / 10 }))
      .filter((o) => qids.has(o.quarter_id))
      .slice(0, 6),
    expected_outcome: String(raw.expected_outcome ?? "").slice(0, 300),
  };
}

/** Built-in generator, used when Ndemi is off: a different kind of scenario from the last runs. */
export function builtInPlan(org: OrgInfo, sensors: Sensor[], history: PastRun[]): Plan {
  const recent = history.slice(0, 2).map((h) => h.kind);
  const weights: [Kind, number][] = [
    ["felt_earthquake", 5],
    ["small_quake_not_felt", 2],
    ["felt_without_instruments", 2],
    ["prank_burst", 2],
    ["instrument_noise", 1],
  ];
  const pool = weights.filter(([k]) => !recent.includes(k));
  let x = Math.random() * pool.reduce((a, [, w]) => a + w, 0);
  const kind = pool.find(([, w]) => (x -= w) < 0)?.[0] ?? "felt_earthquake";
  const usedQuarters = new Set(history.slice(0, 3).map((h) => h.near_quarter));
  const choices = QUARTERS.filter((q) => !usedQuarters.has(q.id));
  const q = choices[Math.floor(Math.random() * choices.length)] ?? QUARTERS[0];
  const near = QUARTERS.map((o) => ({ o, d: distanceKm(q.lat, q.lon, o.lat, o.lon) })).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => x.o);
  const stations = sensors.filter((s) => s.kind === "station" && s.status !== "offline");
  const channels: Channel[] = ["web", "sms", "ussd", "relay", "shake"];
  const magnitude = kind === "felt_earthquake" ? 2.2 + Math.random() * 2 : kind === "small_quake_not_felt" ? 0.8 + Math.random() * 0.8 : 2 + Math.random();
  const reports =
    kind === "small_quake_not_felt" || kind === "instrument_noise"
      ? []
      : kind === "prank_burst"
        ? [{ quarter_id: q.id, count: 14 + Math.floor(Math.random() * 10), channel: "web" as Channel }]
        : near.map((o, i) => ({ quarter_id: o.id, count: Math.max(1, Math.round((12 - i * 2) * (0.6 + Math.random() * 0.8))), channel: channels[(i + Math.floor(Math.random() * 5)) % 5] }));
  const field = org.short_name.replace(/\(.*\)/, "").trim();
  return cleanPlan(
    {
      title: `${KIND_LABEL[kind]} near ${q.name}`,
      story: `Built-in scenario for ${field}: ${KIND_LABEL[kind].toLowerCase()} near ${q.name}, ${q.town}.`,
      kind,
      near_quarter: q.id,
      offset_km: Math.random() * 4,
      direction_deg: Math.random() * 360,
      magnitude,
      depth_km: 3 + Math.random() * 6,
      stations_offline: Math.random() < 0.4 && stations.length > 3 ? [stations[Math.floor(Math.random() * stations.length)].code] : [],
      seismoscopes_disagree: [],
      reports,
      org_observations:
        kind === "felt_earthquake" || kind === "felt_without_instruments"
          ? [{ quarter_id: q.id, text: `${field} team on the ground reports shaking felt by many people.`, mmi: 3.5 + Math.random() * 1.5 }]
          : [],
      expected_outcome: "",
    },
    sensors,
  );
}

/** Turns a plan into evidence the engine can score. Times end just before `now`. */
export function synthesise(plan: Plan, sensors: Sensor[], now = Date.now()) {
  const MIN = 60_000;
  const origin = now - 25 * MIN;
  const q0 = QUARTER_BY_ID[plan.near_quarter] ?? QUARTERS[0];
  const rad = (plan.direction_deg * Math.PI) / 180;
  const lat = q0.lat + (plan.offset_km / 111) * Math.cos(rad);
  const lon = q0.lon + (plan.offset_km / (111 * Math.cos((q0.lat * Math.PI) / 180))) * Math.sin(rad);
  const ml = plan.magnitude;
  const instrumentsSeeIt = plan.kind === "felt_earthquake" || plan.kind === "small_quake_not_felt";

  // the network as it is, plus the stations this scenario takes down
  const net: Sensor[] = sensors.map((s) =>
    plan.stations_offline.includes(s.code) ? { ...s, status: "offline", lastDataAt: now - 3 * 60 * MIN } : s,
  );
  const working = (s: Sensor) => s.status === "online" || s.status === "degraded";
  const ev: Evidence[] = [];
  const base = (e: Partial<Evidence> & Pick<Evidence, "source" | "tEarliest" | "tLatest">): Evidence => ({
    id: randomUUID(),
    sensorId: null,
    sourceRef: null,
    lat: null,
    lon: null,
    uncertaintyM: null,
    quarterId: null,
    mmi: null,
    measurement: {},
    trust: 1,
    reporterHash: null,
    receivedAt: now,
    previousEventId: null,
    ...e,
  });

  // stations: P picks from every working station (or one glitch)
  const stations = net.filter((s) => s.kind === "station" && working(s));
  const picking = instrumentsSeeIt ? stations : plan.kind === "instrument_noise" ? stations.slice(0, 1) : [];
  for (const s of picking) {
    const h = hypoKm(distanceKm(lat, lon, s.lat, s.lon), plan.depth_km);
    const t = origin + (h / 6 + gauss() * 0.08) * 1000;
    const amp = plan.kind === "instrument_noise" ? 0.4 + Math.random() : amplitudeForMagnitude(ml + gauss() * 0.1, h);
    ev.push(base({ source: "station", sensorId: s.id, lat: s.lat, lon: s.lon, tEarliest: t, tLatest: t, measurement: { phase: "P", amplitude_um: Math.round(amp * 100) / 100, frequency_hz: 5 }, trust: 1 }));
  }

  // seismoscopes: a peak that grows with the felt intensity, swinging along the line to the source
  for (const s of net.filter((x) => x.kind === "seismoscope" && working(x) && !/^TEST-/.test(x.code))) {
    const d = hypoKm(distanceKm(lat, lon, s.lat, s.lon), plan.depth_km);
    const mmi = plan.kind === "prank_burst" || plan.kind === "instrument_noise" ? 1 : expectedMmi(ml, d);
    const peak = plan.kind === "prank_burst" || plan.kind === "instrument_noise" ? 0.1 : clamp(0.25 * 2 ** (mmi - 2) + gauss() * 0.1, 0, 25);
    const disagree = plan.seismoscopes_disagree.includes(s.code);
    const back = azimuth(s.lat, s.lon, lat, lon);
    const dir = (((Math.round(disagree ? back + 90 : back + gauss() * 10 + (Math.random() < 0.5 ? 180 : 0)) % 360) + 360) % 360);
    ev.push(base({ source: "seismoscope", sensorId: s.id, lat: s.lat, lon: s.lon, tEarliest: origin - 2 * 60 * MIN, tLatest: origin + 20 * MIN, measurement: { peak_mm: Math.round(peak * 100) / 100, direction_deg: dir }, trust: 1 }));
  }

  // people: reports per quarter and channel, intensity falling with distance (or not, for a prank)
  const counts: Record<string, number> = {};
  const person = (quarterId: string, channel: string, mmiOverride: number | null, trust: number, note?: string) => {
    const q = QUARTER_BY_ID[quarterId];
    const r = (Math.random() * q.radiusM) / 111_000;
    const a = Math.random() * 2 * Math.PI;
    const plat = q.lat + r * Math.cos(a);
    const plon = q.lon + r * Math.sin(a);
    const physical = expectedMmi(ml, hypoKm(distanceKm(lat, lon, plat, plon), plan.depth_km));
    const mmi = Math.round(clamp(mmiOverride ?? (plan.kind === "prank_burst" ? 6 + Math.random() * 1.5 : physical + gauss() * 0.45), 1, 10) * 10) / 10;
    const t = plan.kind === "prank_burst" ? origin + Math.random() * 4 * MIN : origin + Math.random() * 8 * MIN;
    counts[channel] = (counts[channel] ?? 0) + 1;
    if (channel === "shake") {
      ev.push(base({ source: "phone_shake", lat: q.lat, lon: q.lon, quarterId, uncertaintyM: q.radiusM, tEarliest: t, tLatest: t + 5000, mmi, measurement: { peak_ms2: 0.3, duration_s: 4, confidence: 0.8 }, trust: 0.8, reporterHash: `sim-${randomUUID()}` }));
      return;
    }
    ev.push(
      base({
        source: "report",
        lat: Math.round(plat * 1e5) / 1e5,
        lon: Math.round(plon * 1e5) / 1e5,
        elevationM: elevationAt(plat, plon),
        uncertaintyM: channel === "web" ? 50 : q.radiusM,
        quarterId,
        tEarliest: t - 60_000,
        tLatest: t + 60_000,
        mmi,
        measurement: { type: "shaking", channel, ...(note ? { note } : {}) },
        trust,
        reporterHash: plan.kind === "prank_burst" ? `sim-prank-${Math.floor(Math.random() * 3)}` : `sim-${randomUUID()}`,
      }),
    );
  };
  for (const r of plan.reports) for (let i = 0; i < r.count; i++) person(r.quarter_id, r.channel, null, 1);
  // the organisation's own field team: trusted observers
  for (const o of plan.org_observations) person(o.quarter_id, "field team", o.mmi, 2, o.text);

  const summary = {
    stations: { picked: picking.length, working: stations.length, takenOffline: plan.stations_offline },
    seismoscopes: ev.filter((e) => e.source === "seismoscope").length,
    reportsByChannel: counts,
    totalEvidence: ev.length,
    truth: { lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000, magnitude: ml, depthKm: plan.depth_km },
  };
  return { evidence: ev, sensors: net, summary };
}
