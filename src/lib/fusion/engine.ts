/**
 * AFKO fusion engine (pure: no database). Given evidence and sensors it
 * returns events. Rules and their SRS IDs:
 *
 *  FR-FUS-01  group evidence by overlapping time windows within the zone radius
 *  FR-FUS-02  locate from ≥3 P picks (grid search) …
 *  FR-FUS-03  … with an uncertainty oval
 *  FR-FUS-04  fallback: weighted centre of strongest seismoscopes + reports, "Lower precision"
 *  FR-FUS-05  indicative magnitude from station amplitudes
 *  FR-FUS-06  expected intensity per report; flag reports far from the event
 *  FR-FUS-07  felt intensity summarised by elevation band
 *  FR-FUS-08  confidence C = 0.5 S + 0.2 K + 0.3 P with breakdown (SRS 5.3)
 *  FR-FUS-10  late evidence accepted within per-source windows
 *  FR-FUS-11  offline sensors listed with the effect on confidence
 *  FR-FUS-13  earthquake vs noise
 *  FR-FIL-03  cap on reports counted from one quarter per 10 minutes
 *  FR-FIL-04  reporter trust weights (SRS 5.4)
 *  FR-FIL-05  burst whose intensity does not fall with distance → suspected prank
 *  FR-FIL-06  single-station trigger alone → noise
 *  FR-FIL-07  reports alone never propose an alert
 *  FR-FIL-08  status by SRS 5.5;  FR-ALR-01 proposed level by SRS 5.6
 */
import { distanceKm } from "@/lib/map/geo";
import { bandOf, ELEVATION_BANDS } from "@/lib/map/elevation";
import { nearestQuarter, QUARTER_BY_ID } from "@/lib/map/quarters";
import type { FusionConfig } from "./config";
import { azimuth, compass, expectedMmi, gridLocate, hypoKm, localMagnitude, magnitudeFromReports, type Location, type Pick } from "./seismology";

export type Evidence = {
  id: string;
  source: "station" | "seismoscope" | "report" | "phone_shake" | "fire";
  sensorId: string | null;
  sourceRef: string | null;
  lat: number | null;
  lon: number | null;
  uncertaintyM: number | null;
  elevationM?: number | null;
  quarterId: string | null;
  tEarliest: number; // ms
  tLatest: number; // ms
  mmi: number | null;
  measurement: Record<string, unknown>;
  trust: number;
  reporterHash: string | null;
  receivedAt: number; // ms
  previousEventId: string | null;
};

export type Sensor = {
  id: string;
  kind: "station" | "seismoscope";
  code: string;
  name: string;
  lat: number;
  lon: number;
  status: "online" | "degraded" | "offline" | "maintenance";
  lastDataAt: number | null; // ms
};

export type InternalStatus =
  | "Confirmed felt event"
  | "Detected, not felt"
  | "Unverified felt report, seismoscope supported"
  | "Unverified felt report: readings requested"
  | "Unverified: instruments only"
  | "Suspected prank: held"
  | "Noise";

export type FusedEvent = {
  key: string; // stable within one run
  memberIds: string[];
  previousEventIds: string[];
  tStart: number;
  tEnd: number;
  lat: number | null;
  lon: number | null;
  semiMajorKm: number | null;
  semiMinorKm: number | null;
  bearingDeg: number | null;
  precision: "preliminary" | "lower" | null;
  fitErrorS: number | null;
  magnitude: number | null;
  maxMmi: number | null;
  area: string;
  status: InternalStatus;
  publicStatus: "Confirmed" | "Under review" | "Not confirmed" | "Hidden";
  confidence: number;
  breakdown: Record<string, unknown>;
  offlineSensors: { code: string; name: string; sinceMs: number | null }[];
  proposedLevel: "green" | "yellow" | "red" | null;
  evidenceQuality: Record<string, { quality: "ok" | "low"; reason: string | null }>;
};

const MIN = 60_000;
const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 <= b1 && b0 <= a1;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
};
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0;
};

