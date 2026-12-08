import { elevationAt } from "@/lib/map/elevation";
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import type { ReportPayload } from "@/lib/report-schema";

export function reportEvidence(
  report: ReportPayload,
  reporterHash: string,
  correctsId: string | null,
  channel: "web" | "relay" = "web",
) {
  const created = Date.parse(report.createdAt);
  const happened = created - report.minutesAgo * 60_000;
  const location = report.location;
  const quarter = location.quarterId ? QUARTER_BY_ID[location.quarterId] : null;

  let lat: number | null = null;
  let lon: number | null = null;
  let uncertainty: number | null = null;
  if (location.method === "gps" || location.method === "pin") {
    lat = location.lat;
    lon = location.lon;
    uncertainty = location.method === "gps" ? Math.max(10, location.accuracyM ?? 50) : 250;
  } else if (quarter) {
    lat = quarter.lat;
    lon = quarter.lon;
    uncertainty = quarter.radiusM;
  }

  return {
    id: report.id,
    source: "report",
    source_ref: report.id,
    lat,
    lon,
    location_uncertainty_m: uncertainty,
    elevation_m: lat != null && lon != null ? elevationAt(lat, lon) : null,
    quarter_id: quarter?.id ?? null,
    t_earliest: new Date(happened - 10 * 60_000).toISOString(),
    t_latest: new Date(Math.min(happened + 5 * 60_000, Math.max(created, Date.now()))).toISOString(),
    clock_source: "device",
    intensity_mmi: report.mmi,
    measurement: {
      type: report.type,
      answers: report.answers,
      sounds: report.sounds,
      signs: report.signs,
      note: report.note,
      location_method: location.method,
    },
    trust: 1,
    quality: "ok",
    reporter_hash: reporterHash,
    channel,
    corrects_id: correctsId,
  };
}
