"use server";

import { revalidatePath } from "next/cache";
import { audit, memberFor } from "@/lib/auth/dal";
import { notifyStaff, STAFF_KIND, type StaffKind, type StaffResult } from "@/lib/push/staff";
import { encryptPhone, maskPhone, normalisePhone } from "@/lib/sms/phone";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { FormState } from "./actions";

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function summary(results: StaffResult[]) {
  return results
    .map((r) => {
      const push = r.push === "sent" ? `notification on ${r.devices} device${r.devices === 1 ? "" : "s"}` : r.push === "failed" ? "notification failed" : "no device turned on";
      const sms = { sent: " + SMS sent", failed: " + SMS failed", not_sent: " + SMS not sent (no provider)", no_phone: " (no backup phone)", skipped: "" }[r.sms];
      return `${r.name}: ${push}${sms}`;
    })
    .join(" · ");
}

/** Send a staff alert to the chosen members. */
export async function sendStaffAlert(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("notify_staff");
  if ("error" in r) return r;
  const m = r.member;
  const recipientIds = [...new Set(fd.getAll("recipient").map(String))].filter((x) => UUID.test(x)).slice(0, 50);
  const kind = str(fd, "kind", 20) as StaffKind;
  const body = str(fd, "body", 400);
  const eventId = str(fd, "eventId", 40);
  if (!recipientIds.length) return { error: "Choose at least one person." };
  if (!(kind in STAFF_KIND)) return { error: "Choose what the alert is about." };
  if (body.length < 5) return { error: "Write why you are sending this (at least a few words)." };
  if (eventId && !UUID.test(eventId)) return { error: "Unknown event." };

  // recipients must be members of an organisation that is not suspended (or AFKO operators)
  const { data: ok } = await supabaseAdmin().from("profiles").select("id,is_super_admin,organisations(suspended)").in("id", recipientIds);
  const allowed = (ok ?? []).filter((p) => p.is_super_admin || !(p.organisations as unknown as { suspended: boolean } | null)?.suspended).map((p) => p.id);
  if (!allowed.length) return { error: "None of the chosen people can receive alerts." };

  const results = await notifyStaff({
    sender: { id: m.id, label: m.org ? `${m.fullName} (${m.org.shortName})` : m.fullName },
    recipientIds: allowed,
    kind,
    body,
    eventId: eventId || null,
    alsoSms: fd.get("alsoSms") === "on",
  });
  await audit(m, "staff.notified", { type: "staff_notification", id: results[0]?.notificationId ?? "" }, { kind, recipients: results.length, event_id: eventId || undefined });
  revalidatePath("/portal/notifications");
  return { ok: `Sent. ${summary(results)}` };
}

/** A member sends a test alert to their own devices (and phone if none is on). */
export async function sendSelfTest(): Promise<FormState> {
  const r = await memberFor();
  if ("error" in r) return r;
  const m = r.member;
  const results = await notifyStaff({
    sender: { id: m.id, label: "AFKO test" },
    recipientIds: [m.id],
    kind: "test",
    body: "This is a test. If you see it as a notification, staff alerts work on this device.",
    eventId: null,
    alsoSms: false,
  });
  revalidatePath("/portal/notifications");
  return { ok: summary(results) };
}

/** A member's backup phone for SMS when no device can be reached. Empty removes it. */
export async function saveStaffPhone(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor();
  if ("error" in r) return r;
  const raw = str(fd, "phone", 30);
  const db = supabaseAdmin();
  if (!raw) {
    await db.from("staff_contacts").delete().eq("profile_id", r.member.id);
    revalidatePath("/portal/notifications");
    return { ok: "Backup phone removed." };
  }
  const phone = normalisePhone(raw);
  if (!phone) return { error: "Enter a phone number with its country code, for example +237 6XX XXX XXX." };
  const { error } = await db
    .from("staff_contacts")
    .upsert({ profile_id: r.member.id, phone_enc: encryptPhone(phone), phone_masked: maskPhone(phone), updated_at: new Date().toISOString() });
  if (error) return { error: `Could not save: ${error.message}` };
  await audit(r.member, "staff.phone_saved", { type: "profile", id: r.member.id });
  revalidatePath("/portal/notifications");
  return { ok: `Saved: ${maskPhone(phone)}. If none of your devices can be reached, alerts come by SMS.` };
}
