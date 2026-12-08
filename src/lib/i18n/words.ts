/**
 * Shared public vocabulary in English and French. Stored values stay in
 * English (the database, the fusion engine and the portal use them); only
 * the words shown to the public change.
 */
import type { Lang } from "./lang";

type Dict = Record<string, string>;
const word = (table: { en: Dict; fr: Dict }) => (key: string, lang: Lang) => table[lang][key] ?? table.en[key] ?? key;

export const reportTypeWord = word({
  en: { shaking: "Shaking", gas: "Gas or smell", ash: "Ash", rockfall: "Rockfall", other: "Other" },
  fr: { shaking: "Secousse", gas: "Gaz ou odeur", ash: "Cendres", rockfall: "Éboulement", other: "Autre" },
});

/** Event status shown to the public (SRS 5.5). */
export const statusWord = word({
  en: { Confirmed: "Confirmed", "Under review": "Under review", "Not confirmed": "Not confirmed" },
  fr: { Confirmed: "Confirmé", "Under review": "En cours d’examen", "Not confirmed": "Non confirmé" },
});

export const confidenceLabel = word({
  en: { High: "High", Medium: "Medium", Low: "Low" },
  fr: { High: "Élevée", Medium: "Moyenne", Low: "Faible" },
});

export const levelWord = word({
  en: { green: "Normal", yellow: "Watch", red: "Danger" },
  fr: { green: "Normal", yellow: "Vigilance", red: "Danger" },
});

export const verdictWord = word({
  en: { Confirmed: "Confirmed", "Under review": "Under review", "Not confirmed": "Not confirmed", "False alarm": "False alarm" },
  fr: { Confirmed: "Confirmé", "Under review": "En cours d’examen", "Not confirmed": "Non confirmé", "False alarm": "Fausse alerte" },
});

export const rumourLabelWord = word({
  en: { True: "True", False: "False", Misleading: "Misleading", "Under review": "Under review" },
  fr: { True: "Vrai", False: "Faux", Misleading: "Trompeur", "Under review": "En cours de vérification" },
});

export const categoryWord = word({
  en: { Update: "Update", Advisory: "Advisory", Event: "Event", "Rumour check": "Rumour check" },
  fr: { Update: "Mise à jour", Advisory: "Conseil", Event: "Événement", "Rumour check": "Vérification de rumeur" },
});

/** Report form options: the value stays English, the label follows the language. */
export const soundWord = word({
  en: { Rumbling: "Rumbling", Bang: "Bang", "No sound": "No sound" },
  fr: { Rumbling: "Grondement", Bang: "Détonation", "No sound": "Aucun bruit" },
});
export const signWord = word({
  en: { "Gas smell": "Gas smell", Ash: "Ash", Rockfall: "Rockfall", Cracks: "Cracks" },
  fr: { "Gas smell": "Odeur de gaz", Ash: "Cendres", Rockfall: "Éboulement", Cracks: "Fissures" },
});

export const SHAKING_COPY: Record<Lang, { question: string; options: string[] }[]> = {
  en: [
    { question: "How strong was it?", options: ["Barely", "Clearly", "Very strong"] },
    { question: "Did things move or fall?", options: ["No", "Rattled", "Fell"] },
    { question: "Was it hard to stand?", options: ["No", "A little", "Yes"] },
  ],
  fr: [
    { question: "Quelle était sa force ?", options: ["À peine", "Nettement", "Très forte"] },
    { question: "Des objets ont-ils bougé ou sont-ils tombés ?", options: ["Non", "Ont bougé", "Sont tombés"] },
    { question: "Était-il difficile de rester debout ?", options: ["Non", "Un peu", "Oui"] },
  ],
};

export const whenWord = (minutes: number, lang: Lang) =>
  ({
    en: { 0: "Just now", 15: "15 min ago", 60: "About 1 h ago", 240: "Earlier today" },
    fr: { 0: "À l’instant", 15: "Il y a 15 min", 60: "Il y a environ 1 h", 240: "Plus tôt aujourd’hui" },
  })[lang][minutes as 0 | 15 | 60 | 240] ?? `${minutes} min`;

/**
 * Public alert messages in French. The engine writes a few fixed sentences
 * (src/lib/fusion/run.ts, src/lib/data/public.ts); those are translated here.
 * A sentence typed by an approver is shown as written.
 */
export function alertMessageWord(message: string, lang: Lang): string {
  if (lang === "en") return message;
  const COLOUR: Record<string, string> = { green: "vert", yellow: "jaune", red: "rouge" };
  const one = (m: string): string => {
    let r: RegExpExecArray | null;
    if ((r = /^Expert review required\. Official warning not issued\. Current official level remains (\w+)\.\s*(.*)$/.exec(m)))
      return `Examen d’experts requis. Aucun avertissement officiel émis. Le niveau officiel actuel reste ${COLOUR[r[1]] ?? r[1]}.${r[2] ? " " + one(r[2]) : ""}`;
    if (m === "Expert review required. Official warning not issued.") return "Examen d’experts requis. Aucun avertissement officiel émis.";
    if (m === "No alert in force. Report anything unusual you feel, smell or see.")
      return "Aucune alerte en cours. Signalez tout ce qui vous semble inhabituel : ce que vous ressentez, sentez ou voyez.";
    if ((r = /^Shaking felt near (.+)\. Stay alert and follow official updates\.$/.exec(m)))
      return `Secousse ressentie près de ${r[1]}. Restez attentifs et suivez les informations officielles.`;
    if ((r = /^More earthquakes than usual near (.+)\. Stay alert and follow official updates\.$/.exec(m)))
      return `Plus de séismes que d’habitude près de ${r[1]}. Restez attentifs et suivez les informations officielles.`;
    if (m === "Follow evacuation guidance from civil protection now.") return "Suivez dès maintenant les consignes d’évacuation de la protection civile.";
    return m;
  };
  return one(message.trim());
}

export const precisionWord = word({
  en: { "Preliminary location": "Preliminary location", "Lower precision": "Lower precision" },
  fr: { "Preliminary location": "Lieu provisoire", "Lower precision": "Précision réduite" },
});
