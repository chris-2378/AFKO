#!/usr/bin/env node
/**
 * AFKO scenario simulator (SRS section 8). Sends sensors, station picks,
 * seismoscope readings and reports through the ingestion API, exactly as a
 * real feed would (FR-ING-02).
 *
 *   npm run sim                 sensors + scenarios 1, 2 and 3
 *   npm run sim -- 1            one scenario (1, 2, 3, 4 or 6)
 *   npm run sim -- history      a week of background events (baseline, charts)
 *   npm run sim -- reset        preview what reset would remove (changes nothing)
 *   npm run sim -- reset --yes  remove simulator evidence, its events and unapproved alerts
 *   npm run sim -- 1 --url https://afko.vercel.app
 *
 * The scripted scenarios assert their SRS pass conditions and exit non-zero on failure.
 * Scenario 5 (approval, SMS alert, verdict, rumour) is done by people in the portal.
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const args = process.argv.slice(2);
const urlArg = args.indexOf("--url");
const BASE = (urlArg >= 0 ? args[urlArg + 1] : process.env.AFKO_URL || "http://localhost:3000").replace(/\/$/, "");
const KEY = env.INGEST_API_KEY;
if (!KEY) throw new Error("INGEST_API_KEY missing from .env.local");

// ---------- geometry and physics (same formulas as src/lib/fusion/seismology.ts) ----------
const R = 6371;
const rad = (d) => (d * Math.PI) / 180;
function distanceKm(a, b, c, d) {
  const x = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const hypo = (km) => Math.sqrt(km * km + 25); // 5 km depth
const travelS = (km) => hypo(km) / 6; // 6 km/s
const amplitudeUm = (ml, h) => 10 ** (ml - 1.11 * Math.log10(h) - 0.00189 * h + 2.09) / 2.08;
const expectedMmi = (ml, h) => Math.min(12, Math.max(1, 3 + 1.5 * ml - 3 * Math.log10(Math.max(1, h))));
const azimuth = (lat1, lon1, lat2, lon2) => ((Math.atan2((lon2 - lon1) * Math.cos(rad((lat1 + lat2) / 2)), lat2 - lat1) * 180) / Math.PI + 360) % 360;
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.866; // ≈ N(0,1)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const iso = (ms) => new Date(ms).toISOString();
const MIN = 60_000;
const H = 60 * MIN;

// ---------- network (positions from the demo scenario; confirm with partners) ----------
const STATIONS = [
  { code: "BUE", name: "Buea", lat: 4.163, lon: 9.226, elevation_m: 1020 },
  { code: "EKN", name: "Ekona", lat: 4.222, lon: 9.318, elevation_m: 420 },
  { code: "LIM", name: "Limbe", lat: 4.03, lon: 9.205, elevation_m: 60 },
  { code: "BKG", name: "Bakingili", lat: 4.07, lon: 9.06, elevation_m: 40 },
  { code: "IDN", name: "Idenau", lat: 4.232, lon: 9.01, elevation_m: 110 },
];
const SCOPES = [
  { code: "SC-UB", name: "University of Buea", lat: 4.149, lon: 9.29 },
  { code: "SC-SOPPO", name: "Great Soppo school", lat: 4.161, lon: 9.259 },
  { code: "SC-MUT", name: "Mutengene council", lat: 4.094, lon: 9.309 },
  { code: "SC-LIMH", name: "Limbe hospital", lat: 4.016, lon: 9.205 },
];
const QUARTERS = {
  "buea-town": [4.1633, 9.2384, 800],
  "great-soppo": [4.1535, 9.2563, 700],
  bokwango: [4.1343, 9.2212, 800],
  bonduma: [4.1631, 9.266, 600],
  molyko: [4.1591, 9.2805, 800],
  "mile-16": [4.148, 9.3025, 800],
  muea: [4.1704, 9.3071, 900],
  mutengene: [4.0901, 9.317, 1200],
  "limbe-down-beach": [4.0, 9.2114, 900],
};

const EVIDENCE = new Set(["station", "seismoscope", "report", "phone_shake"]);

async function send(source, items, query = "") {
  // every evidence item is marked, so `reset` can remove simulator data and nothing else
  if (EVIDENCE.has(source)) items = items.map((item) => ({ ...item, simulated: true }));
  const res = await fetch(`${BASE}/api/ingest${query}`, {
    method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ source, items }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${source}: ${res.status} ${JSON.stringify(body)}`);
  return body;
}

function showFusion(label, result) {
  const f = result?.fusion;
  if (!f) return console.log(`  ${label}: accepted ${result.accepted}, duplicates ${result.duplicates}`);
  console.log(`  ${label}: accepted ${result.accepted}, duplicates ${result.duplicates}; scored ${f.evidence} items in ${f.fuseMs} ms (${f.totalMs} ms with database load and saving)`);
}

function pass(condition, message) {
  assert.ok(condition, `Acceptance failed: ${message}`);
  console.log(`  PASS: ${message}`);
}

function eventFor(fusion, at) {
  assert.ok(fusion?.events?.length, "fusion returned no events");
  return closest(fusion, at);
}

async function sensors() {
  const now = Date.now();
  const items = [
    ...STATIONS.map((s) => ({
      ...s,
      kind: "station",
      status: s.code === "IDN" ? "offline" : s.code === "BKG" ? "degraded" : "online",
      last_data_at: iso(s.code === "IDN" ? now - 198 * MIN : s.code === "BKG" ? now - 4 * MIN : now - 10_000),
    })),
    ...SCOPES.map((s) => ({ ...s, kind: "seismoscope", status: s.code === "SC-LIMH" ? "maintenance" : "online", last_data_at: null })),
  ];
  const r = await send("sensors", items);
  console.log(`Sensors registered: ${r.sensors} (IDN offline, BKG degraded, Limbe hospital seismoscope in maintenance)`);
}

/** Station picks for a true event, from the stations that are working. */
function picks(origin, lat, lon, ml, codes) {
  return STATIONS.filter((s) => codes.includes(s.code)).map((s) => {
    const h = hypo(distanceKm(lat, lon, s.lat, s.lon));
    return {
      id: randomUUID(),
      station: s.code,
      phase: "P",
      time: iso(origin + (travelS(distanceKm(lat, lon, s.lat, s.lon)) + gauss() * 0.08) * 1000),
      amplitude_um: Math.round(amplitudeUm(ml + gauss() * 0.1, h) * 100) / 100,
      frequency_hz: Math.round((4 + Math.random() * 4) * 10) / 10,
      channel: "simulator",
    };
  });
}

