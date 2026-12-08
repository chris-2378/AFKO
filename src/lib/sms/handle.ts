import "server-only";
import { elevationAt } from "@/lib/map/elevation";
import { randomUUID } from "node:crypto";
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { supabaseAdmin } from "@/lib/supabase/server";
import { mainQuarter, parseSms, type Parsed, type Place } from "./parse";
import { encryptPhone, maskPhone, phoneHash } from "./phone";
import { sms } from "./text";

const TEN_MIN = 10 * 60_000;
const IN_LIMIT = 10; // messages per phone per 10 minutes

export type Handled = { reply: string; intent: Parsed["intent"]; fusion?: { fromMs: number; toMs: number } };

/**
 * One incoming SMS → what AFKO does and the reply to send (FR-SMS-01..03, -05, -06).
 * `phone` is already normalised. The caller sends the reply and runs fusion.
 */
export async function handleSms(phone: string, text: string, opts: { providerId?: string; via?: string } = {}): Promise<Handled | null> {
  const db = supabaseAdmin();
  const hash = phoneHash(phone);
  const masked = maskPhone(phone);

  // the provider may retry a callback: answer each message once
  if (opts.providerId) {
    const { data } = await db.from("sms_messages").select("id").eq("direction", "in").eq("provider_id", opts.providerId).limit(1);
    if (data?.length) return null;
  }

  const p = parseSms(text);
  const { count } = await db
    .from("sms_messages")
    .select("id", { count: "exact", head: true })
    .eq("direction", "in")
    .eq("phone_hash", hash)
    .gte("created_at", new Date(Date.now() - TEN_MIN).toISOString());
  const limited = (count ?? 0) >= IN_LIMIT;

  await db.from("sms_messages").insert({
    direction: "in",
    phone_hash: hash,
    phone_masked: masked,
    text: text.slice(0, 480),
    intent: limited ? "limited" : p.intent,
    lang: p.lang,
    details: { via: opts.via ?? "sms", place: "place" in p ? p.place?.label ?? null : null },
    provider_id: opts.providerId ?? null,
  });
  if (limited) return { reply: sms.tooMany(p.lang), intent: p.intent };

  switch (p.intent) {
    case "report":
      return report(p, hash);
    case "join":
      return join(p.place, p.lang, phone, hash, masked);
    case "stop":
      return stop(p.place, p.lang, hash);
    case "status":
      return { reply: await statusText(p.place, p.lang), intent: "status" };
    case "confirm":
      return confirm(p.lang, hash);
    case "rumour":
      return rumour(p, hash);
    default:
      return { reply: sms.help(p.lang), intent: p.intent };
  }
}

// ---------------------------------------------------------------- report (FR-SMS-01, -03)

async function report(p: Extract<Parsed, { intent: "report" }>, hash: string): Promise<Handled> {
  if (!p.place) return { reply: sms.reportNoPlace(p.lang), intent: "report" };
  const q = QUARTER_BY_ID[mainQuarter(p.place)];
  const saved = await saveReport({
    hash,
    quarterId: q.id,
    townOnly: p.place.town,
    type: p.type,
    mmi: p.mmi,
    minutesAgo: p.minutesAgo,
    channel: "sms",
    measurement: { strength: p.strength, sounds: p.sounds, lang: p.lang },
  });
  return { reply: sms.reportOk(p, p.place.town ? p.place.label : q.name, saved.corrected), intent: "report", fusion: saved.fusion };
}

/**
 * One public report from SMS or USSD as an evidence record (SRS 5.1).
 * FR-FIL-02 / FR-SMS-03: a second report from the same phone within 10 minutes corrects the first.
 * `id` makes a retried USSD session save once.
 */
export async function saveReport(r: {
  hash: string;
  quarterId: string;
  townOnly: boolean;
  type: string;
  mmi: number | null;
  minutesAgo: number;
  channel: "sms" | "ussd";
  measurement: Record<string, unknown>;
  id?: string;
}) {
  const db = supabaseAdmin();
  const q = QUARTER_BY_ID[r.quarterId];
  const now = Date.now();
  const happened = now - r.minutesAgo * 60_000;
  if (r.id) {
    const { data } = await db.from("evidence").select("id").eq("id", r.id).maybeSingle();
    if (data) return { corrected: false, duplicate: true, fusion: undefined };
  }
  const { data: previous } = await db
    .from("evidence")
    .select("id")
    .eq("source", "report")
    .eq("reporter_hash", r.hash)
    .gte("received_at", new Date(now - TEN_MIN).toISOString())
    .order("received_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await db.from("evidence").insert({
    id: r.id ?? randomUUID(),
    source: "report",
    source_ref: r.channel,
    lat: q.lat,
    lon: q.lon,
    // a town name alone is much less precise than a quarter
    location_uncertainty_m: r.townOnly ? 4000 : q.radiusM,
    elevation_m: elevationAt(q.lat, q.lon),
    quarter_id: q.id,
    t_earliest: new Date(happened - 10 * 60_000).toISOString(),
    t_latest: new Date(Math.min(happened + 5 * 60_000, now)).toISOString(),
    clock_source: "network",
    intensity_mmi: r.mmi,
    measurement: { type: r.type, location_method: r.townOnly ? "town" : "quarter", ...r.measurement },
    trust: 1,
    quality: "ok",
    reporter_hash: r.hash,
    channel: r.channel,
    corrects_id: previous?.id ?? null,
  });
  if (error && error.code !== "23505") throw new Error(`Report not saved: ${error.message}`);
  return { corrected: !!previous, duplicate: false, fusion: { fromMs: happened - 15 * 60_000, toMs: happened + 5 * 60_000 } };
}

