#!/usr/bin/env node
/**
 * Demo content for the public pages: news posts, rumour checks (with the rumours
 * that prompted them), and each demo organisation's verdict on the latest public
 * events. Every row is written as one of the demo organisations (all marked "demo
 * account"), with fixed IDs, so running it again updates instead of duplicating.
 *
 *   npm run seed:content            add or refresh demo content
 *   npm run seed:content -- --reset remove it
 *
 * Run the simulator first (npm run sim -- history 1 2 3) so there are events to judge.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const reset = process.argv.includes("--reset");
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};
/** A stable UUID from a key, so reruns update the same rows. */
const id = (key) => {
  const h = createHash("sha256").update(`afko-demo-content:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

const orgs = must(await db.from("organisations").select("id,short_name"), "organisations");
const org = (prefix) => {
  const o = orgs.find((x) => x.short_name.startsWith(prefix));
  if (!o) throw new Error(`No organisation named ${prefix}…; run npm run seed:accounts first`);
  return o.id;
};
const MINAT = org("MINAT");
const IRGM = org("IRGM");
const UB = org("UB");

const POSTS = [
  { key: "p1", org: IRGM, category: "Update", h: 3, lang: "en", title: "Small tremors recorded near Buea this week", body: "Our stations recorded several small earthquakes on the eastern slopes this week, more than in an ordinary week. Most were too small to feel. Activity like this is common on Mount Cameroon and does not by itself mean an eruption is coming. We keep watching and will post any change here." },
  { key: "p2", org: MINAT, category: "Advisory", h: 5, lang: "en", title: "What to do if you feel shaking", body: "Drop, cover and hold on until the shaking stops. Then move away from walls, windows and slopes. Check on neighbours, especially older people and children. Follow only official instructions, shown on AFKO with the approving organisation's name." },
  { key: "p3", org: MINAT, category: "Advisory", h: 5, lang: "fr", title: "Que faire si vous ressentez une secousse", body: "Baissez-vous, abritez-vous et tenez-vous jusqu’à la fin de la secousse. Éloignez-vous ensuite des murs, des fenêtres et des pentes. Prenez des nouvelles de vos voisins. Suivez uniquement les consignes officielles." },
  { key: "p4", org: UB, category: "Event", h: 30, lang: "en", title: "Seismoscope workshop for school custodians", body: "The geology department trained six school custodians in Buea and Mutengene to read and reset their seismoscopes. Their readings now reach the shared map within the day." },
  { key: "p5", org: IRGM, category: "Update", h: 52, lang: "fr", title: "Activité sismique faible et habituelle", body: "Les stations n’ont enregistré que de petites secousses, habituelles pour le mont Cameroun. Aucun changement du niveau d’alerte." },
];
const CHECKS = [
  { key: "c1", org: IRGM, h: 2, label: "False", rumour: "The volcano will erupt tonight", title: "No, nobody can say the volcano will erupt tonight", body: "No scientist or instrument can predict an eruption to the hour. Our stations show small tremors only. Ignore messages that give a date or time, and follow official alerts on AFKO." },
  { key: "c2", org: UB, h: 6, label: "Misleading", rumour: "Water in Bokwango is poisoned by volcanic gas", title: "Bokwango water: no sign of volcanic gas", body: "A bad smell was reported near a stream in Bokwango. Our team found a blocked drain, not volcanic gas. If you smell rotten eggs and feel dizzy, move away and report it." },
  { key: "c3", org: MINAT, h: 20, label: "True", rumour: "Schools in Buea held an earthquake drill", title: "Yes, schools in Buea held a drill", body: "Civil Protection ran a drop-cover-hold drill in four Buea schools on Tuesday. It was planned, not a response to an event." },
  { key: "c4", org: IRGM, h: 26, label: "Under review", rumour: "New cracks opened on the road to Upper Farms", title: "Cracks near Upper Farms: being checked", body: "We have photos of cracks on the road above Bokwango and are checking whether they are new or old road damage. We will update this check." },
  { key: "c5", org: UB, h: 9, label: "False", rumour: "Le gouvernement va évacuer Buea demain", title: "Non, aucune évacuation de Buea n’est prévue", body: "Aucune évacuation n’a été décidée. Toute décision officielle sera publiée ici et par SMS avec le nom de l’autorité.", lang: "fr" },
];
const RUMOURS = [
  { key: "r1", text: "People are saying the mountain will erupt tonight", quarter: "buea-town", source: "sms", check: "c1", h: 3 },
  { key: "r2", text: "Volcano eruption tonight, tell everyone", quarter: "molyko", source: "web", check: "c1", h: 2.5 },
  { key: "r3", text: "Bokwango water is poisoned by gas from the volcano", quarter: "bokwango", source: "web", check: "c2", h: 8 },
  { key: "r4", text: "Is it true that the gas station in Mile 16 is closed because of cracks?", quarter: "mile-16", source: "sms", h: 1 },
  { key: "r5", text: "Somebody said Limbe beach water became hot", quarter: "limbe-down-beach", source: "web", h: 0.5 },
];

if (reset) {
  const postIds = [...POSTS, ...CHECKS].map((p) => id(p.key));
  must(await db.from("rumour_submissions").delete().in("id", RUMOURS.map((r) => id(r.key))), "rumours");
  must(await db.from("posts").delete().in("id", postIds), "posts");
  must(await db.from("verdicts").delete().like("summary", "%(demo verdict)%"), "verdicts");
  console.log("Demo content removed.");
  process.exit(0);
}

must(
  await db.from("posts").upsert([
    ...POSTS.map((p) => ({ id: id(p.key), organisation_id: p.org, category: p.category, title: p.title, body: p.body, lang: p.lang, published_at: ago(p.h) })),
    ...CHECKS.map((c) => ({ id: id(c.key), organisation_id: c.org, category: "Rumour check", title: c.title, body: c.body, rumour: c.rumour, verdict_label: c.label, lang: c.lang ?? "en", published_at: ago(c.h) })),
  ]),
  "posts",
);
must(
  await db.from("rumour_submissions").upsert(
    RUMOURS.map((r) => ({ id: id(r.key), text: r.text, quarter_id: r.quarter, source: r.source, status: r.check ? "answered" : "new", post_id: r.check ? id(r.check) : null, created_at: ago(r.h) })),
  ),
  "rumours",
);
console.log(`Posts: ${POSTS.length} news, ${CHECKS.length} rumour checks; ${RUMOURS.length} rumours (${RUMOURS.filter((r) => !r.check).length} waiting for a check)`);

// verdicts: each organisation's own view of the latest public events (FR-ORG-07)
const events = must(
  await db.from("events").select("id,area,status,public_status,confidence,t_start").in("public_status", ["Confirmed", "Under review", "Not confirmed"]).order("t_start", { ascending: false }).limit(4),
  "events",
);
const verdicts = [];
for (const [i, e] of events.entries()) {
  const strong = e.public_status === "Confirmed";
  verdicts.push({ event_id: e.id, organisation_id: IRGM, verdict: strong ? "Confirmed" : "Under review", summary: strong ? `Located by our stations near ${e.area ?? "Fako"}. A small earthquake, felt nearby. (demo verdict)` : "Station data still being reviewed. (demo verdict)", published_at: new Date(Date.parse(e.t_start) + 40 * 60_000).toISOString() });
  if (i < 3) verdicts.push({ event_id: e.id, organisation_id: UB, verdict: strong ? "Confirmed" : "Not confirmed", summary: strong ? "Our seismoscopes at the university and Great Soppo moved in the same direction. (demo verdict)" : "Our seismoscopes show no movement. (demo verdict)", published_at: new Date(Date.parse(e.t_start) + 70 * 60_000).toISOString() });
  if (i === 0) verdicts.push({ event_id: e.id, organisation_id: MINAT, verdict: strong ? "Confirmed" : "Under review", summary: "Field teams report no damage. Stay calm and follow official guidance. (demo verdict)", published_at: new Date(Date.parse(e.t_start) + 90 * 60_000).toISOString() });
}
const capped = verdicts.map((v) => ({ ...v, published_at: new Date(Math.min(Date.now(), Date.parse(v.published_at))).toISOString() }));
if (capped.length) must(await db.from("verdicts").upsert(capped, { onConflict: "event_id,organisation_id" }), "verdicts");
console.log(`Verdicts: ${capped.length} on ${events.length} recent public events`);

// public cards: charts each organisation chose (FR-ORG-10)
must(await db.from("organisations").update({ public_charts: ["reports_24h", "intensity_by_area"] }).eq("id", MINAT), "charts");
must(await db.from("organisations").update({ public_charts: ["events_week", "intensity_by_elevation"] }).eq("id", IRGM), "charts");
must(await db.from("organisations").update({ public_charts: ["reports_7d"] }).eq("id", UB), "charts");
// the AFKO operator runs the system and publishes no findings of its own (SRS 2.2)
must(await db.from("organisations").update({ public_charts: [] }).eq("short_name", "AFKO"), "charts");
console.log("Public charts set for MINAT, IRGM and UB (demo); none for the AFKO operator.");