type Group = {
  picks: Evidence[]; // P picks, one per station
  others: Evidence[];
  loc: Location | null;
};

export function fuse(input: Evidence[], sensors: Sensor[], cfg: FusionConfig): FusedEvent[] {
  // fire alerts (FR-ING-13 stub) are stored and mapped, but are not shaking evidence
  const all = input.filter((e) => e.source !== "fire");
  const sensorById = new Map(sensors.map((s) => [s.id, s]));
  const stationOf = (e: Evidence) => (e.sensorId ? sensorById.get(e.sensorId) : undefined);

  // ---------- 1. station triggers: P picks within pickWindowS of the first ----------
  const pPicks = all
    .filter((e) => e.source === "station" && (e.measurement.phase ?? "P") === "P" && stationOf(e))
    .sort((a, b) => a.tEarliest - b.tEarliest);
  const cores: Group[] = [];
  for (const p of pPicks) {
    const core = cores.at(-1);
    if (core && p.tEarliest - core.picks[0].tEarliest <= cfg.pickWindowS * 1000) {
      if (!core.picks.some((q) => q.sensorId === p.sensorId)) core.picks.push(p);
      else core.others.push(p); // a second pick from the same station: keep as evidence only
    } else {
      cores.push({ picks: [p], others: [], loc: null });
    }
  }
  for (const c of cores) {
    const ps: Pick[] = c.picks.map((p) => {
      const s = stationOf(p)!;
      return { code: s.code, lat: s.lat, lon: s.lon, t: p.tEarliest };
    });
    c.loc = gridLocate(ps, cfg); // ≥3 stations, else null
  }

  const coreTime = (c: Group) => c.loc?.originMs ?? c.picks[0].tEarliest - 3000;
  // not located (1–2 stations): the source is nearest the station that triggered first
  const coreCentre = (c: Group) => (c.loc ? { lat: c.loc.lat, lon: c.loc.lon } : { lat: stationOf(c.picks[0])!.lat, lon: stationOf(c.picks[0])!.lon });
  // indicative magnitude of located triggers, to judge which one shook an instrument most
  const coreMag = new Map<Group, number>();
  for (const c of cores) {
    if (!c.loc) continue;
    const mls = c.picks
      .map((p) => {
        const s = stationOf(p)!;
        const a = Number(p.measurement.amplitude_um ?? 0);
        return a > 0 ? localMagnitude(a, hypoKm(distanceKm(c.loc!.lat, c.loc!.lon, s.lat, s.lon), cfg.depthKm)) : null;
      })
      .filter((m): m is number => m != null);
    if (mls.length) coreMag.set(c, median(mls));
  }
  const lateOk = (e: Evidence, eventMs: number) => {
    const h = e.source === "station" ? cfg.lateWindowH.station : e.source === "seismoscope" ? cfg.lateWindowH.seismoscope : cfg.lateWindowH.report;
    return e.receivedAt - eventMs <= h * 3_600_000;
  };

  // ---------- 2. attach other evidence to station triggers ----------
  const rest = all.filter((e) => !(e.source === "station" && pPicks.includes(e)));
  const unattached: Evidence[] = [];
  for (const e of rest) {
    let bestCore: Group | null = null;
    let bestDt = Infinity;
    for (const c of cores) {
      const t0 = coreTime(c);
      if (!overlaps(e.tEarliest, e.tLatest, t0 - MIN, t0 + 2 * MIN)) continue;
      if (!lateOk(e, t0)) continue;
      let km = 0;
      if (e.lat != null && e.lon != null) {
        const ctr = coreCentre(c);
        km = distanceKm(e.lat, e.lon, ctr.lat, ctr.lon);
        if (km > cfg.zoneRadiusKm) continue;
      }
      // inside the evidence window counts as 0 minutes away; then prefer the nearest place.
      // A seismoscope window can hold several events: prefer the one expected to shake it most.
      const gapMin = Math.max(0, e.tEarliest - t0, t0 - e.tLatest) / MIN;
      const mag = coreMag.get(c);
      const rank =
        e.source === "seismoscope" && mag != null && c.loc
          ? gapMin * 10 - expectedMmi(mag, hypoKm(km, cfg.depthKm))
          : e.source === "seismoscope"
            ? gapMin * 10 + km / 5
            : gapMin + km;
      if (rank < bestDt) {
        bestDt = rank;
        bestCore = c;
      }
    }
    if (bestCore) bestCore.others.push(e);
    else unattached.push(e);
  }

  // ---------- 3. felt-only groups from the rest (reports, seismoscopes, phone shakes) ----------
  const feltGroups: Group[] = [];
  const located = unattached
    .filter((e) => e.lat != null && e.lon != null && e.source !== "station")
    .filter((e) => e.source !== "seismoscope" || Number(e.measurement.peak_mm ?? 0) >= cfg.seismoscopeAgreeMm)
    .sort((a, b) => a.tEarliest - b.tEarliest);
  for (const e of located) {
    const g = feltGroups.find((g) => {
      const t0 = Math.min(...g.others.map((x) => x.tEarliest));
      const t1 = Math.max(...g.others.map((x) => x.tLatest));
      if (!overlaps(e.tEarliest, e.tLatest, t0, t1)) return false;
      const lat = g.others.reduce((a, x) => a + x.lat!, 0) / g.others.length;
      const lon = g.others.reduce((a, x) => a + x.lon!, 0) / g.others.length;
      return distanceKm(e.lat!, e.lon!, lat, lon) <= cfg.zoneRadiusKm;
    });
    if (g) g.others.push(e);
    else feltGroups.push({ picks: [], others: [e], loc: null });
  }
  // reports with no location join the time-overlapping group closest in time (no spread credit)
  for (const e of unattached.filter((x) => x.lat == null && x.source === "report")) {
    const all = [...cores, ...feltGroups];
    const g = all.find((g) => {
      const members = [...g.picks, ...g.others];
      return overlaps(e.tEarliest, e.tLatest, Math.min(...members.map((m) => m.tEarliest)), Math.max(...members.map((m) => m.tLatest)));
    });
    g?.others.push(e);
  }

  // ---------- 4. score every group ----------
  return [...cores, ...feltGroups].map((g, i) => score(g, i, sensors, stationOf, cfg));
}

