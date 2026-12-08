/**
 * USSD menu (FR-SMS-04), for any phone, no data needed. Pure: the whole
 * session's input arrives each time as "1*2*1*3" and is walked from the start.
 *
 *   language → 1 Report  → event type (1 Shaking … 5 Other)
 *                          → shaking: 3 questions → town → quarter → when → confirm
 *              2 Status  → town
 *              3 Alerts  → town → quarter or whole town
 *              4 Stop alerts
 *
 * 0 goes back. A wrong key repeats the screen with a short note.
 * Screens stay under 182 characters and use only plain letters.
 */
import { QUARTERS } from "@/lib/map/quarters";
import { mmiFromAnswers, WHEN_OPTIONS, type ReportType } from "@/lib/reports";
import type { Lang } from "./parse";

export type UssdAction =
  | { kind: "report"; lang: Lang; type: ReportType; quarterId: string; answers: { felt?: number; objects?: number; standing?: number }; mmi: number | null; minutesAgo: number }
  | { kind: "status"; lang: Lang; quarterIds: string[]; label: string }
  | { kind: "join"; lang: Lang; quarterIds: string[]; label: string }
  | { kind: "stop"; lang: Lang }
  | { kind: "cancel"; lang: Lang };

export type UssdResult = { end: false; text: string } | { end: true; action: UssdAction };

const TOWNS = [...new Set(QUARTERS.map((q) => q.town))]; // Buea, Tiko, Muyuka, Limbe, Idenau
const inTown = (town: string) => QUARTERS.filter((q) => q.town === town);

const T = {
  en: {
    main: "AFKO\n1 Report something\n2 Current status\n3 Get alerts by SMS\n4 Stop alerts",
    type: "What happened?\n1 Shaking\n2 Gas or smell\n3 Ash\n4 Rockfall\n5 Other",
    types: ["Shaking", "Gas or smell", "Ash", "Rockfall", "Other"],
    questions: ["How strong was it?", "Did things move or fall?", "Was it hard to stand?"],
    answers: [["Barely", "Clearly", "Very strong"], ["No", "Rattled", "Fell"], ["No", "A little", "Yes"]],
    town: "Where are you?",
    quarter: "Which quarter?",
    alertArea: "Alerts for which area?",
    wholeTown: (t: string) => `All of ${t}`,
    when: "When did it happen?",
    whens: ["Just now", "15 min ago", "About 1 h ago", "Earlier today"],
    confirm: (s: string) => `Send this report?\n${s}\n1 Send\n2 Cancel`,
    statusTown: "Status for which town?",
    back: "0 Back",
    wrong: "Choose a number from the list.",
  },
  fr: {
    main: "AFKO\n1 Signaler\n2 Niveau actuel\n3 Recevoir les alertes\n4 Arreter les alertes",
    type: "Que s'est-il passe?\n1 Secousse\n2 Gaz ou odeur\n3 Cendres\n4 Eboulement\n5 Autre",
    types: ["Secousse", "Gaz ou odeur", "Cendres", "Eboulement", "Autre"],
    questions: ["Quelle force?", "Des objets ont bouge ou sont tombes?", "Difficile de rester debout?"],
    answers: [["A peine", "Nettement", "Tres forte"], ["Non", "Ont bouge", "Sont tombes"], ["Non", "Un peu", "Oui"]],
    town: "Ou etes-vous?",
    quarter: "Quel quartier?",
    alertArea: "Alertes pour quelle zone?",
    wholeTown: (t: string) => `Tout ${t}`,
    when: "Quand?",
    whens: ["A l'instant", "Il y a 15 min", "Il y a environ 1 h", "Plus tot aujourd'hui"],
    confirm: (s: string) => `Envoyer ce signalement?\n${s}\n1 Envoyer\n2 Annuler`,
    statusTown: "Niveau pour quelle ville?",
    back: "0 Retour",
    wrong: "Choisissez un numero de la liste.",
  },
} as const;

const TYPE_IDS: ReportType[] = ["shaking", "gas", "ash", "rockfall", "other"];
const list = (items: readonly string[]) => items.map((x, i) => `${i + 1} ${x}`).join("\n");

type Step =
  | { s: "lang" }
  | { s: "main" }
  | { s: "type" }
  | { s: "q"; i: number }
  | { s: "town"; purpose: "report" | "status" | "join" }
  | { s: "quarter"; purpose: "report" | "join"; town: string }
  | { s: "when" }
  | { s: "confirm" };

type Draft = { type?: ReportType; answers: number[]; quarterId?: string; minutesAgo?: number };