/** Felt reports spread over quarters, intensity falling with distance. */
function reports(origin, lat, lon, ml, plan, { channel = "simulator", spreadMin = 8 } = {}) {
  const out = [];
  for (const [quarterId, n] of Object.entries(plan)) {
    const [qlat, qlon, radius] = QUARTERS[quarterId];
    for (let i = 0; i < n; i++) {
      const r = (Math.random() * radius) / 111_000;
      const a = Math.random() * 2 * Math.PI;
      const plat = qlat + r * Math.cos(a);
      const plon = qlon + r * Math.sin(a);
      const mmi = clamp(expectedMmi(ml, hypo(distanceKm(lat, lon, plat, plon))) + gauss() * 0.45, 1, 10);
      out.push({
        id: randomUUID(),
        time: iso(origin + Math.random() * spreadMin * MIN),
        lat: Math.round(plat * 1e5) / 1e5,
        lon: Math.round(plon * 1e5) / 1e5,
        quarter_id: quarterId,
        mmi: Math.round(mmi * 10) / 10,
        type: "shaking",
        channel: Math.random() < 0.3 ? "sms" : channel,
        reporter: `sim-${randomUUID()}`,
      });
    }
  }
  return out;
}

function scopeReading(code, origin, lat, lon, peak, { agree = true, previous = origin - 2 * H, read = origin + 20 * MIN } = {}) {
  const s = SCOPES.find((x) => x.code === code);
  const back = azimuth(s.lat, s.lon, lat, lon);
  return {
    id: randomUUID(),
    instrument: code,
    previous_read_at: iso(previous),
    read_at: iso(Math.min(read, Date.now())),
    peak_mm: peak,
    // the needle swings along the line to the source (either way); a disagreeing reading points across it
    direction_deg: (((Math.round(agree ? back + gauss() * 10 + (Math.random() < 0.5 ? 180 : 0) : back + 90) % 360) + 360) % 360),
    channel: "simulator",
  };
}