function score(g: Group, index: number, sensors: Sensor[], stationOf: (e: Evidence) => Sensor | undefined, cfg: FusionConfig): FusedEvent {
  const members = [...g.picks, ...g.others];
  const reports = g.others.filter((e) => e.source === "report" || e.source === "phone_shake");
  const scopes = g.others.filter((e) => e.source === "seismoscope");
  const tStart = Math.min(...members.map((m) => (m.source === "station" ? m.tEarliest : Math.max(m.tEarliest, m.tLatest - 15 * MIN))));
  const eventMs = g.loc?.originMs ?? (g.picks.length ? g.picks[0].tEarliest - 3000 : median(reports.map((r) => (r.tEarliest + r.tLatest) / 2)) || tStart);
  const tEnd = Math.max(eventMs, ...g.picks.map((p) => p.tLatest));

  // ----- stations: S (SRS 5.3) and offline sensors (FR-FUS-11) -----
  const stations = sensors.filter((s) => s.kind === "station");
  const triggeredIds = new Set(g.picks.map((p) => p.sensorId));
  const working = stations.filter(
    (s) => triggeredIds.has(s.id) || (s.status !== "offline" && s.status !== "maintenance" && s.lastDataAt != null && s.lastDataAt >= eventMs - 30 * MIN),
  );
  const offline = stations.filter((s) => !working.includes(s));
  const triggered = g.picks.length;
  const S = triggered >= 2 && working.length ? triggered / working.length : 0;

  // ----- location: grid fit, or the fallback weighted centre (FR-FUS-04) -----
  let lat: number | null = g.loc?.lat ?? null;
  let lon: number | null = g.loc?.lon ?? null;
  let semiMajor = g.loc?.semiMajorKm ?? null;
  let semiMinor = g.loc?.semiMinorKm ?? null;
  let bearing = g.loc?.bearingDeg ?? null;
  let precision: FusedEvent["precision"] = g.loc ? "preliminary" : null;
  if (!g.loc) {
    const weighted = [
      ...scopes.filter((s) => s.lat != null).map((s) => ({ lat: s.lat!, lon: s.lon!, w: Number(s.measurement.peak_mm ?? 0) })),
      ...reports.filter((r) => r.lat != null && r.mmi != null).map((r) => ({ lat: r.lat!, lon: r.lon!, w: (r.mmi as number) * r.trust })),
    ].filter((x) => x.w > 0);
    if (weighted.length) {
      const cut = median(weighted.map((x) => x.w));
      const strong = weighted.filter((x) => x.w >= cut);
      const W = strong.reduce((a, x) => a + x.w, 0);
      lat = strong.reduce((a, x) => a + x.lat * x.w, 0) / W;
      lon = strong.reduce((a, x) => a + x.lon * x.w, 0) / W;
      const spreadKm = Math.sqrt(strong.reduce((a, x) => a + distanceKm(lat!, lon!, x.lat, x.lon) ** 2 * x.w, 0) / W);
      semiMajor = semiMinor = Math.max(4, 2 * spreadKm + 2);
      bearing = 0;
      precision = "lower";
    } else if (g.picks.length) {
      const ss = g.picks.map((p) => stationOf(p)!);
      lat = ss.reduce((a, s) => a + s.lat, 0) / ss.length;
      lon = ss.reduce((a, s) => a + s.lon, 0) / ss.length;
      semiMajor = semiMinor = cfg.zoneRadiusKm / 2;
      bearing = 0;
      precision = "lower";
    }
  }

  // ----- magnitude (FR-FUS-05, indicative) -----
  let magnitude: number | null = null;
  if (g.loc) {
    const mls = g.picks
      .map((p) => {
        const s = stationOf(p)!;
        const a = Number(p.measurement.amplitude_um ?? 0);
        return a > 0 ? localMagnitude(a, hypoKm(distanceKm(g.loc!.lat, g.loc!.lon, s.lat, s.lon), cfg.depthKm)) : null;
      })
      .filter((m): m is number => m != null);
    if (mls.length) magnitude = median(mls);
  }

  // ----- people: P with trust, area cap, spread and consistency -----
  const quality: FusedEvent["evidenceQuality"] = {};
  const quarterOf = (r: Evidence) => r.quarterId ?? (r.lat != null ? nearestQuarter(r.lat, r.lon!).id : null);
  const capCount = new Map<string, number>();
  const counted: Evidence[] = [];
  for (const r of [...reports].sort((a, b) => a.tEarliest - b.tEarliest)) {
    const q = quarterOf(r) ?? "unknown";
    const bucket = `${q}:${Math.floor(r.tEarliest / (10 * MIN))}`;
    const n = (capCount.get(bucket) ?? 0) + 1;
    capCount.set(bucket, n);
    if (n > cfg.areaCapPer10Min) quality[r.id] = { quality: "low", reason: "area cap: too many reports from one quarter in 10 minutes" };
    else counted.push(r);
  }
  const felt = counted.filter((r) => r.mmi != null && r.lat != null);
  const magForConsistency =
    magnitude ??
    (lat != null && felt.length
      ? magnitudeFromReports(felt.map((r) => ({ mmi: r.mmi!, hypKm: hypoKm(distanceKm(lat!, lon!, r.lat!, r.lon!), cfg.depthKm) })))
      : null);
  let consistent = 0;
  const dists: number[] = [];
  const mmis: number[] = [];
  for (const r of felt) {
    const d = hypoKm(distanceKm(lat!, lon!, r.lat!, r.lon!), cfg.depthKm);
    dists.push(d);
    mmis.push(r.mmi!);
    const exp = magForConsistency != null ? expectedMmi(magForConsistency, d) : r.mmi!;
    if (Math.abs(r.mmi! - exp) <= 1.5) consistent++;
    else if (exp < 2.5 && r.mmi! >= 3.5) quality[r.id] = { quality: "low", reason: `far from event: expected intensity ${exp.toFixed(1)}` };
  }
  // FR-FUS-07: how strongly it was felt at each height on the mountain
  const elevationBands = ELEVATION_BANDS.map((b) => {
    const inBand = felt.filter((r) => bandOf(r.elevationM ?? null) === b.id && !quality[r.id]);
    const m = inBand.map((r) => r.mmi!);
    return {
      id: b.id,
      label: b.label,
      reports: inBand.length,
      meanMmi: m.length ? Math.round((m.reduce((a, x) => a + x, 0) / m.length) * 10) / 10 : null,
      maxMmi: m.length ? Math.max(...m) : null,
    };
  }).filter((b) => b.reports > 0);
  const consistency = felt.length ? consistent / felt.length : counted.length ? 0.5 : 0;
  const quarters = new Set(counted.map(quarterOf).filter(Boolean));
  const spread = quarters.size >= 2 ? 1 : 0.5;
  const trustSum = counted.reduce((a, r) => a + r.trust, 0);
  const P = counted.length ? Math.min(1, trustSum / 10) * spread * consistency : 0;

  // FR-FIL-05: does intensity fall with distance? (needs a range of distances)
  let fallsWithDistance: boolean | null = null;
  if (felt.length >= 5 && Math.max(...dists) - Math.min(...dists) >= 3) {
    const lx = dists.map((d) => Math.log10(d));
    const mx = lx.reduce((a, b) => a + b, 0) / lx.length;
    const my = mmis.reduce((a, b) => a + b, 0) / mmis.length;
    const slope = lx.reduce((a, x, i) => a + (x - mx) * (mmis[i] - my), 0) / Math.max(1e-9, lx.reduce((a, x) => a + (x - mx) ** 2, 0));
    fallsWithDistance = slope < -0.5;
  }

  // ----- seismoscopes: K -----
  const withReading = scopes.filter((s) => s.measurement.peak_mm != null);
  const agrees = (s: Evidence) => {
    const peak = Number(s.measurement.peak_mm ?? 0);
    if (peak < cfg.seismoscopeAgreeMm) return false;
    const dir = s.measurement.direction_deg;
    if (lat == null || s.lat == null || typeof dir !== "number" || !g.loc) return true;
    // close to the source, a small location error swings the expected direction a lot: peak only
    if (distanceKm(s.lat, s.lon!, lat, lon!) < Math.max(3, 1.5 * g.loc.semiMajorKm)) return true;
    const back = azimuth(s.lat, s.lon!, lat, lon!);
    const diff = Math.abs(((dir - back + 540) % 360) - 180); // 0..180
    return Math.min(diff, 180 - diff) <= 45; // motion along the line to the source
  };
  const agreeing = withReading.filter(agrees);
  const K = withReading.length ? agreeing.length / withReading.length : 0;

  // ----- confidence (SRS 5.3) -----
  const confidence = Math.round((0.5 * S + 0.2 * K + 0.3 * P) * 100) / 100;

  // ----- status (SRS 5.5) -----
  const consistentPeople = counted.length > 0 && consistency >= 0.6 && fallsWithDistance !== false;
  let status: InternalStatus;
  if (triggered >= 2) status = consistentPeople ? "Confirmed felt event" : "Detected, not felt";
  else if (agreeing.length >= 1 && consistentPeople) status = "Unverified felt report, seismoscope supported";
  else if (agreeing.length === 0 && consistentPeople && trustSum >= 10 && quarters.size >= 2) status = "Unverified felt report: readings requested";
  else if (counted.length > 0) status = "Suspected prank: held";
  else if (triggered === 1 && agreeing.length === 0) status = "Noise";
  else status = "Unverified: instruments only";

  if (status === "Suspected prank: held") for (const r of counted) quality[r.id] ??= { quality: "low", reason: "held: suspected prank burst" };

  const publicStatus: FusedEvent["publicStatus"] =
    status === "Noise" || status === "Suspected prank: held" || status === "Unverified: instruments only"
      ? "Hidden"
      : status === "Confirmed felt event" || status === "Detected, not felt"
        ? "Confirmed"
        : "Under review";

  // ----- felt intensity and proposed level (SRS 5.6; reports alone never, FR-FIL-07) -----
  const consistentMmis = felt.filter((r) => !quality[r.id]).map((r) => r.mmi!);
  const maxMmi = consistentMmis.length ? Math.round(quantile(consistentMmis, 0.9) * 10) / 10 : null;
  let proposedLevel: FusedEvent["proposedLevel"] = null;
  if (status === "Confirmed felt event") proposedLevel = maxMmi == null || maxMmi < 3.5 ? "green" : maxMmi < 5.5 ? "yellow" : "red";

  // ----- area name -----
  let area = "Fako";
  if (lat != null) {
    const q = nearestQuarter(lat, lon!);
    const d = distanceKm(lat, lon!, q.lat, q.lon);
    area = d < 2 ? `${q.name}, ${q.town}` : `${Math.round(d)} km ${compass(azimuth(q.lat, q.lon, lat, lon!))} of ${q.name}`;
  }

  const prevIds = [...new Set(members.map((m) => m.previousEventId).filter((x): x is string => !!x))];

  return {
    key: `g${index}`,
    memberIds: members.map((m) => m.id),
    previousEventIds: prevIds,
    tStart,
    tEnd,
    lat,
    lon,
    semiMajorKm: semiMajor,
    semiMinorKm: semiMinor,
    bearingDeg: bearing,
    precision,
    fitErrorS: g.loc ? Math.round(g.loc.rmsS * 1000) / 1000 : null,
    magnitude: magnitude != null ? Math.round(magnitude * 10) / 10 : null,
    maxMmi,
    area,
    status,
    publicStatus,
    confidence,
    breakdown: {
      S: Math.round(S * 100) / 100,
      K: Math.round(K * 100) / 100,
      P: Math.round(P * 100) / 100,
      stationsTriggered: triggered,
      stationsWorking: working.length,
      seismoscopesAgree: agreeing.length,
      seismoscopesWithReading: withReading.length,
      reportsCounted: counted.length,
      reportsTotal: reports.length,
      quarters: quarters.size,
      trustSum: Math.round(trustSum * 10) / 10,
      spread,
      consistency: Math.round(consistency * 100) / 100,
      fallsWithDistance,
      triggeredCodes: g.picks.map((p) => p.sourceRef),
      scopeReadings: withReading.map((s) => ({
        code: s.sourceRef,
        peakMm: Number(s.measurement.peak_mm),
        directionDeg: typeof s.measurement.direction_deg === "number" ? s.measurement.direction_deg : null,
        agrees: agreeing.includes(s),
        readAtMs: s.tLatest,
      })),
      residuals: g.loc?.residuals.map((r) => ({ code: r.code, residualS: Math.round(r.residualS * 100) / 100 })) ?? [],
      originMs: g.loc?.originMs ?? null,
      elevationBands,
      quarterCounts: Object.fromEntries([...quarters].map((q) => [q, counted.filter((r) => quarterOf(r) === q).length])),
      quarterNames: Object.fromEntries([...quarters].map((q) => [q, QUARTER_BY_ID[q as string]?.name ?? q])),
    },
    offlineSensors: offline.map((s) => ({ code: s.code, name: s.name, sinceMs: s.lastDataAt })),
    proposedLevel,
    evidenceQuality: quality,
  };
}
