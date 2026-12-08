/**
 * SMS keyword parser (FR-SMS-01, -02, -05, -06). English and French, tolerant
 * of spelling slips ("SHAKNG", "SECOUSE"). Pure: no database, easy to test.
 *
 *   AFKO SHAKING BUEA STRONG RUMBLE      → report
 *   JOIN BUEA / REJOINDRE MOLYKO         → subscribe to alerts
 *   STOP / ARRET                         → unsubscribe
 *   STATUS BUEA / STATUT LIMBE           → current level
 *   OK / OUI                             → confirm an alert was received
 *   RUMOUR ... / RUMEUR ...              → send a rumour to be checked
 */
import { QUARTERS } from "@/lib/map/quarters";
import type { ReportType } from "@/lib/reports";

export type Lang = "en" | "fr";
export type Place = { quarterIds: string[]; label: string; town: boolean };

export type Parsed =
  | { intent: "report"; lang: Lang; type: ReportType; place: Place | null; mmi: number | null; strength: Strength | null; sounds: string[]; minutesAgo: number }
  | { intent: "join"; lang: Lang; place: Place | null }
  | { intent: "stop"; lang: Lang; place: Place | null }
  | { intent: "status"; lang: Lang; place: Place | null }
  | { intent: "confirm"; lang: Lang }
  | { intent: "rumour"; lang: Lang; text: string; place: Place | null }
  | { intent: "help"; lang: Lang }
  | { intent: "unknown"; lang: Lang };

export type Strength = "weak" | "light" | "moderate" | "strong" | "very_strong";
export const STRENGTH_MMI: Record<Strength, number> = { weak: 3, light: 3.5, moderate: 4.5, strong: 5.5, very_strong: 6.5 };