/** Phone motion summaries (FR-ING-09) from phones lying still in nearby quarters. */
function shakes(origin, lat, lon, ml, plan) {
  const out = [];
  for (const [quarterId, n] of Object.entries(plan)) {
    const [qlat, qlon] = QUARTERS[quarterId];
    for (let i = 0; i < n; i++) {
      const mmi = clamp(expectedMmi(ml, hypo(distanceKm(lat, lon, qlat, qlon))) + gauss() * 0.3, 2, 9);
      // inverse of Wald (1999): MMI → PGA (cm/s²) → m/s²
      const pga = mmi < 5 ? 10 ** ((mmi - 1) / 2.2) : 10 ** ((mmi + 1.66) / 3.66);
      out.push({
        id: randomUUID(),
        device: `sim-${randomUUID()}`,
        at: iso(origin + (travelS(distanceKm(lat, lon, qlat, qlon)) + Math.random() * 2) * 1000),
        peak_ms2: Math.round(clamp(pga / 100, 0.15, 19) * 1000) / 1000,
        duration_s: Math.round((2 + Math.random() * 6) * 10) / 10,
        confidence: Math.round((0.6 + Math.random() * 0.3) * 100) / 100,
        quarter_id: quarterId,
        channel: "simulator",
      });
    }
  }
  return out;
}

/** Arrival time for backfilled history (honoured only for simulated items). */
const arrived = (items, delayMs) => items.map((i) => ({ ...i, received_at: iso(Math.min(Date.now(), Date.parse(i.time ?? i.at ?? i.read_at) + delayMs)) }));

// ---------- scenarios ----------
async function scenario1(at = Date.now() - 3 * MIN) {
  console.log("\nScenario 1: real event, one station dead");
  const truth = { label: "scenario-1", time: iso(at), lat: 4.168, lon: 9.232, magnitude: 2.8 };
  await send("truth", [truth]);
  const stationResult = await send("station", picks(at, truth.lat, truth.lon, truth.magnitude, ["BUE", "EKN", "LIM", "BKG"]));
  showFusion("4 of 5 stations pick the P-wave", stationResult);
  const reps = reports(at, truth.lat, truth.lon, truth.magnitude, {
    "buea-town": 8, "great-soppo": 7, bokwango: 6, bonduma: 5, molyko: 7, "mile-16": 4, muea: 3, mutengene: 10,
  });
  const reportResult = await send("report", reps);
  showFusion(`${reps.length} reports from Buea and Mutengene`, reportResult);
  const scopeResult = await send("seismoscope", [
    scopeReading("SC-UB", at, truth.lat, truth.lon, 3.4),
    scopeReading("SC-SOPPO", at, truth.lat, truth.lon, 4.1),
    scopeReading("SC-MUT", at, truth.lat, truth.lon, 0.4, { agree: false }),
  ]);
  showFusion("3 seismoscope readings (2 agree)", scopeResult);
  const shakeResult = await send("phone_shake", shakes(at, truth.lat, truth.lon, truth.magnitude, { "buea-town": 2, molyko: 2, "great-soppo": 1 }));
  showFusion("5 phone motion summaries", shakeResult);
  const event = eventFor(shakeResult.fusion, at);
  const errorKm = event.lat == null || event.lon == null ? Infinity : distanceKm(truth.lat, truth.lon, event.lat, event.lon);
  pass(stationResult.accepted === 4 && reportResult.accepted === reps.length && scopeResult.accepted === 3, "all three evidence sources were accepted");
  pass(event.members >= 57, "the fused event contains at least the 57 items from all three sources");
  pass(event.status === "Confirmed felt event", `event status is Confirmed felt event (got ${event.status})`);
  pass(errorKm < 3, `epicentre error is under 3 km (got ${errorKm.toFixed(2)} km)`);
  pass(event.confidence >= 0.75, `confidence is High (got ${event.confidence.toFixed(2)})`);
  printEvents(scopeResult.fusion, at);
}

async function scenario2(at = Date.now() - 2 * MIN) {
  console.log("\nScenario 2: prank wave");
  const [qlat, qlon] = QUARTERS["limbe-down-beach"];
  const items = Array.from({ length: 15 }, () => ({
    id: randomUUID(),
    time: iso(at + Math.random() * 3 * MIN),
    lat: Math.round((qlat + (Math.random() - 0.5) * 0.004) * 1e5) / 1e5,
    lon: Math.round((qlon + (Math.random() - 0.5) * 0.004) * 1e5) / 1e5,
    quarter_id: "limbe-down-beach",
    mmi: Math.round((6 + Math.random()) * 10) / 10,
    type: "shaking",
    channel: "sms",
    reporter: `sim-${randomUUID()}`,
  }));
  const r = await send("report", items);
  showFusion("15 SMS reports from Down Beach, Limbe, no instruments", r);
  const event = eventFor(r.fusion, at);
  pass(r.accepted === 15, "all 15 prank reports were ingested");
  pass(event.status === "Suspected prank: held", `report-only burst is held (got ${event.status})`);
  pass(event.publicStatus === "Hidden" && event.proposedLevel == null, "prank burst is hidden and has no alert proposal");
  printEvents(r.fusion, at);
}

