import "server-only";
import webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase/server";

type Level = "green" | "yellow" | "red";

export function pushConfigured() {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

const TITLE = {
  en: { green: "AFKO: Normal", yellow: "AFKO WATCH (yellow)", red: "AFKO DANGER (red)" },
  fr: { green: "AFKO : Normal", yellow: "AFKO VIGILANCE (jaune)", red: "AFKO DANGER (rouge)" },
};

/**
 * FR-ALR-04: sends an approved alert (or its end) as a phone notification to every
 * browser subscribed to one of the quarters, and to every phone following all of Fako
 * (the installed app's default). Works with the AFKO page closed, as long
 * as the phone has some data. Dead subscriptions (404/410) are removed.
 * Returns one result per subscription, recorded as push deliveries.
 */
export async function pushAlert(
  alertId: string,
  kind: "alert" | "ended",
  quarterIds: string[],
  level: Level,
  body: { en: string; fr: string },
): Promise<{ id: string; ok: boolean; error?: string }[]> {
  if (!pushConfigured()) return [];
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://afko-rouge.vercel.app", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const db = supabaseAdmin();
  const cols = "id,endpoint,p256dh,auth,lang";
  const [{ data: byQuarter }, { data: allFako }] = await Promise.all([
    quarterIds.length ? db.from("push_subscriptions").select(cols).in("quarter_id", quarterIds) : Promise.resolve({ data: [] as { id: string; endpoint: string; p256dh: string; auth: string; lang: string }[] }),
    db.from("push_subscriptions").select(cols).is("quarter_id", null),
  ]);
  const subs = [...(byQuarter ?? []), ...(allFako ?? [])];
  // one notification per browser, even if it follows several of the quarters
  const byEndpoint = new Map(subs.map((s) => [s.endpoint, s]));
  const results = await Promise.all(
    [...byEndpoint.values()].map(async (s) => {
      const lang = s.lang === "fr" ? "fr" : "en";
      const payload = JSON.stringify({
        title: kind === "ended" ? (lang === "fr" ? "AFKO : alerte terminée" : "AFKO: alert ended") : TITLE[lang][level],
        body: body[lang],
        level: kind === "ended" ? "green" : level,
        tag: `afko-alert-${alertId}`,
        url: "/cases",
      });
      try {
        // Danger is delivered at once even to a phone saving battery; it expires after 12 hours
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600, urgency: level === "red" ? "high" : "normal" });
        await db.from("push_subscriptions").update({ last_sent_at: new Date().toISOString(), failures: 0 }).eq("endpoint", s.endpoint);
        return { id: s.id, ok: true };
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
        return { id: s.id, ok: false, error: `push ${status ?? "error"}` };
      }
    }),
  );
  return results;
}
