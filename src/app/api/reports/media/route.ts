/**
 * FR-ING-07 / FR-OFF-04: a photo or voice note for a report that already arrived.
 * Only the device that sent the report can attach to it (same salted device hash),
 * files go to the private "report-media" bucket, and repeating an upload is harmless.
 */
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITS = { photo: { bytes: 200_000, count: 2 }, voice: { bytes: 400_000, count: 1 } } as const;
const MIME = { photo: ["image/jpeg", "image/webp"], voice: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg"] } as const;
const TEN_MIN = 10 * 60_000;
const hits = new Map<string, number[]>();

export async function POST(request: Request) {
  // NFR-SEC-07: per-connection rate limit (per server instance)
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < TEN_MIN);
  if (recent.length >= 30) return Response.json({ error: "Too many uploads from this connection. Please wait a few minutes." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Invalid upload." }, { status: 400 });
  }
  const reportId = String(form.get("reportId") ?? "");
  const deviceId = String(form.get("deviceId") ?? "");
  const mediaId = String(form.get("mediaId") ?? "");
  const kind = form.get("kind");
  const file = form.get("file");
  if (![reportId, deviceId, mediaId].every((v) => UUID.test(v))) return Response.json({ error: "Invalid IDs." }, { status: 400 });
  if (kind !== "photo" && kind !== "voice") return Response.json({ error: "Unknown attachment type." }, { status: 400 });
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "No file." }, { status: 400 });
  const mime = file.type.split(";")[0];
  if (!(MIME[kind] as readonly string[]).includes(mime)) return Response.json({ error: "This file type is not accepted." }, { status: 415 });
  if (file.size > LIMITS[kind].bytes) return Response.json({ error: kind === "photo" ? "Photo larger than 200 KB." : "Voice note too long." }, { status: 413 });
  const duration = form.get("durationS") == null ? null : Number(form.get("durationS"));
  if (kind === "voice" && (duration == null || !(duration > 0 && duration <= 61))) return Response.json({ error: "Voice notes can be up to 60 seconds." }, { status: 400 });

  const db = supabaseAdmin();
  const [{ data: report, error: reportError }, { data: existing, error: existingError }] = await Promise.all([
    db.from("evidence").select("id,reporter_hash").eq("id", reportId).eq("source", "report").maybeSingle(),
    db.from("report_media").select("id,kind").eq("evidence_id", reportId),
  ]);
  if (reportError || existingError) return serverError(reportError?.message ?? existingError!.message);
  // the report must exist and come from this device
  if (!report || report.reporter_hash !== reporterHash(deviceId)) return Response.json({ error: "Report not found." }, { status: 404 });
  if ((existing ?? []).some((m) => m.id === mediaId)) return Response.json({ status: "already_received" });
  if ((existing ?? []).filter((m) => m.kind === kind).length >= LIMITS[kind].count) {
    return Response.json({ error: kind === "photo" ? "At most 2 photos per report." : "One voice note per report." }, { status: 409 });
  }

  const ext = mime === "image/jpeg" ? "jpg" : mime.split("/")[1];
  const path = `${reportId}/${mediaId}.${ext}`;
  const upload = await db.storage.from("report-media").upload(path, file, { contentType: mime, upsert: false });
  if (upload.error && !/exists|duplicate/i.test(upload.error.message)) return serverError(upload.error.message);
  const { error } = await db.from("report_media").insert({ id: mediaId, evidence_id: reportId, kind, path, mime, bytes: file.size, duration_s: kind === "voice" ? duration : null });
  if (error && error.code !== "23505") return serverError(error.message);
  return Response.json({ status: "received" }, { status: 201 });
}

function serverError(message: string) {
  console.error("[report media]", message);
  return Response.json({ error: "Could not save the attachment right now. It stays on your phone and will be sent again." }, { status: 503 });
}
