import "server-only";

/**
 * Sends SMS through Africa's Talking (the sandbox while AT_USERNAME is
 * "sandbox"). With no API key set, nothing is sent and each message is
 * recorded as "not sent", so the rest of the flow still works and is honest.
 *
 * API (from the official africastalking package): POST {base}/version1/messaging,
 * header apikey, form fields username, to (comma separated), message, from,
 * bulkSMSMode=1. Success is HTTP 201 with SMSMessageData.Recipients.
 */
export type SendResult = { phone: string; ok: boolean; status: "sent" | "failed" | "not_sent"; messageId?: string; error?: string };

export function smsProvider(): "africastalking" | "none" {
  return process.env.AT_API_KEY && process.env.AT_USERNAME ? "africastalking" : "none";
}

export function smsSandbox() {
  return (process.env.AT_USERNAME ?? "sandbox") === "sandbox";
}

type Recipient = { number?: string; status?: string; statusCode?: number; messageId?: string };

/**
 * `from`: reply from the shortcode the person texted, so the answer lands in the
 * same conversation on their phone. If Africa's Talking refuses that sender, the
 * message is sent again from the default sender, so a reply is never lost.
 */
export async function sendSms(phones: string[], message: string, from?: string): Promise<SendResult[]> {
  if (!phones.length) return [];
  const sender = from && /^\d{3,8}$/.test(from) ? from : undefined;
  if (sender) {
    const first = await sendBatch(phones, message, sender);
    const retry = first.filter((r) => !r.ok).map((r) => r.phone);
    if (!retry.length) return first;
    const again = new Map((await sendBatch(retry, message)).map((r) => [r.phone, r]));
    return first.map((r) => again.get(r.phone) ?? r);
  }
  return sendBatch(phones, message);
}

async function sendBatch(phones: string[], message: string, from?: string): Promise<SendResult[]> {
  if (smsProvider() === "none") return phones.map((phone) => ({ phone, ok: false, status: "not_sent", error: "No SMS provider set up (AT_API_KEY is empty)." }));

  const base = smsSandbox() ? "https://api.sandbox.africastalking.com" : "https://api.africastalking.com";
  const results: SendResult[] = [];
  for (let i = 0; i < phones.length; i += 100) {
    const batch = phones.slice(i, i + 100);
    const body = new URLSearchParams({ username: process.env.AT_USERNAME!, to: batch.join(","), message, bulkSMSMode: "1" });
    const sender = from ?? process.env.AT_SENDER_ID;
    if (sender) body.set("from", sender);
    try {
      const res = await fetch(`${base}/version1/messaging`, {
        method: "POST",
        headers: { apikey: process.env.AT_API_KEY!, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      const text = await res.text();
      let recipients: Recipient[] = [];
      try {
        recipients = (JSON.parse(text)?.SMSMessageData?.Recipients ?? []) as Recipient[];
      } catch {
        /* not JSON: an error message */
      }
      const byNumber = new Map(recipients.map((r) => [r.number, r]));
      for (const phone of batch) {
        const r = byNumber.get(phone);
        // statusCode 100–102 = processed / sent / queued
        const ok = res.status === 201 && !!r && (r.status === "Success" || (r.statusCode != null && r.statusCode >= 100 && r.statusCode <= 102));
        results.push(ok ? { phone, ok, status: "sent", messageId: r?.messageId } : { phone, ok: false, status: "failed", error: (r?.status ?? `HTTP ${res.status}: ${text.slice(0, 120)}`).slice(0, 200) });
      }
    } catch (e) {
      for (const phone of batch) results.push({ phone, ok: false, status: "failed", error: `Could not reach Africa's Talking: ${(e as Error).message}`.slice(0, 200) });
    }
  }
  return results;
}
