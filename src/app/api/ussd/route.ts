/**
 * USSD callback from Africa's Talking (FR-SMS-04).
 * Form fields: sessionId, serviceCode, phoneNumber, text ("1*2*3", everything typed so far).
 * Reply: plain text starting with "CON " (show and wait) or "END " (show and close).
 */
import { after } from "next/server";
import { runFusion } from "@/lib/fusion/run";
import { normalisePhone } from "@/lib/sms/phone";
import { handleUssd } from "@/lib/sms/ussd-handle";
import { fields, tokenOk } from "@/lib/sms/webhook";

const plain = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

export async function POST(request: Request) {
  if (!tokenOk(request)) return plain("Forbidden", 403);
  const f = await fields(request);
  const phone = normalisePhone(f.phoneNumber ?? "");
  if (!phone || !f.sessionId) return plain("END AFKO could not read your number. Please try again.");
  try {
    const { response, fusion } = await handleUssd(f.sessionId.slice(0, 100), phone, (f.text ?? "").slice(0, 200));
    if (fusion) after(() => runFusion(fusion.fromMs, fusion.toMs, "USSD report").catch((e) => console.error("[fusion]", e)));
    return plain(response);
  } catch (e) {
    console.error("[ussd]", (e as Error).message);
    return plain("END AFKO is busy. Please try again in a moment. / AFKO est occupe, reessayez.");
  }
}
