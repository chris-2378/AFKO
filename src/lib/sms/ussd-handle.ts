import "server-only";
import { createHash } from "node:crypto";
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { supabaseAdmin } from "@/lib/supabase/server";
import { join, saveReport, statusText, stop } from "./handle";
import { maskPhone, phoneHash } from "./phone";
import { ussdStep, type UssdAction } from "./ussd";

const DONE = {
  en: {
    report: (what: string, corrected: boolean) =>
      `Thank you. AFKO ${corrected ? "updated your report" : "received your report"}: ${what}. To correct it, report again within 10 minutes.`,
    cancel: "Nothing was sent. Dial again any time.",
  },
  fr: {
    report: (what: string, corrected: boolean) =>
      `Merci. AFKO a ${corrected ? "mis a jour" : "recu"} votre signalement: ${what}. Pour corriger, signalez a nouveau dans les 10 minutes.`,
    cancel: "Rien n'a ete envoye. Rappelez quand vous voulez.",
  },
};
const TYPE = {
  en: { shaking: "shaking", gas: "gas or smell", ash: "ash", rockfall: "rockfall", other: "other event" },
  fr: { shaking: "secousse", gas: "gaz ou odeur", ash: "cendres", rockfall: "eboulement", other: "autre evenement" },
};

/** A session id → a stable evidence id, so a retried last step saves the report once. */
const sessionEvidenceId = (sessionId: string) => {
  const h = createHash("sha1").update(`ussd:${sessionId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

/**
 * One USSD request → the text to show ("CON …" keeps the session open, "END …" closes it).
 * FR-SMS-04. Only the finished action is stored; the phone number never is, except hashed.
 */
export async function handleUssd(sessionId: string, phone: string, text: string): Promise<{ response: string; fusion?: { fromMs: number; toMs: number } }> {
  const step = ussdStep(text);
  if (!step.end) return { response: `CON ${step.text}` };

  const a = step.action;
  const hash = phoneHash(phone);
  const { reply, fusion } = await act(a, sessionId, phone, hash);
  await supabaseAdmin()
    .from("sms_messages")
    .insert({ direction: "in", phone_hash: hash, phone_masked: maskPhone(phone), text: `USSD: ${describe(a)}`, intent: a.kind, lang: a.lang, details: { via: "ussd", session: sessionId.slice(0, 40) } });
  return { response: `END ${reply}`, fusion };
}

async function act(a: UssdAction, sessionId: string, phone: string, hash: string): Promise<{ reply: string; fusion?: { fromMs: number; toMs: number } }> {
  switch (a.kind) {
    case "report": {
      const saved = await saveReport({
        id: sessionEvidenceId(sessionId),
        hash,
        quarterId: a.quarterId,
        townOnly: false,
        type: a.type,
        mmi: a.mmi,
        minutesAgo: a.minutesAgo,
        channel: "ussd",
        measurement: { answers: a.answers, lang: a.lang },
      });
      const what = `${TYPE[a.lang][a.type]}, ${QUARTER_BY_ID[a.quarterId].name}`;
      return { reply: DONE[a.lang].report(what, saved.corrected), fusion: saved.fusion };
    }
    case "status":
      return { reply: await statusText({ quarterIds: a.quarterIds, label: a.label, town: a.quarterIds.length > 1 }, a.lang) };
    case "join":
      return { reply: (await join({ quarterIds: a.quarterIds, label: a.label, town: a.quarterIds.length > 1 }, a.lang, phone, hash, maskPhone(phone))).reply };
    case "stop":
      return { reply: (await stop(null, a.lang, hash)).reply };
    case "cancel":
      return { reply: DONE[a.lang].cancel };
  }
}

function describe(a: UssdAction) {
  switch (a.kind) {
    case "report":
      return `report ${a.type}${a.mmi != null ? ` MMI ${a.mmi}` : ""}, ${QUARTER_BY_ID[a.quarterId].name}, ${a.minutesAgo} min ago`;
    case "status":
      return `status ${a.label}`;
    case "join":
      return `join ${a.label}`;
    default:
      return a.kind;
  }
}
