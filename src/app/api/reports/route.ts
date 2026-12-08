/**
 * Public report intake (FR-ING-07, FR-ING-12, NFR-SEC-02): accepts reports,
 * never returns data. Each report becomes one evidence record (SRS 5.1).
 */
import { after } from "next/server";
import { checkReport, type ReportPayload } from "@/lib/report-schema";
import { reportEvidence } from "@/lib/report-evidence";
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";
import { runFusion } from "@/lib/fusion/run";
import { purgeOldHashesDaily } from "@/lib/maintenance/retention";

const TEN_MIN = 10 * 60 * 1000;
const RATE_LIMIT = 20; // requests per IP per 10 minutes (NFR-SEC-07); per server instance
const hits = new Map<string, number[]>();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < TEN_MIN);
  if (recent.length >= RATE_LIMIT) {
    return Response.json({ error: "Too many reports from this connection. Please wait a few minutes." }, { status: 429 });
  }
  hits.set(ip, [...recent, now]);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid report." }, { status: 400 });
  }
  const problem = checkReport(body);
  if (problem) return Response.json({ error: problem }, { status: 400 });
  const report = body as ReportPayload;

  const db = supabaseAdmin();
  const hash = reporterHash(report.deviceId);

  // FR-FIL-01 / NFR-RES-02: same report ID again → no second record
  const existing = await db.from("evidence").select("id").eq("id", report.id).maybeSingle();
  if (existing.error) return serverError(existing.error.message);
  if (existing.data) return Response.json({ status: "already_received" }, { status: 200 });

  // FR-FIL-02: one report per device per 10 minutes (FR-SA-05 setting); a later one corrects the first
  const { data: fusionSetting } = await db.from("settings").select("value").eq("key", "fusion").maybeSingle();
  const limitMin = Number((fusionSetting?.value as { per_device_limit_min?: number } | null)?.per_device_limit_min);
  const since = new Date(now - (Number.isFinite(limitMin) && limitMin > 0 ? limitMin * 60_000 : TEN_MIN)).toISOString();
  const previous = await db
    .from("evidence")
    .select("id")
    .eq("source", "report")
    .eq("reporter_hash", hash)
    .gte("received_at", since)
    .order("received_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (previous.error) return serverError(previous.error.message);

  const { error } = await db.from("evidence").insert(reportEvidence(report, hash, previous.data?.id ?? null));
  if (error) {
    if (error.code === "23505") return Response.json({ status: "already_received" }, { status: 200 }); // raced duplicate
    return serverError(error.message);
  }
  // re-score after replying, so the phone gets its answer fast
  const happened = Date.parse(report.createdAt) - report.minutesAgo * 60_000;
  after(() => runFusion(happened - 15 * 60_000, happened + 5 * 60_000, "new public report").catch((e) => console.error("[fusion]", e)));
  after(() => purgeOldHashesDaily().catch((e) => console.error("[retention]", e)));
  return Response.json({ status: previous.data ? "updated" : "received" }, { status: previous.data ? 200 : 201 });
}

function serverError(message: string) {
  console.error("[reports]", message);
  return Response.json({ error: "Could not save the report right now. It stays on your phone and will be sent again." }, { status: 503 });
}
