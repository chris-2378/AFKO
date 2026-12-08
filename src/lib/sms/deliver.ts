import "server-only";
import { QUARTERS } from "@/lib/map/quarters";
import { supabaseAdmin } from "@/lib/supabase/server";
import { pushAlert } from "@/lib/push/send";
import { logOutgoing } from "./handle";
import { decryptPhone } from "./phone";
import { sendSms, smsProvider } from "./provider";
import { sms } from "./text";

type Level = "green" | "yellow" | "red";

/**
 * FR-ALR-04, FR-SMS-07: an approved alert goes to the public app, as a phone
 * notification to browsers that turned alerts on, and by SMS to
 * subscribers and community relays in the affected quarters (every relay for
 * Danger). "ended" tells the same people the alert is over. Each message gets
 * a delivery record; relays and subscribers reply OK to confirm receipt.
 */
export async function deliverAlert(alertId: string, kind: "alert" | "ended") {
  const db = supabaseAdmin();
  const { data: a, error } = await db
    .from("alerts")
    .select("id,level,areas,message,organisations:decided_by_org(short_name)")
    .eq("id", alertId)
    .single();
  if (error || !a) throw new Error(`Alert ${alertId} not found: ${error?.message}`);
  const alert = {
    level: a.level as Level,
    areas: (a.areas ?? []) as string[],
    message: a.message as string,
    org: (a.organisations as unknown as { short_name: string } | null)?.short_name ?? "an authorised organisation",
  };

  // the public app has it as soon as it is approved
  await db.from("alert_deliveries").insert({ alert_id: alertId, channel: "app", kind, status: "sent", sent_at: new Date().toISOString(), provider: "app" });

  const quarterIds = QUARTERS.filter((q) => alert.areas.includes(q.name)).map((q) => q.id);

  // phone notifications (Web Push) to browsers following these quarters; Danger also
  // reaches every quarter, like the relays. Works with the AFKO page closed.
  try {
    const pushQuarters = alert.level === "red" ? QUARTERS.map((q) => q.id) : quarterIds;
    const body = {
      en: kind === "alert" ? `${alert.message} Areas: ${alert.areas.join(", ")}. Approved by ${alert.org}.` : `The alert for ${alert.areas.join(", ")} has ended. Decided by ${alert.org}.`,
      fr: kind === "alert" ? sms.alert(alert, "fr").replace(/ Repondez OK pour confirmer\.$/, "") : sms.ended(alert, "fr"),
    };
    const pushed = await pushAlert(alertId, kind, pushQuarters, alert.level, body);
    if (pushed.length) {
      const now = new Date().toISOString();
      await db.from("alert_deliveries").insert(
        pushed.map((r) => ({ alert_id: alertId, channel: "push", kind, status: r.ok ? "sent" : "failed", sent_at: r.ok ? now : null, provider: "webpush", error: r.error ?? null })),
      );
    }
  } catch (e) {
    console.error("[push alert]", (e as Error).message);
  }
  const { data: subs } = await db
    .from("sms_subscribers")
    .select("id,phone_hash,phone_enc,phone_masked,quarter_id,lang,kind,label")
    .eq("active", true)
    .not("phone_enc", "is", null);
  const chosen = new Map<string, NonNullable<typeof subs>[number]>(); // one SMS per phone
  for (const s of subs ?? []) {
    const inArea = quarterIds.includes(s.quarter_id);
    const wanted = inArea || (s.kind === "relay" && alert.level === "red");
    if (!wanted) continue;
    const prev = chosen.get(s.phone_hash);
    if (!prev || (s.kind === "relay" && prev.kind !== "relay")) chosen.set(s.phone_hash, s);
  }

  const provider = smsProvider();
  for (const lang of ["en", "fr"] as const) {
    const group = [...chosen.values()].filter((s) => (s.lang ?? "en") === lang);
    if (!group.length) continue;
    const text = kind === "alert" ? sms.alert(alert, lang) : sms.ended(alert, lang);
    const phones = new Map(group.map((s) => [decryptPhone(s.phone_enc!), s]));
    const results = await sendSms([...phones.keys()], text);
    const now = new Date().toISOString();
    await db.from("alert_deliveries").insert(
      results.map((r) => {
        const s = phones.get(r.phone)!;
        return {
          alert_id: alertId,
          channel: s.kind === "relay" ? "relay" : "sms",
          kind,
          subscriber_id: s.id,
          recipient_hash: s.phone_hash,
          recipient_masked: s.phone_masked,
          recipient_label: s.kind === "relay" ? s.label : null,
          status: r.status,
          sent_at: r.status === "sent" ? now : null,
          provider,
          provider_message_id: r.messageId ?? null,
          error: r.error ?? null,
        };
      }),
    );
    for (const r of results) await logOutgoing(r.phone, text, { alert_id: alertId, kind, status: r.status, provider });
  }
  return chosen.size;
}
