/** Report payload shared by the form, the outbox and /api/reports. */
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { REPORT_TYPE_IDS, type ReportType } from "@/lib/reports";
import { AFKO_MAP_BOUNDS } from "@/lib/map/map-config";

export type LocationMethod = "gps" | "pin" | "quarter" | "unknown";

export type ReportPayload = {
  /** created on the phone, so a resend never makes a second record (NFR-RES-02) */
  id: string;
  deviceId: string;
  createdAt: string; // UTC ISO
  type: ReportType;
  answers: { felt?: number; objects?: number; standing?: number };
  mmi: number | null;
  minutesAgo: number;
  sounds: string[];
  signs: string[];
  note: string;
  location: {
    method: LocationMethod;
    lat: number | null;
    lon: number | null;
    accuracyM: number | null;
    quarterId: string | null;
  };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inBox = (lat: number, lon: number) =>
  lat >= AFKO_MAP_BOUNDS.minLatitude - 0.5 &&
  lat <= AFKO_MAP_BOUNDS.maxLatitude + 0.5 &&
  lon >= AFKO_MAP_BOUNDS.minLongitude - 0.5 &&
  lon <= AFKO_MAP_BOUNDS.maxLongitude + 0.5;

/** Returns an error message, or null when the payload is valid. */
export function checkReport(r: unknown): string | null {
  if (!r || typeof r !== "object") return "Invalid report.";
  const p = r as ReportPayload;
  if (typeof p.id !== "string" || !UUID.test(p.id) || typeof p.deviceId !== "string" || !UUID.test(p.deviceId)) return "Invalid report ID.";
  if (typeof p.createdAt !== "string" || !Number.isFinite(Date.parse(p.createdAt)) || Date.parse(p.createdAt) > Date.now() + 2 * 60_000) return "Invalid time.";
  if (!REPORT_TYPE_IDS.includes(p.type)) return "Choose what happened.";
  if (typeof p.note !== "string" || p.note.length > 1000) return "Note is too long.";
  if (
    !Array.isArray(p.sounds) ||
    !Array.isArray(p.signs) ||
    p.sounds.length > 5 ||
    p.signs.length > 6 ||
    p.sounds.some((sound) => typeof sound !== "string") ||
    p.signs.some((sign) => typeof sign !== "string")
  ) return "Invalid details.";
  if (
    !p.answers ||
    typeof p.answers !== "object" ||
    Array.isArray(p.answers) ||
    Object.values(p.answers).some((answer) => answer !== undefined && ![0, 1, 2].includes(answer))
  ) return "Invalid shaking answers.";
  if (p.mmi !== null && (typeof p.mmi !== "number" || !Number.isFinite(p.mmi) || p.mmi < 1 || p.mmi > 12)) return "Invalid intensity.";
  if (typeof p.minutesAgo !== "number" || !Number.isFinite(p.minutesAgo) || p.minutesAgo < 0 || p.minutesAgo > 60 * 24 * 3) return "Invalid time.";
  const l = p.location;
  if (!l || !["gps", "pin", "quarter", "unknown"].includes(l.method)) return "Invalid location.";
  if (l.accuracyM !== null && (typeof l.accuracyM !== "number" || !Number.isFinite(l.accuracyM) || l.accuracyM < 0 || l.accuracyM > 1_000_000)) {
    return "Invalid location accuracy.";
  }
  if (l.method === "gps" || l.method === "pin") {
    if (typeof l.lat !== "number" || typeof l.lon !== "number" || !inBox(l.lat, l.lon)) return "Location is outside the Fako area.";
  }
  if (l.method === "quarter" && !(l.quarterId && QUARTER_BY_ID[l.quarterId])) return "Choose a quarter from the list.";
  return null;
}
