/**
 * Incoming SMS from Africa's Talking (FR-SMS-01..03, -05, -06).
 * Fields: from, to, text, id, linkId, date. Replies by SMS to the sender.
 */
import { after } from "next/server";
import { runFusion } from "@/lib/fusion/run";
import { handleSms, logOutgoing } from "@/lib/sms/handle";
import { normalisePhone } from "@/lib/sms/phone";
import { sendSms, smsProvider } from "@/lib/sms/provider";
import { fields, tokenOk } from "@/lib/sms/webhook";

export async function POST(request: Request) {
  if (!tokenOk(request)) return new Response("Forbidden", { status: 403 });
  const f = await fields(request);
  const phone = normalisePhone(f.from ?? "");
  const text = (f.text ?? "").slice(0, 480);
  if (!phone) return new Response("Bad sender", { status: 400 });

  let handled;
  try {
    handled = await handleSms(phone, text, { providerId: f.id || undefined });
  } catch (e) {
    console.error("[sms inbound]", (e as Error).message);
    return new Response("Try again", { status: 503 }); // the provider retries
  }
  if (!handled) return new Response("OK"); // already answered

  const { reply, fusion } = handled;
  after(async () => {
    const [r] = await sendSms([phone], reply, (f.to ?? "").trim()); // reply from the shortcode they texted
    await logOutgoing(phone, reply, { reply_to: f.id ?? null, status: r?.status, provider: smsProvider(), error: r?.error });
    if (fusion) await runFusion(fusion.fromMs, fusion.toMs, "SMS report").catch((e) => console.error("[fusion]", e));
  });
  return new Response("OK");
}
