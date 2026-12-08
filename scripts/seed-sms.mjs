#!/usr/bin/env node
/**
 * Demo data for scenario 5 (SRS 8): SMS subscribers and community relays,
 * and rumours sent in by the public (web and SMS), so the queue is not empty.
 *
 *   npm run seed:sms            add what is missing
 *   npm run seed:sms -- --reset remove demo subscribers, relays and rumours first
 *
 * Numbers are fictional (+237 699 0000xx) and stored like real ones: hashed,
 * encrypted with SMS_PHONE_KEY, and masked for display.
 */
import { readFileSync } from "node:fs";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "REPORTER_HASH_SALT", "SMS_PHONE_KEY"]) if (!env[k]) throw new Error(`${k} is missing in .env.local`);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const reset = process.argv.includes("--reset");

// same as src/lib/sms/phone.ts
const hash = (phone) => createHash("sha256").update(`${env.REPORTER_HASH_SALT}:phone:${phone}`).digest("hex");
const mask = (phone) => "+237 " + phone.slice(4, 5) + "•".repeat(phone.length - 7) + phone.slice(-2);
function encrypt(phone) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", Buffer.from(env.SMS_PHONE_KEY, "base64"), iv);
  const data = Buffer.concat([c.update(phone, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}
const DEMO = (n) => `+2376990000${String(n).padStart(2, "0")}`;

const RELAYS = [
  { n: 1, label: "Chief of Great Soppo", quarter: "great-soppo", lang: "en" },
  { n: 2, label: "Quarter head, Molyko", quarter: "molyko", lang: "en" },
  { n: 3, label: "Chef de quartier, Bonduma", quarter: "bonduma", lang: "fr" },
  { n: 4, label: "Chief of Buea Town", quarter: "buea-town", lang: "en" },
  { n: 5, label: "Quarter head, Down Beach", quarter: "limbe-down-beach", lang: "en" },
];
const SUBSCRIBERS = [
  { n: 11, quarters: ["molyko"], lang: "en" },
  { n: 12, quarters: ["great-soppo"], lang: "fr" },
  { n: 13, quarters: ["buea-town", "great-soppo", "bokwango", "bonduma", "molyko", "mile-16", "muea"], lang: "en" }, // JOIN BUEA
  { n: 14, quarters: ["mutengene"], lang: "en" },
  { n: 15, quarters: ["bota"], lang: "fr" },
];
const RUMOURS = [
  ["web", "molyko", "People are saying the mountain will erupt tonight and everyone in Buea must leave."],
  ["sms", "great-soppo", "they say mountain go erupt tonight, Buea people must leave"],
  ["web", "bonduma", "Someone said the volcano will erupt tonight, is it true we must evacuate Buea?"],
  ["sms", "muea", "Eruption tonight in Buea, everybody must leave"],
  ["web", "molyko", "WhatsApp message says the mountain will erupt tonight, leave Buea now"],
  ["web", "limbe-down-beach", "The water in Limbe is poisoned because of the earthquake."],
  ["sms", "bota", "On dit que l'eau de Limbe est empoisonnee a cause du tremblement"],
  ["web", "mutengene", "The government is hiding a big earthquake that is coming next week."],
];

const demoHashes = [...RELAYS.map((r) => DEMO(r.n)), ...SUBSCRIBERS.map((s) => DEMO(s.n))].map(hash);
if (reset) {
  await db.from("sms_subscribers").delete().in("phone_hash", demoHashes);
  await db.from("rumour_submissions").delete().eq("reporter_hash", "demo-seed");
  console.log("Removed demo subscribers, relays and rumours.");
}

const rows = [
  ...RELAYS.map((r) => ({ phone: DEMO(r.n), quarter_id: r.quarter, lang: r.lang, kind: "relay", label: r.label })),
  ...SUBSCRIBERS.flatMap((s) => s.quarters.map((q) => ({ phone: DEMO(s.n), quarter_id: q, lang: s.lang, kind: "subscriber", label: null }))),
].map(({ phone, ...r }) => ({ ...r, phone_hash: hash(phone), phone_enc: encrypt(phone), phone_masked: mask(phone), active: true }));
const { error } = await db.from("sms_subscribers").upsert(rows, { onConflict: "phone_hash,quarter_id" });
if (error) throw new Error(`subscribers: ${error.message}`);
console.log(`SMS: ${RELAYS.length} community relays, ${SUBSCRIBERS.length} subscribers (fictional numbers).`);

const { count } = await db.from("rumour_submissions").select("id", { count: "exact", head: true }).eq("reporter_hash", "demo-seed").in("status", ["new", "checking"]);
if (!count) {
  const now = Date.now();
  const { error: e2 } = await db.from("rumour_submissions").insert(
    RUMOURS.map(([source, quarter_id, text], i) => ({ source, quarter_id, text, reporter_hash: "demo-seed", created_at: new Date(now - (RUMOURS.length - i) * 7 * 60_000).toISOString() })),
  );
  if (e2) throw new Error(`rumours: ${e2.message}`);
  console.log(`Rumours: ${RUMOURS.length} waiting to be checked.`);
} else console.log(`Rumours: ${count} demo rumours already waiting.`);
