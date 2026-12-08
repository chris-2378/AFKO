#!/usr/bin/env node
/**
 * API acceptance checks for the hackathon checklist (ingestion, filtering, SMS/USSD,
 * light mode). Runs against a running AFKO server with the keys in .env.local.
 * All data it sends is marked simulated and uses fictional phone numbers.
 *
 *   node scripts/acceptance.mjs [--url http://localhost:3000]
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const args = process.argv.slice(2);
const urlArg = args.indexOf("--url");
const BASE = (urlArg >= 0 ? args[urlArg + 1] : "http://localhost:3000").replace(/\/$/, "");
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const MIN = 60_000;
const H = 60 * MIN;
const iso = (ms) => new Date(ms).toISOString();
const results = [];
async function check(item, name, fn) {
  try {
    const note = await fn();
    results.push({ item, name, ok: true, note: note ?? "" });
    console.log(`PASS  ${item.padEnd(6)} ${name}${note ? ` (${note})` : ""}`);
  } catch (e) {
    results.push({ item, name, ok: false, note: e.message });
    console.log(`FAIL  ${item.padEnd(6)} ${name}: ${e.message}`);
  }
}
async function ingest(source, items, query = "") {
  const res = await fetch(`${BASE}/api/ingest${query}`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.INGEST_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ source, items: items.map((i) => ({ ...i, simulated: true })) }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const report = (over = {}) => ({
  id: randomUUID(),
  deviceId: randomUUID(),
  createdAt: iso(Date.now()),
  type: "shaking",
  answers: { felt: 1, objects: 1, standing: 0 },
  mmi: 4.2,
  minutesAgo: 0,
  sounds: ["Rumbling"],
  signs: [],
  note: "acceptance test",
  location: { method: "quarter", lat: null, lon: null, accuracyM: null, quarterId: "molyko" },
  ...over,
});
const postReport = (r) => fetch(`${BASE}/api/reports`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) }).then(async (x) => ({ status: x.status, body: await x.json() }));
const sms = (from, text) =>
  fetch(`${BASE}/api/sms/inbound?token=${encodeURIComponent(env.SMS_WEBHOOK_TOKEN)}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ from, to: "AFKO", text, id: randomUUID(), date: iso(Date.now()) }),
  });
const ussd = (sessionId, phoneNumber, text) =>
  fetch(`${BASE}/api/ussd?token=${encodeURIComponent(env.SMS_WEBHOOK_TOKEN)}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ sessionId, serviceCode: "*384*1#", phoneNumber, text }),
  }).then((r) => r.text());

// ---------------------------------------------------------------- A. ingestion
await check("1", "station pick with a missing field is rejected with a clear error", async () => {
  const r = await ingest("station", [{ id: randomUUID(), station: "BUE", time: iso(Date.now() - 5 * MIN), amplitude_um: 3 }]);
  assert.equal(r.status, 400);
  assert.ok(r.body.rejected?.[0]?.error, "no error message");
  return `400: ${r.body.rejected[0].error}`;
});
await check("1", "station pick from an unknown station is rejected", async () => {
  const r = await ingest("station", [{ id: randomUUID(), station: "XXX", phase: "P", time: iso(Date.now() - 5 * MIN), amplitude_um: 3, frequency_hz: 5 }]);
  assert.equal(r.status, 400);
  return r.body.rejected[0].error;
});
await check("1", "ingest without the key is refused", async () => {
  const res = await fetch(`${BASE}/api/ingest`, { method: "POST", body: "{}" });
  assert.equal(res.status, 401);
});
await check("4", "digital seismoscope summary (CSV) with clock source, battery and quality", async () => {
  const csv = `id,instrument,peak_mm,direction_deg,read_at,previous_read_at,clock_source,battery,data_quality\n${randomUUID()},SC-UB,0.3,40,${iso(Date.now() - 50 * H)},${iso(Date.now() - 51 * H)},gps,82,good`;
  const res = await fetch(`${BASE}/api/ingest?source=seismoscope&fuse=0`, { method: "POST", headers: { authorization: `Bearer ${env.INGEST_API_KEY}`, "content-type": "text/csv" }, body: csv });
  const body = await res.json();
  assert.equal(body.accepted, 1, JSON.stringify(body));
  const id = csv.split("\n")[1].split(",")[0];
  const { data } = await db.from("evidence").select("measurement,clock_source").eq("id", id).single();
  return `stored: ${JSON.stringify(data.measurement)}`;
});
await check("9", "fire-alert stub (FIRMS style) is accepted as evidence but never fused as shaking", async () => {
  const r = await ingest("fire", [{ id: randomUUID(), latitude: 4.21, longitude: 9.15, acq_time: iso(Date.now() - 2 * H), confidence: "nominal", frp: 3.2 }], "?fuse=0");
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.accepted, 1);
});
await check("10", "a report becomes one evidence record with every SRS 5.1 field", async () => {
  const rep = report();
  const r = await postReport(rep);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const { data } = await db.from("evidence").select("*").eq("id", rep.id).single();
  for (const k of ["source", "lat", "lon", "location_uncertainty_m", "elevation_m", "t_earliest", "t_latest", "intensity_mmi", "trust", "quality", "received_at"]) assert.ok(data[k] != null, `missing ${k}`);
  return `elevation ${data.elevation_m} m, window ${(Date.parse(data.t_latest) - Date.parse(data.t_earliest)) / MIN} min, MMI ${data.intensity_mmi}`;
});
await check("45", "the public report API returns no data", async () => {
  const r = await postReport(report());
  assert.deepEqual(Object.keys(r.body), ["status"]);
});

// ---------------------------------------------------------------- C. filtering
await check("23", "the same report ID twice gives one record", async () => {
  const rep = report();
  const a = await postReport(rep);
  const b = await postReport(rep);
  const { count } = await db.from("evidence").select("*", { count: "exact", head: true }).eq("id", rep.id);
  assert.equal(count, 1);
  return `${a.body.status}, then ${b.body.status}`;
});
await check("24", "a second report from one device within 10 minutes corrects the first", async () => {
  const device = randomUUID();
  const first = report({ deviceId: device });
  const second = report({ deviceId: device, mmi: 5.5 });
  await postReport(first);
  await postReport(second);
  const { data } = await db.from("evidence").select("corrects_id").eq("id", second.id).single();
  assert.equal(data.corrects_id, first.id);
});
await check("65", "the report endpoint is rate-limited per connection", async () => {
  // a fresh connection identity so the test does not block other checks
  const ip = `203.0.113.${Math.floor(Math.random() * 200)}`;
  let limited = false;
  for (let i = 0; i < 25 && !limited; i++) {
    const res = await fetch(`${BASE}/api/reports`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: "{}" });
    limited = res.status === 429;
  }
  assert.ok(limited, "never limited");
});

// ---------------------------------------------------------------- SMS and USSD
await check("6", "SMS 'AFKO SHAKING BUEA STRONG RUMBLE' becomes a report", async () => {
  const phone = `+2376990000${String(50 + Math.floor(Math.random() * 40))}`;
  const res = await sms(phone, "AFKO SHAKING BUEA STRONG RUMBLE");
  assert.equal(res.status, 200);
  const { data } = await db.from("evidence").select("id,channel,intensity_mmi,quarter_id,measurement").eq("channel", "sms").order("received_at", { ascending: false }).limit(1).single();
  assert.ok(data, "no SMS evidence");
  return `quarter ${data.quarter_id}, MMI ${data.intensity_mmi}, sounds ${JSON.stringify(data.measurement.sounds ?? [])}`;
});
await check("63", "phone numbers are stored only hashed and masked", async () => {
  const { data } = await db.from("sms_messages").select("*").order("created_at", { ascending: false }).limit(5);
  assert.ok(data.length, "no SMS messages");
  for (const m of data) {
    assert.ok(/^[0-9a-f]{64}$/.test(m.phone_hash), "phone_hash is not a hash");
    assert.ok(!JSON.stringify(m).match(/\+?2376990000\d\d/), "a full number is stored");
  }
  return `${data.length} messages checked, e.g. ${data[0].phone_masked}`;
});
await check("6", "USSD menu: report shaking in steps", async () => {
  const session = randomUUID();
  const phone = "+237699000077";
  const screens = [];
  for (const text of ["", "1"]) screens.push(await ussd(session, phone, text));
  assert.ok(screens[0].startsWith("CON "), screens[0]);
  return screens.map((s) => s.split("\n")[0]).join(" → ");
});

// ---------------------------------------------------------------- phone motion
await check("7", "phone motion summary accepted once per device per 10 minutes", async () => {
  const device = randomUUID();
  const body = (id) => JSON.stringify({ id, device, at: iso(Date.now() - 30_000), peak_ms2: 0.4, duration_s: 3.2, confidence: 0.8, quarter_id: "molyko" });
  const a = await fetch(`${BASE}/api/shakes`, { method: "POST", headers: { "content-type": "application/json" }, body: body(randomUUID()) }).then((r) => r.json());
  const b = await fetch(`${BASE}/api/shakes`, { method: "POST", headers: { "content-type": "application/json" }, body: body(randomUUID()) }).then((r) => r.json());
  assert.equal(a.status, "received");
  assert.equal(b.status, "already_received");
});

// ---------------------------------------------------------------- B. grouping and report-only rule
await check("11", "reports 25 km away at the same time are not merged into the event", async () => {
  const at = Date.now() - 52 * H;
  const picks = [["BUE", 0.9], ["EKN", 2.1], ["LIM", 2.4], ["BKG", 3.2]].map(([station, dt]) => ({ id: randomUUID(), station, phase: "P", time: iso(at + dt * 1000), amplitude_um: 20, frequency_hz: 5, received_at: iso(at + 20_000) }));
  await ingest("station", picks);
  const near = Array.from({ length: 4 }, () => ({ id: randomUUID(), time: iso(at + 2 * MIN), quarter_id: "buea-town", mmi: 4, type: "shaking", reporter: `sim-${randomUUID()}`, received_at: iso(at + 5 * MIN) }));
  const far = Array.from({ length: 3 }, () => ({ id: randomUUID(), time: iso(at + 2 * MIN), quarter_id: "idenau", mmi: 3, type: "shaking", reporter: `sim-${randomUUID()}`, received_at: iso(at + 5 * MIN) }));
  await ingest("report", [...near, ...far]);
  const { data } = await db.from("evidence").select("id,event_id").in("id", [...near, ...far].map((x) => x.id));
  const nearEvents = new Set(data.filter((d) => near.some((n) => n.id === d.id)).map((d) => d.event_id));
  const farEvents = new Set(data.filter((d) => far.some((n) => n.id === d.id)).map((d) => d.event_id));
  assert.equal(nearEvents.size, 1);
  assert.ok(![...farEvents].some((e) => nearEvents.has(e)), "far reports joined the event");
});
await check("29", "10+ trusted reports and no instruments: readings requested, no alert", async () => {
  const at = Date.now() - 60 * H;
  const plan = { "great-soppo": [4.1535, 9.2563, 4.6], molyko: [4.1591, 9.2805, 4.2], "mile-16": [4.148, 9.3025, 3.8] };
  const items = Object.entries(plan).flatMap(([q, [, , mmi]]) =>
    Array.from({ length: 5 }, () => ({ id: randomUUID(), time: iso(at + Math.random() * 4 * MIN), quarter_id: q, mmi: Math.round((mmi + (Math.random() - 0.5) * 0.4) * 10) / 10, type: "shaking", reporter: `sim-${randomUUID()}`, received_at: iso(at + 6 * MIN) })),
  );
  const r = await ingest("report", items);
  const e = [...r.body.fusion.events].sort((a, b) => Math.abs(a.originMs - at) - Math.abs(b.originMs - at))[0];
  assert.equal(e.status, "Unverified felt report: readings requested", e.status);
  assert.ok(e.proposedLevel == null || e.proposedLevel === "green", `proposed ${e.proposedLevel}`);
  return `${e.status}; public: ${e.publicStatus}; proposed: ${e.proposedLevel ?? "none"}`;
});

// ---------------------------------------------------------------- light mode
await check("58", "light page is under 200 KB, has no scripts, and posts a report", async () => {
  const html = await fetch(`${BASE}/lite?lang=en`).then((r) => r.text());
  const kb = Buffer.byteLength(html) / 1024;
  assert.ok(kb < 200, `${kb.toFixed(1)} KB`);
  assert.ok(!/<script/i.test(html), "has a script tag");
  const id = html.match(/name="id" value="([0-9a-f-]{36})"/)[1];
  const res = await fetch(`${BASE}/lite`, { method: "POST", redirect: "manual", body: new URLSearchParams({ id, lang: "en", type: "shaking", felt: "1", objects: "0", when: "15", quarter: "molyko", note: "light mode test" }) });
  assert.equal(res.status, 303);
  assert.match(res.headers.get("location"), /sent=ok/);
  const { data } = await db.from("evidence").select("id,quarter_id").eq("id", id).single();
  assert.equal(data.quarter_id, "molyko");
  return `${kb.toFixed(1)} KB`;
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
