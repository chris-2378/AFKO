import { timingSafeEqual } from "node:crypto";
import { purgeOldHashesDaily } from "@/lib/maintenance/retention";

/** Daily Vercel cron (vercel.json): NFR-SEC-05 hash retention. Vercel sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorised." }, { status: 401 });
  }
  const result = await purgeOldHashesDaily(true);
  return Response.json({ ok: true, result });
}
