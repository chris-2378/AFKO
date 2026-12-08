/** Shared report vocabulary for the public app (plain words, NFR-USE-05). */

export const REPORT_TYPES = [
  { id: "shaking", label: "Shaking" },
  { id: "gas", label: "Gas or smell" },
  { id: "ash", label: "Ash" },
  { id: "rockfall", label: "Rockfall" },
  { id: "other", label: "Other" },
] as const;

export type ReportType = (typeof REPORT_TYPES)[number]["id"];
export const REPORT_TYPE_IDS = REPORT_TYPES.map((t) => t.id) as ReportType[];
export const REPORT_TYPE_LABEL = Object.fromEntries(REPORT_TYPES.map((t) => [t.id, t.label])) as Record<ReportType, string>;

/** Felt intensity (MMI 1–12) in plain words. */
export function intensityWord(mmi: number, lang: "en" | "fr" = "en") {
  const i = mmi < 2.5 ? 0 : mmi < 3.5 ? 1 : mmi < 4.5 ? 2 : mmi < 5.5 ? 3 : mmi < 6.5 ? 4 : 5;
  return (lang === "fr" ? ["A peine ressentie", "Faible", "Légère", "Modérée", "Forte", "Très forte"] : ["Barely felt", "Weak", "Light", "Moderate", "Strong", "Very strong"])[i];
}

export function timeAgo(minutes: number, lang: "en" | "fr" = "en") {
  const fr = lang === "fr";
  if (minutes < 1) return fr ? "à l’instant" : "just now";
  if (minutes < 60) return fr ? `il y a ${Math.round(minutes)} min` : `${Math.round(minutes)} min ago`;
  const h = minutes / 60;
  if (h < 24) return fr ? `il y a ${Math.round(h)} h` : `${Math.round(h)} h ago`;
  const d = Math.round(h / 24);
  if (fr) return d === 1 ? "hier" : `il y a ${d} jours`;
  return d === 1 ? "yesterday" : `${d} days ago`;
}

/** Confidence: number + word together (SRS 5.3). */
export function confidenceWord(c: number): "High" | "Medium" | "Low" {
  if (c >= 0.75) return "High";
  if (c >= 0.45) return "Medium";
  return "Low";
}

/** Three plain shaking questions → MMI (FR-ING-07). */
export const SHAKING_QUESTIONS = [
  {
    id: "felt",
    question: "How strong was it?",
    options: [
      { value: 0, label: "Barely" },
      { value: 1, label: "Clearly" },
      { value: 2, label: "Very strong" },
    ],
  },
  {
    id: "objects",
    question: "Did things move or fall?",
    options: [
      { value: 0, label: "No" },
      { value: 1, label: "Rattled" },
      { value: 2, label: "Fell" },
    ],
  },
  {
    id: "standing",
    question: "Was it hard to stand?",
    options: [
      { value: 0, label: "No" },
      { value: 1, label: "A little" },
      { value: 2, label: "Yes" },
    ],
  },
] as const;

export function mmiFromAnswers(a: { felt?: number; objects?: number; standing?: number }) {
  const felt = a.felt ?? 1;
  const objects = a.objects ?? 0;
  const standing = a.standing ?? 0;
  return Math.min(8, 2 + felt * 1.2 + objects * 1 + standing * 1.1);
}

export const WHEN_OPTIONS = [
  { value: 0, label: "Just now" },
  { value: 15, label: "15 min ago" },
  { value: 60, label: "About 1 h ago" },
  { value: 240, label: "Earlier today" },
] as const;

export const SOUND_OPTIONS = ["Rumbling", "Bang", "No sound"] as const;
export const SIGN_OPTIONS = ["Gas smell", "Ash", "Rockfall", "Cracks"] as const;

/** "5 min ago" for an ISO time (server-rendered pages). */
export function agoFrom(iso: string | null | undefined, lang: "en" | "fr" = "en") {
  return iso ? timeAgo(Math.max(0, (Date.now() - Date.parse(iso)) / 60_000), lang) : "";
}