async function scenario3(at = Date.now() - 1 * MIN) {
  console.log("\nScenario 3: single-station noise");
  const r = await send("station", [{ id: randomUUID(), station: "EKN", phase: "P", time: iso(at), amplitude_um: 0.9, frequency_hz: 18, channel: "simulator" }]);
  showFusion("EKN triggers alone", r);
  const event = eventFor(r.fusion, at);
  pass(r.accepted === 1 && event.status === "Noise", `single station trigger is classified as Noise (got ${event.status})`);
  pass(event.publicStatus === "Hidden" && event.proposedLevel == null, "single-station noise is hidden and has no alert proposal");
  printEvents(r.fusion, at);
}

async function scenario4() {
  console.log("\nScenario 4: offline report and late evidence");
  const at = Date.now() - 5 * H; // far from the other scenarios' times
  const truth = { label: "scenario-4", time: iso(at), lat: 4.15, lon: 9.25, magnitude: 2.5 };
  await send("truth", [truth]);
  await send("station", picks(at, truth.lat, truth.lon, truth.magnitude, ["BUE", "EKN", "LIM"]));
  const first = reports(at, truth.lat, truth.lon, truth.magnitude, { "great-soppo": 3, molyko: 3 });
  const r1 = await send("report", first);
  const ev = eventFor(r1.fusion, at);
  console.log(`  First fusion: ${ev.status}, confidence ${ev.confidence}, version ${ev.version}`);
  console.log("  …hours later the relay box file and a custodian's seismoscope reading arrive:");
  // the relay file repeats one report the phone already sent itself (airplane-mode case)
  const relay = [...reports(at, truth.lat, truth.lon, truth.magnitude, { "buea-town": 4, bonduma: 3 }, { channel: "relay" }), first[0]];
  const r2 = await send("report", relay);
  showFusion(`relay file (${relay.length} reports, 1 already received)`, r2);
  pass(r2.accepted === relay.length - 1 && r2.duplicates === 1, "relay import skips the already-synced report");
  const r3 = await send("seismoscope", [scopeReading("SC-SOPPO", at, truth.lat, truth.lon, 2.6, { previous: at - H, read: at + 4 * H })]);
  showFusion("late seismoscope reading", r3);
  const after = r3.fusion.events.find((e) => e.id === ev.id);
  pass(after && after.version > ev.version, `late evidence re-scores the same event (v${ev.version} → v${after?.version ?? "missing"})`);
  console.log(`  Re-scored: ${after.status}, confidence ${ev.confidence} → ${after.confidence}, version ${ev.version} → ${after.version} (shows "Updated")`);
}

async function scenario6(at = Date.now() - (7 + Math.random() * 13) * H) {
  console.log("\nScenario 6: fallback with only 2 stations");
  const truth = { label: "scenario-6", time: iso(at), lat: 4.14, lon: 9.29, magnitude: 2.3 };
  await send("truth", [truth]);
  const stationResult = await send("station", picks(at, truth.lat, truth.lon, truth.magnitude, ["BUE", "EKN"]));
  const scopeResult = await send("seismoscope", [scopeReading("SC-UB", at, truth.lat, truth.lon, 2.2, { previous: at - 2 * MIN, read: at + 15 * MIN })]);
  const reportItems = reports(at, truth.lat, truth.lon, truth.magnitude, { molyko: 5, "mile-16": 4, muea: 3 });
  const reportResult = await send("report", reportItems);
  const event = eventFor(reportResult.fusion, at);
  pass(stationResult.accepted === 2 && scopeResult.accepted === 1 && reportResult.accepted === reportItems.length, "two station picks, one seismoscope reading, and all reports were accepted");
  pass(
    (event.sources.station ?? 0) >= 2 && (event.sources.seismoscope ?? 0) >= 1 && (event.sources.report ?? 0) >= reportItems.length,
    `the fallback event correlates all three evidence sources (got ${JSON.stringify(event.sources)})`,
  );
  pass(
    event.lat != null && event.lon != null && event.precision === "lower",
    `two-station fallback returns a located Lower precision event (got ${event.status}, ${event.precision}, ${event.members} items)`,
  );
  printEvents(reportResult.fusion, at);
}

