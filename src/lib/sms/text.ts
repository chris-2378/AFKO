/**
 * Every SMS AFKO sends, in English and French (FR-SMS-03). Plain words, short,
 * and only characters every phone shows (no curly quotes or rare accents).
 */
import type { Lang, Parsed, Strength } from "./parse";

type Level = "green" | "yellow" | "red";
export const LEVEL_WORD: Record<Lang, Record<Level, string>> = {
  en: { green: "NORMAL", yellow: "WATCH", red: "DANGER" },
  fr: { green: "NORMAL", yellow: "VIGILANCE", red: "DANGER" },
};
const COLOUR: Record<Lang, Record<Level, string>> = {
  en: { green: "green", yellow: "yellow", red: "red" },
  fr: { green: "vert", yellow: "jaune", red: "rouge" },
};
const TYPE: Record<Lang, Record<string, string>> = {
  en: { shaking: "Shaking", gas: "Gas or smell", ash: "Ash", rockfall: "Rockfall", other: "Other event" },
  fr: { shaking: "Secousse", gas: "Gaz ou odeur", ash: "Cendres", rockfall: "Eboulement", other: "Autre evenement" },
};
const STRENGTH: Record<Lang, Record<Strength, string>> = {
  en: { weak: "weak", light: "light", moderate: "moderate", strong: "strong", very_strong: "very strong" },
  fr: { weak: "faible", light: "legere", moderate: "moyenne", strong: "forte", very_strong: "tres forte" },
};
const ADVICE: Record<Lang, Record<Level, string>> = {
  en: {
    green: "No danger reported.",
    yellow: "Stay alert and follow official updates.",
    red: "Move away from steep slopes and damaged buildings. Follow instructions from the authorities.",
  },
  fr: {
    green: "Aucun danger signale.",
    yellow: "Restez attentifs et suivez les informations officielles.",
    red: "Eloignez-vous des pentes raides et des batiments endommages. Suivez les consignes des autorites.",
  },
};

export function clock(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { timeZone: "Africa/Douala", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(iso));
}

export function listAreas(areas: string[], lang: Lang, max = 3) {
  if (areas.length <= max) return areas.join(", ");
  const more = areas.length - max;
  return `${areas.slice(0, max).join(", ")} ${lang === "fr" ? `et ${more} autres` : `and ${more} more`}`;
}

