import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

const DAY = 86_400_000;

/**
 * NFR-SEC-05: delete phone and device hashes older than 90 days (reports stay).
 * Runs at most once a day, from the Vercel cron job or, if that is not set up,
 * after any public report. Returns what was cleared, or null if it ran recently.
 */
export async function purgeOldHashesDaily(force = false) {
  const db = supabaseAdmin();
  const { data } = await db.from("settings").select("value").eq("key", "maintenance").maybeSingle();
  const last = Date.parse(String((data?.value as { hashes_purged_at?: string } | null)?.hashes_purged_at ?? ""));
  if (!force && Number.isFinite(last) && Date.now() - last < DAY) return null;
  const { data: result, error } = await db.rpc("purge_old_hashes");
  if (error) throw new Error(`Hash purge failed: ${error.message}`);
  await db.from("settings").upsert({ key: "maintenance", value: { hashes_purged_at: new Date().toISOString(), last_result: result }, updated_at: new Date().toISOString() });
  return result as Record<string, unknown>;
}