// ---------------------------------------------------------------- alerts by SMS (FR-SMS-06)

export async function join(place: Place | null, lang: "en" | "fr", phone: string, hash: string, masked: string): Promise<Handled> {
  if (!place) return { reply: sms.joinNoPlace(lang), intent: "join" };
  const db = supabaseAdmin();
  const enc = encryptPhone(phone);
  // keep relay rows as relays (a chief who also sends JOIN stays a relay)
  const { data: existing } = await db.from("sms_subscribers").select("quarter_id,kind").eq("phone_hash", hash);
  const relayIn = new Set((existing ?? []).filter((r) => r.kind === "relay").map((r) => r.quarter_id));
  const rows = place.quarterIds
    .filter((id) => !relayIn.has(id))
    .map((quarter_id) => ({ phone_hash: hash, phone_enc: enc, phone_masked: masked, quarter_id, lang, active: true, kind: "subscriber" }));
  if (rows.length) {
    const { error } = await db.from("sms_subscribers").upsert(rows, { onConflict: "phone_hash,quarter_id" });
    if (error) throw new Error(`Subscription not saved: ${error.message}`);
  }
  // a later JOIN also sets the language of every alert to this number
  await db.from("sms_subscribers").update({ lang }).eq("phone_hash", hash);
  return { reply: sms.joined(place.label, lang), intent: "join" };
}

export async function stop(place: Place | null, lang: "en" | "fr", hash: string): Promise<Handled> {
  const db = supabaseAdmin();
  let q = db.from("sms_subscribers").update({ active: false }).eq("phone_hash", hash).eq("active", true);
  if (place) q = q.in("quarter_id", place.quarterIds);
  const { data, error } = await q.select("id");
  if (error) throw new Error(`Unsubscribe failed: ${error.message}`);
  return { reply: data?.length ? sms.stopped(place?.label ?? null, lang) : sms.notSubscribed(lang), intent: "stop" };
}

// ---------------------------------------------------------------- status (FR-SMS-05)

export async function currentAlert() {
  const { data } = await supabaseAdmin()
    .from("alerts")
    .select("id,level,areas,message,decided_at,organisations:decided_by_org(short_name)")
    .eq("status", "approved")
    .order("decided_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const org = (data.organisations as unknown as { short_name: string } | null)?.short_name ?? "an authorised organisation";
  return { id: data.id as string, level: data.level as "green" | "yellow" | "red", areas: (data.areas ?? []) as string[], message: data.message as string, org, at: data.decided_at as string };
}

export async function statusText(place: Place | null, lang: "en" | "fr") {
  const a = await currentAlert();
  const areaIds = new Set((a?.areas ?? []).map((name) => Object.values(QUARTER_BY_ID).find((q) => q.name === name)?.id));
  const covered = !!a && (!place || place.quarterIds.some((id) => areaIds.has(id)));
  return sms.status(a, place?.label ?? null, covered, lang);
}

// ---------------------------------------------------------------- receipt (FR-ALR-04)

async function confirm(lang: "en" | "fr", hash: string): Promise<Handled> {
  const db = supabaseAdmin();
  const { data: subs } = await db.from("sms_subscribers").select("id").eq("phone_hash", hash);
  const ids = (subs ?? []).map((s) => s.id);
  if (!ids.length) return { reply: sms.nothingToConfirm(lang), intent: "confirm" };
  const { data } = await db
    .from("alert_deliveries")
    .update({ status: "confirmed", confirmed_at: new Date().toISOString() })
    .in("subscriber_id", ids)
    .in("status", ["sent", "delivered", "not_sent"])
    .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString())
    .select("id");
  return { reply: data?.length ? sms.confirmed(lang) : sms.nothingToConfirm(lang), intent: "confirm" };
}

// ---------------------------------------------------------------- rumours (FR-ORG-09)

async function rumour(p: Extract<Parsed, { intent: "rumour" }>, hash: string): Promise<Handled> {
  if (p.text.length < 3) return { reply: sms.rumourEmpty(p.lang), intent: "rumour" };
  const { error } = await supabaseAdmin()
    .from("rumour_submissions")
    .insert({ text: p.text.slice(0, 500), quarter_id: p.place ? mainQuarter(p.place) : null, source: "sms", reporter_hash: hash });
  if (error) throw new Error(`Rumour not saved: ${error.message}`);
  return { reply: sms.rumourOk(p.lang), intent: "rumour" };
}

/** Log an outgoing SMS (masked) next to the incoming ones. */
export async function logOutgoing(phone: string, text: string, details: Record<string, unknown>) {
  await supabaseAdmin()
    .from("sms_messages")
    .insert({ direction: "out", phone_hash: phoneHash(phone), phone_masked: maskPhone(phone), text, details });
}