export const sms = {
  help: (lang: Lang) =>
    lang === "fr"
      ? "AFKO: pour signaler, envoyez AFKO SECOUSSE BUEA FORT. Alertes: REJOINDRE BUEA. Niveau: STATUT BUEA. Arreter: STOP. Rumeur: RUMEUR suivi du texte."
      : "AFKO: to report, send AFKO SHAKING BUEA STRONG. Alerts: JOIN BUEA. Level: STATUS BUEA. Stop alerts: STOP. Rumour: RUMOUR then the text.",

  reportOk: (p: Extract<Parsed, { intent: "report" }>, place: string, corrected: boolean) => {
    const l = p.lang;
    const what = [TYPE[l][p.type], p.type === "shaking" && p.strength ? STRENGTH[l][p.strength] : null, ...p.sounds.map((s) => (l === "fr" ? { Rumbling: "grondement", Bang: "detonation" }[s] ?? s : s.toLowerCase()))]
      .filter(Boolean)
      .join(", ");
    const when = p.minutesAgo ? (l === "fr" ? `il y a ${p.minutesAgo} min` : `${p.minutesAgo} min ago`) : l === "fr" ? "maintenant" : "now";
    return l === "fr"
      ? `AFKO ${corrected ? "a corrige" : "a recu"}: ${what}, ${place}, ${when}. Erreur? Renvoyez le message corrige dans les 10 minutes, il remplacera celui-ci. Merci.`
      : `AFKO ${corrected ? "updated" : "got"}: ${what}, ${place}, ${when}. Wrong? Send it again within 10 minutes and it replaces this one. Thank you.`;
  },
  reportNoPlace: (lang: Lang) =>
    lang === "fr"
      ? "AFKO: ou etes-vous? Renvoyez avec votre quartier, par exemple AFKO SECOUSSE MOLYKO FORT."
      : "AFKO: where are you? Send again with your quarter, for example AFKO SHAKING MOLYKO STRONG.",

  joined: (place: string, lang: Lang) =>
    lang === "fr"
      ? `AFKO: vous recevrez les alertes officielles pour ${place}. Pour arreter, envoyez STOP.`
      : `AFKO: you will get official alerts for ${place}. To stop, send STOP.`,
  joinNoPlace: (lang: Lang) =>
    lang === "fr" ? "AFKO: pour quel quartier? Envoyez par exemple REJOINDRE BUEA ou REJOINDRE MOLYKO." : "AFKO: which area? Send for example JOIN BUEA or JOIN MOLYKO.",
  stopped: (place: string | null, lang: Lang) =>
    lang === "fr"
      ? `AFKO: vous ne recevrez plus d'alertes${place ? ` pour ${place}` : ""}. Pour revenir, envoyez REJOINDRE et votre quartier.`
      : `AFKO: you will no longer get alerts${place ? ` for ${place}` : ""}. To join again, send JOIN and your area.`,
  notSubscribed: (lang: Lang) => (lang === "fr" ? "AFKO: ce numero n'est inscrit a aucune alerte." : "AFKO: this number is not signed up for alerts."),

  status: (a: { level: Level; areas: string[]; org: string; at: string } | null, place: string | null, covered: boolean, lang: Lang) => {
    if (!a || !covered) {
      const where = place ? (lang === "fr" ? ` pour ${place}` : ` for ${place}`) : "";
      const elsewhere = a ? (lang === "fr" ? ` Ailleurs: ${LEVEL_WORD.fr[a.level]} pour ${listAreas(a.areas, lang)}.` : ` Elsewhere: ${LEVEL_WORD.en[a.level]} for ${listAreas(a.areas, lang)}.`) : "";
      return lang === "fr"
        ? `AFKO: niveau NORMAL${where}. Aucune alerte officielle en cours.${elsewhere}`
        : `AFKO: level NORMAL${where}. No official alert in force.${elsewhere}`;
    }
    return lang === "fr"
      ? `AFKO: niveau ${LEVEL_WORD.fr[a.level]} (${COLOUR.fr[a.level]}) pour ${listAreas(a.areas, lang)}. Approuve par ${a.org}, ${clock(a.at, lang)}. ${ADVICE.fr[a.level]}`
      : `AFKO: level ${LEVEL_WORD.en[a.level]} (${COLOUR.en[a.level]}) for ${listAreas(a.areas, lang)}. Approved by ${a.org}, ${clock(a.at, lang)}. ${ADVICE.en[a.level]}`;
  },

  confirmed: (lang: Lang) => (lang === "fr" ? "AFKO: merci, reception confirmee." : "AFKO: thank you, receipt confirmed."),
  nothingToConfirm: (lang: Lang) => (lang === "fr" ? "AFKO: aucune alerte recente a confirmer." : "AFKO: no recent alert to confirm."),
  rumourOk: (lang: Lang) =>
    lang === "fr"
      ? "AFKO: merci. Des organisations verifieront cette rumeur. Les reponses paraissent sur la page Actualites d AFKO."
      : "AFKO: thank you. Organisations will check this rumour. Answers appear on the AFKO news page.",
  rumourEmpty: (lang: Lang) => (lang === "fr" ? "AFKO: ecrivez la rumeur apres le mot RUMEUR." : "AFKO: write the rumour after the word RUMOUR."),
  tooMany: (lang: Lang) => (lang === "fr" ? "AFKO: trop de messages. Reessayez dans quelques minutes." : "AFKO: too many messages. Try again in a few minutes."),

  /** The alert itself (FR-SMS-07), and the all-clear when it ends. */
  alert: (a: { level: Level; areas: string[]; org: string; message: string }, lang: Lang) =>
    lang === "fr"
      ? `AFKO ALERTE ${LEVEL_WORD.fr[a.level]} (${COLOUR.fr[a.level]}) pour ${listAreas(a.areas, lang)}. ${ADVICE.fr[a.level]} Approuve par ${a.org}. Repondez OK pour confirmer.`
      : `AFKO ${LEVEL_WORD.en[a.level]} (${COLOUR.en[a.level]}) for ${listAreas(a.areas, lang)}. ${a.message} Approved by ${a.org}. Reply OK to confirm.`,
  ended: (a: { level: Level; areas: string[]; org: string }, lang: Lang) =>
    lang === "fr"
      ? `AFKO: l'alerte ${LEVEL_WORD.fr[a.level]} pour ${listAreas(a.areas, lang)} est terminee. Niveau NORMAL. Decision de ${a.org}.`
      : `AFKO: the ${LEVEL_WORD.en[a.level]} for ${listAreas(a.areas, lang)} has ended. Level NORMAL. Decided by ${a.org}.`,
};