export function ussdStep(input: string): UssdResult {
  const keys = input.split("*").map((k) => k.trim()).filter((k) => k !== "");
  let lang: Lang = "en";
  const stack: Step[] = [{ s: "lang" }];
  let draft: Draft = { answers: [] };
  let wrong = false;
  const top = () => stack[stack.length - 1];

  for (const key of keys) {
    wrong = false;
    const step = top();
    // back: answers are stored by position, so answering again simply replaces them
    if (key === "0" && stack.length > 2) {
      stack.pop();
      continue;
    }
    const n = /^\d{1,2}$/.test(key) ? Number(key) : NaN;
    switch (step.s) {
      case "lang":
        if (n === 1 || n === 2) {
          lang = n === 2 ? "fr" : "en";
          stack.push({ s: "main" });
        } else wrong = true;
        break;
      case "main":
        if (n === 1) {
          draft = { answers: [] };
          stack.push({ s: "type" });
        } else if (n === 2) stack.push({ s: "town", purpose: "status" });
        else if (n === 3) stack.push({ s: "town", purpose: "join" });
        else if (n === 4) return { end: true, action: { kind: "stop", lang } };
        else wrong = true;
        break;
      case "type":
        if (n >= 1 && n <= 5) {
          draft = { answers: [], type: TYPE_IDS[n - 1] };
          stack.push(n === 1 ? { s: "q", i: 0 } : { s: "town", purpose: "report" });
        } else wrong = true;
        break;
      case "q":
        if (n >= 1 && n <= 3) {
          draft = { ...draft, answers: [...draft.answers.slice(0, step.i), n - 1] };
          stack.push(step.i < 2 ? { s: "q", i: step.i + 1 } : { s: "town", purpose: "report" });
        } else wrong = true;
        break;
      case "town":
        if (n >= 1 && n <= TOWNS.length) {
          const town = TOWNS[n - 1];
          const qs = inTown(town);
          if (step.purpose === "status") return { end: true, action: { kind: "status", lang, quarterIds: qs.map((q) => q.id), label: town } };
          if (qs.length === 1 && step.purpose === "report") {
            draft = { ...draft, quarterId: qs[0].id };
            stack.push({ s: "when" });
          } else stack.push({ s: "quarter", purpose: step.purpose, town });
        } else wrong = true;
        break;
      case "quarter": {
        const qs = inTown(step.town);
        const offset = step.purpose === "join" ? 1 : 0; // "1 All of Buea" first when joining
        if (step.purpose === "join" && n === 1) return { end: true, action: { kind: "join", lang, quarterIds: qs.map((q) => q.id), label: step.town } };
        const q = qs[n - 1 - offset];
        if (!q) {
          wrong = true;
          break;
        }
        if (step.purpose === "join") return { end: true, action: { kind: "join", lang, quarterIds: [q.id], label: q.name } };
        draft = { ...draft, quarterId: q.id };
        stack.push({ s: "when" });
        break;
      }
      case "when":
        if (n >= 1 && n <= WHEN_OPTIONS.length) {
          draft = { ...draft, minutesAgo: WHEN_OPTIONS[n - 1].value };
          stack.push({ s: "confirm" });
        } else wrong = true;
        break;
      case "confirm":
        if (n === 1) {
          const shaking = draft.type === "shaking";
          const answers = shaking ? { felt: draft.answers[0], objects: draft.answers[1], standing: draft.answers[2] } : {};
          return {
            end: true,
            action: { kind: "report", lang, type: draft.type!, quarterId: draft.quarterId!, answers, mmi: shaking ? Math.round(mmiFromAnswers(answers) * 10) / 10 : null, minutesAgo: draft.minutesAgo ?? 0 },
          };
        }
        if (n === 2) return { end: true, action: { kind: "cancel", lang } };
        wrong = true;
        break;
    }
  }
  return { end: false, text: (wrong ? T[lang].wrong + "\n" : "") + screen(top(), lang, draft) };
}

function screen(step: Step, lang: Lang, d: Draft): string {
  const t = T[lang];
  const back = `\n${t.back}`;
  switch (step.s) {
    case "lang":
      return "AFKO Mount Cameroon\n1 English\n2 Francais";
    case "main":
      return t.main;
    case "type":
      return t.type + back;
    case "q":
      return `${t.questions[step.i]}\n${list(t.answers[step.i])}${back}`;
    case "town":
      return `${step.purpose === "status" ? t.statusTown : step.purpose === "join" ? t.alertArea : t.town}\n${list(TOWNS)}${back}`;
    case "quarter": {
      const names = inTown(step.town).map((q) => q.name);
      return `${step.purpose === "join" ? t.alertArea : t.quarter}\n${list(step.purpose === "join" ? [t.wholeTown(step.town), ...names] : names)}${back}`;
    }
    case "when":
      return `${t.when}\n${list(t.whens)}${back}`;
    case "confirm": {
      const q = QUARTERS.find((x) => x.id === d.quarterId);
      const what = [t.types[TYPE_IDS.indexOf(d.type!)], d.type === "shaking" ? t.answers[0][d.answers[0]] : null].filter(Boolean).join(", ");
      const when = t.whens[WHEN_OPTIONS.findIndex((w) => w.value === d.minutesAgo)];
      return t.confirm(`${what}, ${q?.name}, ${when}`) + back;
    }
  }
}