/** Upper case, no accents, words only. */
export function normalise(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function distance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // two neighbouring letters swapped (BUAE) is one slip
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/**
 * Same word, allowing one slip from 5 letters and two from 8; shorter words
 * must match exactly (so FOR is not FORT). Place names allow a slip from 4 (BUAE).
 */
function like(word: string, key: string, from = 5) {
  if (word === key) return true;
  if (key.length < from || /\d/.test(key)) return false;
  return distance(word, key) <= (key.length >= 8 ? 2 : 1);
}

const has = (words: string[], keys: string[]) => words.some((w) => keys.some((k) => like(w, k)));

const KEYS = {
  stop: { en: ["STOP", "UNSUBSCRIBE", "CANCEL"], fr: ["ARRET", "ARRETER", "DESABONNER"] },
  join: { en: ["JOIN", "SUBSCRIBE", "START"], fr: ["REJOINDRE", "ABONNER", "INSCRIRE", "INSCRIPTION"] },
  status: { en: ["STATUS", "LEVEL"], fr: ["STATUT", "ETAT", "NIVEAU"] },
  confirm: { en: ["OK", "OKAY", "YES", "RECEIVED"], fr: ["OUI", "RECU", "BIEN"] },
  rumour: { en: ["RUMOUR", "RUMOR"], fr: ["RUMEUR"] },
  help: { en: ["HELP", "INFO"], fr: ["AIDE"] },
} as const;

const TYPES: { type: ReportType; en: string[]; fr: string[] }[] = [
  { type: "shaking", en: ["SHAKING", "SHAKE", "SHOOK", "TREMOR", "EARTHQUAKE", "QUAKE"], fr: ["SECOUSSE", "SECOUSSES", "SEISME", "TREMBLEMENT", "TREMBLE"] },
  { type: "gas", en: ["GAS", "SMELL", "FUMES"], fr: ["GAZ", "ODEUR"] },
  { type: "ash", en: ["ASH", "ASHES"], fr: ["CENDRE", "CENDRES"] },
  { type: "rockfall", en: ["ROCKFALL", "ROCKS", "LANDSLIDE"], fr: ["EBOULEMENT", "ROCHERS", "GLISSEMENT"] },
];

const STRENGTHS: { s: Strength; en: string[][]; fr: string[][] }[] = [
  { s: "very_strong", en: [["VERY", "STRONG"], ["VIOLENT"], ["SEVERE"]], fr: [["TRES", "FORT"], ["TRES", "FORTE"], ["VIOLENT"], ["VIOLENTE"]] },
  { s: "strong", en: [["STRONG"], ["HEAVY"], ["HARD"]], fr: [["FORT"], ["FORTE"]] },
  { s: "moderate", en: [["MODERATE"], ["MEDIUM"]], fr: [["MOYEN"], ["MOYENNE"], ["MODERE"]] },
  { s: "light", en: [["LIGHT"], ["SMALL"]], fr: [["LEGER"], ["LEGERE"]] },
  { s: "weak", en: [["WEAK"], ["SLIGHT"], ["BARELY"]], fr: [["FAIBLE"]] },
];

const SOUNDS = [
  { label: "Rumbling", keys: ["RUMBLE", "RUMBLING", "GRONDEMENT", "GRONDE"] },
  { label: "Bang", keys: ["BANG", "BOOM", "EXPLOSION", "DETONATION"] },
];

const ENGLISH = [
  ...Object.values(KEYS).flatMap((k) => k.en),
  ...TYPES.flatMap((t) => t.en),
  ...STRENGTHS.flatMap((s) => s.en.flat()),
  "RUMBLE", "RUMBLING", "HOUSE", "FELT", "THEY", "SAY", "SAYS", "THE", "WILL", "TONIGHT", "MOUNTAIN", "HOUR", "HOURS", "MINUTES",
];
const FRENCH = [
  ...Object.values(KEYS).flatMap((k) => k.fr.filter((w) => w !== "BIEN")),
  ...TYPES.flatMap((t) => t.fr),
  ...STRENGTHS.flatMap((s) => s.fr.flat()),
  "GRONDEMENT", "HEURE", "HEURES", "SENTI", "RESSENTI", "MAISON", "QUARTIER",
];

/** Each word votes for the language it is closer to: STATUS is English, STATUT French. */
function frenchVotes(words: string[]) {
  const closest = (w: string, list: string[]) => Math.min(...list.map((k) => (w === k ? 0 : like(w, k) ? 1 : 9)));
  let votes = 0;
  for (const w of words) {
    const fr = closest(w, FRENCH);
    const en = closest(w, ENGLISH);
    if (fr < en) votes++;
    else if (en < fr) votes--;
  }
  return votes;
}

// ---------------------------------------------------------------- places

type PlaceKey = { words: string[]; place: Place };
const TOWN_MAIN: Record<string, string> = { Buea: "buea-town", Tiko: "tiko", Limbe: "limbe-down-beach", Muyuka: "ekona", Idenau: "idenau" };

const PLACE_KEYS: PlaceKey[] = (() => {
  const keys: PlaceKey[] = [];
  for (const q of QUARTERS) {
    const place = { quarterIds: [q.id], label: q.name, town: false };
    keys.push({ words: normalise(q.name.replace(/\(.*\)/, "")).split(" "), place });
    const inBrackets = q.name.match(/\((.*)\)/)?.[1];
    if (inBrackets) keys.push({ words: normalise(inBrackets).split(" "), place });
  }
  const extra: Record<string, string> = { SOPPO: "great-soppo", MILE16: "mile-16", BOLIFAMBA: "mile-16", "DOWN BEACH": "limbe-down-beach" };
  for (const [k, id] of Object.entries(extra)) {
    const q = QUARTERS.find((x) => x.id === id)!;
    keys.push({ words: k.split(" "), place: { quarterIds: [id], label: q.name, town: false } });
  }
  for (const town of new Set(QUARTERS.map((q) => q.town))) {
    // a quarter with the same name as its town (Tiko, Idenau) is the town
    if (keys.some((k) => k.words.join(" ") === normalise(town))) continue;
    keys.push({ words: [normalise(town)], place: { quarterIds: QUARTERS.filter((q) => q.town === town).map((q) => q.id), label: town, town: true } });
  }
  return keys.sort((a, b) => b.words.length - a.words.length); // "BUEA TOWN" before "BUEA"
})();

/** Main quarter of a town, used as the location of a report that names only the town. */
export function mainQuarter(place: Place) {
  if (!place.town) return place.quarterIds[0];
  return TOWN_MAIN[place.label] ?? place.quarterIds[0];
}

function findPlace(words: string[]): { place: Place; at: number; len: number } | null {
  // exact spelling first, so BUEA is Buea and not Muea; then allow a slip
  for (const fuzzy of [false, true])
    for (const k of PLACE_KEYS)
      for (let i = 0; i + k.words.length <= words.length; i++)
        if (k.words.every((w, j) => (fuzzy ? like(words[i + j], w, 4) : words[i + j] === w))) return { place: k.place, at: i, len: k.words.length };
  return null;
}

// ---------------------------------------------------------------- parse

export function parseSms(raw: string): Parsed {
  let words = normalise(raw).split(" ").filter(Boolean);
  if (words[0] === "AFKO") words = words.slice(1);
  // MILE 16 written apart or together
  words = words.flatMap((w, i) => (w === "MILE" && words[i + 1] === "16" ? ["MILE16"] : w === "16" && words[i - 1] === "MILE" ? [] : [w]));

  const lang: Lang = /(^| )IL Y A( |$)/.test(words.join(" ")) || frenchVotes(words) > 0 ? "fr" : "en";
  if (!words.length) return { intent: "help", lang };

  const first = words[0];
  const is = (k: keyof typeof KEYS) => [...KEYS[k].en, ...KEYS[k].fr].some((key) => like(first, key));
  const found = findPlace(words.slice(1));

  if (is("stop")) return { intent: "stop", lang, place: found?.place ?? null };
  if (is("join")) return { intent: "join", lang, place: found?.place ?? null };
  if (is("status")) return { intent: "status", lang, place: found?.place ?? null };
  if (is("rumour")) {
    const text = raw.trim().replace(/^\s*(afko\s+)?\S+\s*/i, "").trim();
    return { intent: "rumour", lang, text, place: findPlace(words)?.place ?? null };
  }
  if (is("help")) return { intent: "help", lang };
  if (words.length <= 2 && is("confirm")) return { intent: "confirm", lang };

  // reports: a type word anywhere, or any message naming a place
  const t = TYPES.find((x) => has(words, [...x.en, ...x.fr]));
  const where = findPlace(words);
  if (!t && !where) return { intent: "unknown", lang };

  let strength: Strength | null = null;
  for (const s of STRENGTHS) {
    const phrases = [...s.en, ...s.fr];
    if (phrases.some((p) => words.some((_, i) => p.every((w, j) => words[i + j] !== undefined && like(words[i + j], w))))) {
      strength = s.s;
      break;
    }
  }
  const sounds = SOUNDS.filter((s) => has(words, s.keys)).map((s) => s.label);
  const minIdx = words.findIndex((w, i) => /^\d{1,3}$/.test(w) && /^(MIN|MINS|MINUTE|MINUTES)$/.test(words[i + 1] ?? ""));
  const hourIdx = words.findIndex((w, i) => /^\d{1,2}$/.test(w) && /^(H|HR|HRS|HOUR|HOURS|HEURE|HEURES)$/.test(words[i + 1] ?? ""));
  const minutesAgo = Math.min(180, minIdx >= 0 ? Number(words[minIdx]) : hourIdx >= 0 ? Number(words[hourIdx]) * 60 : 0);
  const type = t?.type ?? "other";
  const mmi = type === "shaking" ? STRENGTH_MMI[strength ?? "light"] : null;
  return { intent: "report", lang, type, place: where?.place ?? null, mmi, strength, sounds, minutesAgo };
}
