import "server-only";
import { timingSafeEqual } from "node:crypto";

export function smsWebhookConfigured() {
  return Buffer.byteLength(process.env.SMS_WEBHOOK_TOKEN ?? "", "utf8") >= 16;
}

/**
 * Africa's Talking does not sign its callbacks, so the callback URLs carry a
 * long secret: /api/sms/inbound?token=SMS_WEBHOOK_TOKEN.
 */
export function tokenOk(request: Request) {
  const expected = Buffer.from(process.env.SMS_WEBHOOK_TOKEN ?? "", "utf8");
  const given = Buffer.from(new URL(request.url).searchParams.get("token") ?? "", "utf8");
  if (expected.length < 16 || given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

/** Callbacks arrive form-encoded; JSON is accepted too. */
export async function fields(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const j = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(j).map(([k, v]) => [k, v == null ? "" : String(v)]));
  }
  const text = await request.text();
  return Object.fromEntries(new URLSearchParams(text));
}
