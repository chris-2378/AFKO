/**
 * FR-PUB-09: the public sends a rumour they heard, for organisations to check.
 * Accepts text only; nothing is returned but a receipt.
 */
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";

const TEN_MIN = 10 * 60_000;
const LIMIT = 5; // per connection per 10 minutes
const hits = new Map<string, number[]>();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < TEN_MIN);
  if (recent.length >= LIMIT) return Response.json({ error: "Thank you. You have sent several already; please wait a few minutes." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const body = (await request.json().catch(() => null)) as { text?: unknown; quarterId?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.replace(/\s+/g, " ").trim() : "";
  const quarterId = typeof body?.quarterId === "string" && QUARTER_BY_ID[body.quarterId] ? body.quarterId : null;
  if (text.length < 8) return Response.json({ error: "Write what you heard in a few words." }, { status: 400 });
  if (text.length > 500) return Response.json({ error: "Please keep it under 500 characters." }, { status: 400 });

  const { error } = await supabaseAdmin()
    .from("rumour_submissions")
    .insert({ text, quarter_id: quarterId, source: "web", reporter_hash: reporterHash(`ip:${ip}`) });
  if (error) {
    console.error("[rumours]", error.message);
    return Response.json({ error: "Could not send it right now. Please try again." }, { status: 503 });
  }
  return Response.json({ status: "received" }, { status: 201 });
}
