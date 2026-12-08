import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { reporterHash } from "@/lib/supabase/server";

/**
 * Phone numbers (NFR-SEC-03): looked up by salted hash, stored encrypted so
 * alerts can be sent, shown only masked. Never returned to a browser.
 */

/** "+237 677 12 34 56", "677123456", "00237677123456" → "+237677123456". Null if it is not a phone number. */
export function normalisePhone(raw: string): string | null {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (!d.startsWith("+")) {
    if (/^[26]\d{8}$/.test(d)) d = "+237" + d; // Cameroon number without country code
    else if (/^237\d{9}$/.test(d)) d = "+" + d;
    else return null;
  }
  return /^\+\d{8,15}$/.test(d) ? d : null;
}

export const phoneHash = (phone: string) => reporterHash(`phone:${phone}`);

/** "+237677123456" → "+237 6•• ••• •56" */
export function maskPhone(phone: string) {
  const cc = phone.startsWith("+237") ? "+237 " : phone.slice(0, Math.min(4, phone.length - 6)) + " ";
  const rest = phone.slice(cc.trim().length);
  return cc + rest[0] + "•".repeat(Math.max(2, rest.length - 3)) + rest.slice(-2);
}

function key() {
  const k = Buffer.from(process.env.SMS_PHONE_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("SMS_PHONE_KEY must be 32 bytes, base64.");
  return k;
}

export function encryptPhone(phone: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(phone, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptPhone(enc: string) {
  const [iv, tag, data] = enc.split(".").map((p) => Buffer.from(p, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}
