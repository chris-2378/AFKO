/**
 * Safety guidance and emergency contacts (FR-PUB-11).
 * Shown as "pending official approval" until an organisation approves them.
 * TODO: civil protection to review the wording and confirm every number.
 */
export const SAFETY_APPROVED = false;

export const SAFETY_GUIDANCE = [
  {
    title: "During shaking",
    points: ["Drop, cover your head, hold on.", "Stay away from windows and tall furniture.", "If outside, move away from walls, slopes and power lines."],
  },
  {
    title: "After shaking",
    points: ["Expect smaller shakes.", "Check for gas leaks and damaged walls before going back inside.", "Keep off steep slopes: rocks can still fall."],
  },
  {
    title: "Ash or gas",
    points: ["Stay indoors and close windows.", "Cover nose and mouth with a damp cloth.", "Gas collects in low places: move to higher, open ground."],
  },
] as const;

export const EMERGENCY_CONTACTS = [
  { label: "Police", labelFr: "Police", number: "117" },
  { label: "Fire brigade", labelFr: "Sapeurs-pompiers", number: "118" },
] as const;

/** The same advice in French (same order as SAFETY_GUIDANCE). */
export const SAFETY_GUIDANCE_FR = [
  {
    title: "Pendant la secousse",
    points: ["Baissez-vous, protégez votre tête, tenez bon.", "Éloignez-vous des fenêtres et des meubles hauts.", "Dehors, éloignez-vous des murs, des pentes et des lignes électriques."],
  },
  {
    title: "Après la secousse",
    points: ["Attendez-vous à de petites répliques.", "Vérifiez les fuites de gaz et les murs abîmés avant de rentrer.", "Évitez les pentes raides : des pierres peuvent encore tomber."],
  },
  {
    title: "Cendres ou gaz",
    points: ["Restez à l’intérieur et fermez les fenêtres.", "Couvrez le nez et la bouche d’un linge humide.", "Le gaz s’accumule dans les creux : montez sur un terrain plus haut et dégagé."],
  },
] as const;
