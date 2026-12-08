"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { audit, memberFor } from "@/lib/auth/dal";
import { runFusion } from "@/lib/fusion/run";
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { handleSms, logOutgoing } from "@/lib/sms/handle";
import { encryptPhone, maskPhone, normalisePhone, phoneHash } from "@/lib/sms/phone";
import { handleUssd } from "@/lib/sms/ussd-handle";
import { supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";
import type { FormState } from "./actions";

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const VERDICTS = ["Confirmed", "Under review", "Not confirmed", "False alarm"] as const;
const LABELS = ["True", "False", "Misleading", "Under review"] as const;
const CATEGORIES = ["Update", "Advisory", "Event"] as const;

const publicPages = () => {
  revalidatePath("/news");
  revalidatePath("/cases");
};

// ---------------------------------------------------------------- verdicts (FR-ORG-07, FR-PUB-03/04)

export async function publishVerdict(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("publish_verdict");
  if ("error" in r) return r;
  const m = r.member;
  const eventId = str(fd, "eventId", 40);
  const verdict = str(fd, "verdict", 20) as (typeof VERDICTS)[number];
  const summary = str(fd, "summary", 600);
  if (!VERDICTS.includes(verdict)) return { error: "Choose a verdict." };
  if (summary.length < 10) return { error: "Explain the verdict in a sentence or two for the public." };

  // as the member: row-level security allows only their own organisation's verdict
  const { error } = await (await supabaseSession())
    .from("verdicts")
    .upsert(
      { event_id: eventId, organisation_id: m.org!.id, author_id: m.id, verdict, summary, published_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { onConflict: "event_id,organisation_id" },
    );
  if (error) return { error: `Could not publish: ${error.message}` };
  await audit(m, "verdict.published", { type: "event", id: eventId }, { verdict });
  publicPages();
  // the form folds away once a verdict exists, so confirm at page level
  redirect(`/portal/findings?done=${encodeURIComponent(verdict)}`);
}

// ---------------------------------------------------------------- news and rumour checks (FR-ORG-08, -09)

export async function publishPost(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("publish_news");
  if ("error" in r) return r;
  const m = r.member;
  const category = str(fd, "category", 20) as (typeof CATEGORIES)[number];
  const title = str(fd, "title", 140);
  const body = str(fd, "body", 3000);
  const lang = str(fd, "lang", 2) === "fr" ? "fr" : "en";
  if (!CATEGORIES.includes(category)) return { error: "Choose a category." };
  if (title.length < 5) return { error: "Write a title." };
  if (body.length < 10) return { error: "Write the post." };
  // organisation_id always comes from the session, never from the form: posting as another organisation is impossible
  const { data, error } = await (await supabaseSession())
    .from("posts")
    .insert({ organisation_id: m.org!.id, author_id: m.id, category, title, body, lang })
    .select("id")
    .single();
  if (error) return { error: `Could not publish: ${error.message}` };
  await audit(m, "post.published", { type: "post", id: data.id }, { category, title });
  publicPages();
  revalidatePath("/portal/news");
  return { ok: `Published on the AFKO news page under ${m.org!.shortName}.` };
}

export async function answerRumour(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("publish_news");
  if ("error" in r) return r;
  const m = r.member;
  const ids = fd.getAll("submissionId").map(String).filter((s) => /^[0-9a-f-]{36}$/.test(s)).slice(0, 200);
  const rumour = str(fd, "rumour", 300);
  const label = str(fd, "label", 20) as (typeof LABELS)[number];
  const body = str(fd, "body", 2000);
  if (rumour.length < 5) return { error: "Write the rumour in plain words." };
  if (!LABELS.includes(label)) return { error: "Choose a verdict: True, False, Misleading or Under review." };
  if (body.length < 10) return { error: "Explain the verdict for the public." };

  const db = await supabaseSession();
  const { data, error } = await db
    .from("posts")
    .insert({ organisation_id: m.org!.id, author_id: m.id, category: "Rumour check", title: rumour, rumour, verdict_label: label, body })
    .select("id")
    .single();
  if (error) return { error: `Could not publish: ${error.message}` };
  if (ids.length) {
    await db
      .from("rumour_submissions")
      .update({ status: label === "Under review" ? "checking" : "answered", post_id: data.id, answered_at: new Date().toISOString() })
      .in("id", ids);
  }
  await audit(m, "rumour.checked", { type: "post", id: data.id }, { label, rumour, submissions: ids.length });
  publicPages();
  revalidatePath("/portal/news");
  redirect(`/portal/news?done=${label === "Under review" ? "review" : "checked"}`);
}

export async function dismissRumour(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("publish_news");
  if ("error" in r) return r;
  const ids = fd.getAll("submissionId").map(String).filter((s) => /^[0-9a-f-]{36}$/.test(s)).slice(0, 200);
  if (!ids.length) return { error: "Nothing to dismiss." };
  const { error } = await (await supabaseSession()).from("rumour_submissions").update({ status: "dismissed" }).in("id", ids);
  if (error) return { error: error.message };
  await audit(r.member, "rumour.dismissed", undefined, { submissions: ids.length });
  revalidatePath("/portal/news");
  redirect("/portal/news?done=dismissed");
}

export async function deletePost(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("publish_news");
  if ("error" in r) return r;
  const id = str(fd, "postId", 40);
  const db = await supabaseSession();
  await db.from("rumour_submissions").update({ status: "new", post_id: null, answered_at: null }).eq("post_id", id);
  const { data, error } = await db.from("posts").delete().eq("id", id).eq("organisation_id", r.member.org!.id).select("id,title");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Post not found in your organisation." };
  await audit(r.member, "post.deleted", { type: "post", id }, { title: data[0].title });
  publicPages();
  redirect("/portal/news?done=deleted");
}

// ---------------------------------------------------------------- SMS (FR-ALR-04, FR-SMS-07)

/** Community relays (chiefs, quarter heads) get every alert for their quarter and confirm by replying OK. */
export async function addRelay(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("super_admin");
  if ("error" in r) return r;
  const phone = normalisePhone(str(fd, "phone", 30));
  const label = str(fd, "label", 80);
  const quarterId = str(fd, "quarterId", 40);
  const lang = str(fd, "lang", 2) === "fr" ? "fr" : "en";
  if (!phone) return { error: "Enter a phone number, for example +237 6XX XXX XXX." };
  if (label.length < 3) return { error: "Enter who this relay is, for example Chief of Great Soppo." };
  if (!QUARTER_BY_ID[quarterId]) return { error: "Choose a quarter." };
  const hash = phoneHash(phone);
  const { error } = await supabaseAdmin()
    .from("sms_subscribers")
    .upsert(
      { phone_hash: hash, phone_enc: encryptPhone(phone), phone_masked: maskPhone(phone), quarter_id: quarterId, lang, active: true, kind: "relay", label },
      { onConflict: "phone_hash,quarter_id" },
    );
  if (error) return { error: error.message };
  await audit(r.member, "relay.added", { type: "quarter", id: quarterId }, { label, phone: maskPhone(phone) });
  revalidatePath("/portal/sms");
  return { ok: `${label} will receive alerts for ${QUARTER_BY_ID[quarterId].name}.` };
}

export async function removeRelay(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("super_admin");
  if ("error" in r) return r;
  const id = str(fd, "relayId", 40);
  const { data, error } = await supabaseAdmin().from("sms_subscribers").update({ active: false }).eq("id", id).eq("kind", "relay").select("label");
  if (error) return { error: error.message };
  await audit(r.member, "relay.removed", { type: "relay", id }, { label: data?.[0]?.label });
  revalidatePath("/portal/sms");
  return { ok: "Relay removed." };
}

/**
 * Test phone: the same handling as a real incoming SMS, with the reply shown
 * here (and not sent). For demos and checks when no provider is connected.
 */
export async function testSms(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("super_admin");
  if ("error" in r) return r;
  const phone = normalisePhone(str(fd, "phone", 30));
  const text = str(fd, "text", 480);
  if (!phone) return { error: "Enter a phone number, for example +237 6XX XXX XXX." };
  if (!text) return { error: "Write a message." };
  try {
    const h = await handleSms(phone, text, { via: "portal-test" });
    if (!h) return { error: "Already answered." };
    await logOutgoing(phone, h.reply, { reply_to: "portal-test", status: "shown_in_portal" });
    if (h.fusion) {
      const f = h.fusion;
      after(() => runFusion(f.fromMs, f.toMs, "SMS report (test phone)").catch((e) => console.error("[fusion]", e)));
    }
    revalidatePath("/portal/sms");
    return { ok: h.reply };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** USSD test phone: one step of a session, handled exactly like the Africa's Talking callback. */
export async function testUssd(sessionId: string, phoneRaw: string, text: string): Promise<{ response?: string; error?: string }> {
  const r = await memberFor("super_admin");
  if ("error" in r) return r;
  const phone = normalisePhone(phoneRaw);
  if (!phone) return { error: "Enter a phone number, for example +237 6XX XXX XXX." };
  if (!/^[\w-]{8,60}$/.test(sessionId)) return { error: "Bad session." };
  try {
    const { response, fusion } = await handleUssd(`portal-${sessionId}`, phone, text.slice(0, 200));
    if (fusion) after(() => runFusion(fusion.fromMs, fusion.toMs, "USSD report (test phone)").catch((e) => console.error("[fusion]", e)));
    if (response.startsWith("END")) revalidatePath("/portal/sms");
    return { response };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
