import "server-only";
import webpush from "web-push";
import { decryptPhone } from "@/lib/sms/phone";
import { sendSms, smsProvider } from "@/lib/sms/provider";
import { supabaseAdmin } from "@/lib/supabase/server";
import { pushConfigured } from "./send";

export type StaffKind = "situation" | "drone" | "alert" | "test";

export const STAFF_KIND: Record<StaffKind, { label: string; title: string }> = {
  situation: { label: "Situation noticed", title: "AFKO: situation to check" },
  drone: { label: "Drone survey request", title: "AFKO: drone survey request" },
  alert: { label: "Alert follow-up", title: "AFKO: alert follow-up" },
  test: { label: "Test message", title: "AFKO: test message" },
};

export type StaffResult = {
  recipientId: string;
  name: string;
  push: "sent" | "failed" | "no_device";
  devices: number;
  sms: "sent" | "failed" | "not_sent" | "skipped" | "no_phone";
  notificationId: string | null;
};

/**
 * Sends one staff alert to each recipient:
 * 1. a phone notification to every device they turned on (arrives with the app closed);
 * 2. an SMS to their backup number when no device could be reached, or when asked.
 * Each send is recorded in staff_notifications; opening it marks it seen.
 */
export async function notifyStaff(input: {
  sender: { id: string; label: string };
  recipientIds: string[];
  kind: StaffKind;
  body: string;
  eventId: string | null;
  alsoSms: boolean;
}): Promise<StaffResult[]> {
  const db = supabaseAdmin();
  const ids = [...new Set(input.recipientIds)];
  const [profiles, devices, contacts] = await Promise.all([
    db.from("profiles").select("id,full_name,organisation_id").in("id", ids),
    db.from("staff_devices").select("id,profile_id,endpoint,p256dh,auth").in("profile_id", ids),
    db.from("staff_contacts").select("profile_id,phone_enc").in("profile_id", ids),
  ]);
  if (profiles.error) throw new Error(`Could not load recipients: ${profiles.error.message}`);
  if (pushConfigured())
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://afko-rouge.vercel.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);

  const title = STAFF_KIND[input.kind].title;
  return Promise.all(
    (profiles.data ?? []).map(async (p): Promise<StaffResult> => {
      const name = p.full_name || "Member";
      // the record first, so the notification can link to it
      const { data: row, error } = await db
        .from("staff_notifications")
        .insert({
          sender_id: input.sender.id,
          sender_label: input.sender.label,
          recipient_id: p.id,
          recipient_label: name,
          recipient_org: p.organisation_id,
          kind: input.kind,
          title,
          body: input.body,
          event_id: input.eventId,
          push_status: "no_device",
          sms_status: "skipped",
        })
        .select("id")
        .single();
      if (error || !row) throw new Error(`Could not record the staff alert: ${error?.message}`);

      const mine = (devices.data ?? []).filter((d) => d.profile_id === p.id);
      let reached = 0;
      if (pushConfigured() && mine.length) {
        const payload = JSON.stringify({
          title,
          body: `${input.body} From ${input.sender.label}.`,
          level: input.kind === "alert" || input.kind === "situation" ? "red" : "yellow",
          tag: `afko-staff-${row.id}`,
          url: `/portal/notifications?open=${row.id}`,
          audience: "staff",
        });
        await Promise.all(
          mine.map(async (d) => {
            try {
              await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload, { TTL: 24 * 3600, urgency: "high" });
              reached++;
              await db.from("staff_devices").update({ last_sent_at: new Date().toISOString() }).eq("id", d.id);
            } catch (e) {
              const status = (e as { statusCode?: number }).statusCode;
              if (status === 404 || status === 410) await db.from("staff_devices").delete().eq("id", d.id); // device gone
            }
          }),
        );
      }
      const push: StaffResult["push"] = !mine.length || !pushConfigured() ? "no_device" : reached ? "sent" : "failed";

      // SMS backup: no device reached, or the sender asked for it
      let sms: StaffResult["sms"] = "skipped";
      if (!reached || input.alsoSms) {
        const contact = (contacts.data ?? []).find((c) => c.profile_id === p.id);
        if (!contact) sms = "no_phone";
        else {
          const text = `${title}. ${input.body} From ${input.sender.label}. Open the AFKO portal for details.`.slice(0, 459);
          const [r] = await sendSms([decryptPhone(contact.phone_enc)], text);
          sms = smsProvider() === "none" ? "not_sent" : (r?.status ?? "failed");
        }
      }
      await db.from("staff_notifications").update({ push_status: push, push_devices: reached, sms_status: sms }).eq("id", row.id);
      return { recipientId: p.id, name, push, devices: reached, sms, notificationId: row.id };
    }),
  );
}
