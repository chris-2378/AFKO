/**
 * FR-ING-09: public intake of phone shaking summaries (no account). Like reports:
 * same ID twice is ignored, one summary per device per 10 minutes, rate-limited
 * per connection, and the reply never contains data (NFR-SEC-02).
 */
import { after } from "next/server";
import { runFusion } from "@/lib/fusion/run";
import { phoneShake } from "@/lib/ingest/adapters";
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";

const TEN_MIN = 10 * 60_000;
const hits = new Map<string, number[]>();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < TEN_MIN);
  if (recent.length >= 10) return Response.json({ error: "Too many summaries from this connection." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid summary." }, { status: 400 });
  }
  if (typeof body.device !== "string" || !/^[0-9a-f-]{36}$/i.test(body.device)) return Response.json({ error: "Invalid device." }, { status: 400 });
  const r = phoneShake({ ...body, channel: "web", simulated: false }, reporterHash);
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });

  const db = supabaseAdmin();
  const [{ data: same }, { data: previous }] = await Promise.all([
    db.from("evidence").select("id").eq("id", r.row.id).maybeSingle(),
    db
      .from("evidence")
      .select("id")
      .eq("source", "phone_shake")
      .eq("reporter_hash", r.row.reporter_hash as string)
      .gte("received_at", new Date(now - TEN_MIN).toISOString())
      .limit(1)
      .maybeSingle(),
  ]);
  if (same) return Response.json({ status: "already_received" });
  // FR-FIL-02: one per device per 10 minutes; an aftershock within that time adds nothing new
  if (previous) return Response.json({ status: "already_received" });

  const { error } = await db.from("evidence").insert(r.row);
  if (error) {
    if (error.code === "23505") return Response.json({ status: "already_received" });
    console.error("[shakes]", error.message);
    return Response.json({ error: "Could not save right now. It will be sent again." }, { status: 503 });
  }
  const t = Date.parse(r.row.t_earliest);
  after(() => runFusion(t - 15 * 60_000, t + 5 * 60_000, "new phone shaking summary").catch((e) => console.error("[fusion]", e)));
  return Response.json({ status: "received" }, { status: 201 });
}