/**
 * A week of ordinary background activity (FR-FUS-12 baseline, 7-day charts): about one
 * small located event a day for six days, then a busier last 24 hours.
 */
async function history() {
  console.log("\nHistory: 7 days of small events, busier in the last 24 hours");
  const now = Date.now();
  const spots = [
    [4.2, 9.17], [4.18, 9.2], [4.15, 9.24], [4.22, 9.25], [4.12, 9.21], [4.24, 9.13], [4.17, 9.28],
  ];
  const plans = [{ molyko: 2, "buea-town": 2 }, { bokwango: 3 }, { "great-soppo": 2, bonduma: 2 }, { muea: 2, "mile-16": 1 }, { "buea-town": 3, molyko: 1 }];
  const times = [];
  for (let d = 6; d >= 1; d--) times.push(now - d * 24 * H - Math.random() * 10 * H - 2 * H);
  for (let i = 0; i < 4; i++) times.push(now - (2 + i * 4.5 + Math.random()) * H); // the busy day
  let n = 0;
  for (const at of times) {
    const [lat, lon] = spots[n % spots.length];
    const ml = 1.8 + Math.random() * 0.9;
    const label = `history-${n}`;
    await send("truth", [{ label, time: iso(at), lat, lon, magnitude: Math.round(ml * 10) / 10 }]);
    await send("station", arrived(picks(at, lat, lon, ml, ["BUE", "EKN", "LIM", "BKG"]), 20_000));
    await send("report", arrived(reports(at, lat, lon, ml, plans[n % plans.length], { spreadMin: 6 }), 4 * MIN));
    const r = await send("phone_shake", arrived(shakes(at, lat, lon, ml, { molyko: 1, "buea-town": 1 }), 40_000));
    const e = closest(r.fusion, at);
    console.log(`  ${new Date(at).toISOString().slice(0, 16)}  ML ${ml.toFixed(1)}  → ${e.status}, confidence ${e.confidence}`);
    n++;
  }
  console.log(`  ${times.length} events sent`);
}

/** The event this scenario created: the one whose origin time is nearest the true time. */
function closest(fusion, at) {
  return [...fusion.events].sort((a, b) => Math.abs(a.originMs - at) - Math.abs(b.originMs - at))[0];
}

function printEvents(fusion, at) {
  if (!fusion) return;
  const e = closest(fusion, at);
  console.log(`  → event ${e.id.slice(0, 8)}: ${e.status}; confidence ${e.confidence}; v${e.version}; ${e.members} evidence`);
}

/**
 * Removes simulator data only. Evidence counts as simulated when it carries the
 * `simulated` marker, came in on the "simulator" channel, or is an SMS-channel report
 * that arrived through /api/ingest (source_ref = its own id; the SMS webhook stores
 * "sms"), which older simulator runs produced. Relay-channel reports from /api/ingest
 * look like portal relay imports, so they go only with an event that is otherwise
 * simulated. An event is removed only when all its evidence is simulated, it has no
 * published verdict and no approved alert. Everything else is kept and listed.
 */
