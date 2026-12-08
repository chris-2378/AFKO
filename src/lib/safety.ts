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
  { label: "Police", number: "117" },
  { label: "Fire brigade", number: "118" },
] as const;