async function reset() {
  const apply = args.includes("--yes");
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const must = ({ data, error }, what) => {
    if (error) throw new Error(`${what}: ${error.message}`);
    return data ?? [];
  };
  async function all(table, columns) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const page = must(await db.from(table).select(columns).order("id").range(from, from + 999), table);
      out.push(...page);
      if (page.length < 1000) return out;
    }
  }
  const chunks = (list, n = 200) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

  const evidence = await all("evidence", "id,source,source_ref,channel,measurement,event_id,corrects_id");
  const viaIngest = (e) => e.source === "report" && e.source_ref === e.id;
  const simulated = (e) => e.measurement?.simulated === true || e.channel === "simulator" || (e.channel === "sms" && viaIngest(e));
  const relayLike = (e) => e.channel === "relay" && viaIngest(e);

  const byEvent = new Map();
  for (const e of evidence) if (e.event_id) byEvent.set(e.event_id, [...(byEvent.get(e.event_id) ?? []), e]);
  const candidates = [...byEvent].filter(([, list]) => list.some(simulated) && list.every((e) => simulated(e) || relayLike(e))).map(([id]) => id);
  const mixed = [...byEvent].filter(([, list]) => list.some(simulated) && !list.every((e) => simulated(e) || relayLike(e))).map(([id]) => id);

  const alerts = [];
  const verdictEvents = new Set();
  for (const ids of chunks(candidates)) {
    alerts.push(...must(await db.from("alerts").select("id,event_id,status").in("event_id", ids), "alerts"));
    for (const v of must(await db.from("verdicts").select("event_id").in("event_id", ids), "verdicts")) verdictEvents.add(v.event_id);
  }
  const approvedEvents = new Set(alerts.filter((a) => a.status === "approved").map((a) => a.event_id));
  const events = candidates.filter((id) => !approvedEvents.has(id) && !verdictEvents.has(id));
  const eventSet = new Set(events);
  const alertIds = alerts.filter((a) => eventSet.has(a.event_id) && a.status !== "approved").map((a) => a.id);

  // evidence to remove: everything in a removed event, plus simulated rows not tied to any event.
  // Removing an event only unlinks its evidence (on delete set null), so a row kept below is safe.
  let remove = evidence.filter((e) => (e.event_id ? eventSet.has(e.event_id) : simulated(e)));
  // never delete a row that kept evidence corrects (foreign key), repeated because chains can be long
  for (;;) {
    const gone = new Set(remove.map((e) => e.id));
    const pinned = new Set(evidence.filter((e) => !gone.has(e.id) && gone.has(e.corrects_id)).map((e) => e.corrects_id));
    if (!pinned.size) break;
    remove = remove.filter((e) => !pinned.has(e.id));
  }

  const removeIds = new Set(remove.map((e) => e.id));
  const keptSim = evidence.filter((e) => simulated(e) && !removeIds.has(e.id)).length;
  const keptEvents = new Set([...mixed, ...approvedEvents, ...verdictEvents]);
  console.log(`${apply ? "Removing" : "Would remove"}:`);
  console.log(`  ${remove.length} simulated evidence rows`);
  console.log(`  ${events.length} events made only of simulated evidence (their versions go with them)`);
  console.log(`  ${alertIds.length} unapproved alerts on those events, and their "alert.proposed" audit entries`);
  console.log("Keeping:");
  console.log(`  ${mixed.length} events that mix simulated and real evidence`);
  console.log(`  ${approvedEvents.size} simulated events with an approved alert, ${verdictEvents.size} with a published verdict`);
  console.log(`  ${keptSim} simulated evidence rows tied to kept events or corrections`);
  console.log(`  all sensors, real evidence, approved alerts, verdicts and other audit entries`);
  for (const id of keptEvents) console.log(`  kept event ${id}`);
  if (!apply) return console.log("\nNothing changed. Run `npm run sim -- reset --yes` to remove the rows listed above.");

  // order matters: alerts before their events, correcting rows before what they correct
  for (const part of chunks(alertIds)) {
    must(await db.from("audit_log").delete().eq("action", "alert.proposed").in("target_id", part), "audit_log");
    must(await db.from("alerts").delete().in("id", part).neq("status", "approved"), "alerts");
  }
  for (const part of chunks(events)) must(await db.from("events").delete().in("id", part), "events");
  const pending = new Set(removeIds);
  while (pending.size) {
    const pointedAt = new Set(remove.filter((e) => pending.has(e.id) && pending.has(e.corrects_id)).map((e) => e.corrects_id));
    const leaves = [...pending].filter((id) => !pointedAt.has(id));
    if (!leaves.length) throw new Error("evidence: correction cycle; some simulated rows were not removed");
    for (const part of chunks(leaves)) must(await db.from("evidence").delete().in("id", part), "evidence");
    for (const id of leaves) pending.delete(id);
  }
  must(await db.from("settings").delete().eq("key", "sim_truth"), "settings");
  console.log("\nDone. Re-run the simulator to create fresh test data.");
}

const what = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--url");
try {
  if (what[0] === "reset") await reset();
  else {
    await sensors();
    const list = what.length ? what : ["1", "2", "3"];
    const now = Date.now();
    for (const s of list) {
      if (s === "1") await scenario1(list.length > 1 ? now - 50 * MIN : undefined);
      else if (s === "2") await scenario2(list.length > 1 ? now - 25 * MIN : undefined);
      else if (s === "3") await scenario3();
      else if (s === "4") await scenario4();
      else if (s === "6") await scenario6();
      else if (s === "history") await history();
      else throw new Error(`Unknown scenario ${s}. Use 1, 2, 3, 4, 6, history or reset.`);
    }
    console.log("\nAll requested scripted acceptance checks passed.");
  }
} catch (e) {
  console.error(String(e.message ?? e));
  process.exit(1);
}
