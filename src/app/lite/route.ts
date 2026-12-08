/**
 * Light mode (NFR-PER-03, FR-OFF-06): one small HTML page with no JavaScript, no
 * map and no images, for 2G and old phones. It shows the official status, recent
 * events and rumour checks, and has a plain form that posts a report back here.
 * The whole page is well under 200 KB (usually under 15 KB).
 */
import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { cookies } from "next/headers";
import { getPosts } from "@/lib/data/content";
import { getPublicMapData } from "@/lib/data/public";
import { runFusion } from "@/lib/fusion/run";
import { getLang } from "@/lib/i18n/server";
import { QUARTERS } from "@/lib/map/quarters";
import { reportEvidence } from "@/lib/report-evidence";
import { checkReport, type ReportPayload } from "@/lib/report-schema";
import { intensityWord, mmiFromAnswers, REPORT_TYPES, timeAgo, type ReportType } from "@/lib/reports";
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const DEVICE_COOKIE = "afko_lite_device";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hits = new Map<string, number[]>();

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const T = {
  en: {
    title: "AFKO light",
    intro: "Mount Cameroon monitoring, light version for slow connections.",
    status: "Official status",
    level: { green: "Green: normal", yellow: "Yellow: be prepared", red: "Red: act now" },
    review: "Expert review in progress. No new official warning has been issued.",
    approved: "Approved by",
    events: "Recent events",
    noEvents: "No events in the last 30 days.",
    reports: "reports",
    confidence: "confidence",
    checks: "Rumour checks",
    noChecks: "No rumour checks yet.",
    report: "Report what you felt",
    what: "What happened?",
    strong: "How strong was it?",
    strongOpts: ["Barely", "Clearly", "Very strong"],
    fell: "Did things move or fall?",
    fellOpts: ["No", "Rattled", "Fell"],
    when: "When?",
    whenOpts: [["0", "Just now"], ["15", "15 min ago"], ["60", "About 1 h ago"], ["240", "Earlier today"]],
    where: "Where are you?",
    choose: "Choose your quarter",
    note: "Anything else? (optional)",
    send: "Send report",
    sms: "No data? Send an SMS: AFKO SHAKING, your quarter and how strong, e.g. AFKO SHAKING MOLYKO STRONG.",
    full: "Full version",
    thanks: "Thank you. Your report was received.",
    already: "This report was already received.",
    error: "Your report could not be sent:",
    lang: "Français",
  },
  fr: {
    title: "AFKO léger",
    intro: "Surveillance du mont Cameroun, version légère pour les connexions lentes.",
    status: "Statut officiel",
    level: { green: "Vert : normal", yellow: "Jaune : préparez-vous", red: "Rouge : agissez maintenant" },
    review: "Examen par les experts en cours. Aucune nouvelle alerte officielle n’a été émise.",
    approved: "Approuvé par",
    events: "Événements récents",
    noEvents: "Aucun événement ces 30 derniers jours.",
    reports: "signalements",
    confidence: "confiance",
    checks: "Vérification des rumeurs",
    noChecks: "Pas encore de vérification.",
    report: "Signalez ce que vous avez ressenti",
    what: "Que s’est-il passé ?",
    strong: "Quelle force ?",
    strongOpts: ["À peine", "Nettement", "Très fort"],
    fell: "Des objets ont-ils bougé ou sont-ils tombés ?",
    fellOpts: ["Non", "Ils ont tremblé", "Tombés"],
    when: "Quand ?",
    whenOpts: [["0", "À l’instant"], ["15", "Il y a 15 min"], ["60", "Il y a environ 1 h"], ["240", "Plus tôt aujourd’hui"]],
    where: "Où êtes-vous ?",
    choose: "Choisissez votre quartier",
    note: "Autre chose ? (facultatif)",
    send: "Envoyer",
    sms: "Pas de données ? Envoyez un SMS : AFKO SHAKING, votre quartier et la force, ex. AFKO SHAKING MOLYKO STRONG.",
    full: "Version complète",
    thanks: "Merci. Votre signalement a été reçu.",
    already: "Ce signalement avait déjà été reçu.",
    error: "Votre signalement n’a pas pu être envoyé :",
    lang: "English",
  },
};
const TYPE_FR: Record<string, string> = { shaking: "Secousse", gas: "Gaz ou odeur", ash: "Cendres", rockfall: "Chute de pierres", other: "Autre" };
const STATUS_FR: Record<string, string> = { Confirmed: "Confirmé", "Under review": "En cours d’examen", "Not confirmed": "Non confirmé" };
const LABEL_FR: Record<string, string> = { True: "Vrai", False: "Faux", Misleading: "Trompeur", "Under review": "En cours d’examen" };

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("lang");
  const lang = q === "fr" || q === "en" ? q : await getLang();
  return page(lang, url.searchParams.get("sent"));
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  const fd = await request.formData().catch(() => null);
  const lang = fd?.get("lang") === "fr" ? "fr" : "en";
  if (recent.length >= 20) return page(lang, "error:Too many reports from this connection. Please wait a few minutes.", 429);
  hits.set(ip, [...recent, now]);
  if (!fd) return page(lang, "error:Invalid report.", 400);

  // no JavaScript, so the phone's ID lives in a cookie (only its hash is stored)
  const jar = await cookies();
  let device = jar.get(DEVICE_COOKIE)?.value ?? "";
  if (!UUID.test(device)) device = randomUUID();
  jar.set(DEVICE_COOKIE, device, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/lite" });

  const n = (k: string) => (fd.get(k) === null || fd.get(k) === "" ? undefined : Number(fd.get(k)));
  const type = String(fd.get("type") ?? "shaking") as ReportType;
  const quarterId = String(fd.get("quarter") ?? "");
  const answers = type === "shaking" ? { felt: n("felt"), objects: n("objects") } : {};
  const report: ReportPayload = {
    id: String(fd.get("id") ?? ""),
    deviceId: device,
    createdAt: new Date(now).toISOString(),
    type,
    answers,
    mmi: type === "shaking" ? Math.round(mmiFromAnswers(answers) * 10) / 10 : null,
    minutesAgo: Math.max(0, Math.min(240, n("when") ?? 0)),
    sounds: [],
    signs: [],
    note: String(fd.get("note") ?? "").slice(0, 1000),
    location: { method: quarterId ? "quarter" : "unknown", lat: null, lon: null, accuracyM: null, quarterId: quarterId || null },
  };
  const problem = checkReport(report);
  if (problem) return page(lang, `error:${problem}`, 400);

  const db = supabaseAdmin();
  const hash = reporterHash(device);
  const { data: same } = await db.from("evidence").select("id").eq("id", report.id).maybeSingle();
  if (same) return redirect(lang, "already");
  const { data: previous } = await db
    .from("evidence")
    .select("id")
    .eq("source", "report")
    .eq("reporter_hash", hash)
    .gte("received_at", new Date(now - 10 * 60_000).toISOString())
    .order("received_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await db.from("evidence").insert({ ...reportEvidence(report, hash, previous?.id ?? null), channel: "web" });
  if (error && error.code !== "23505") {
    console.error("[lite]", error.message);
    return page(lang, "error:The server is busy. Please try again in a minute.", 503);
  }
  const happened = now - report.minutesAgo * 60_000;
  after(() => runFusion(happened - 15 * 60_000, now + 5 * 60_000, "new light-mode report").catch((e) => console.error("[fusion]", e)));
  // post/redirect/get: a refresh never sends the report twice
  return redirect(lang, error ? "already" : "ok");
}

function redirect(lang: string, sent: string) {
  return new Response(null, { status: 303, headers: { location: `/lite?lang=${lang}&sent=${sent}` } });
}

async function page(lang: "en" | "fr", sent: string | null, status = 200) {
  const t = T[lang];
  const fr = lang === "fr";
  const [data, posts] = await Promise.all([getPublicMapData(), getPosts(30).catch(() => [])]);
  const { alert } = data;
  const checks = posts.filter((p) => p.category === "Rumour check").slice(0, 5);
  const events = data.events.slice(0, 6);
  const notice =
    sent === "ok"
      ? `<p class="ok" role="status">${t.thanks}</p>`
      : sent === "already"
        ? `<p class="ok" role="status">${t.already}</p>`
        : sent?.startsWith("error:")
          ? `<p class="err" role="alert">${t.error} ${esc(sent.slice(6))}</p>`
          : "";
  const opt = (name: string, labels: string[]) =>
    labels.map((l, i) => `<label class="r"><input type="radio" name="${name}" value="${i}"${i === 1 && name === "felt" ? " checked" : i === 0 && name !== "felt" ? " checked" : ""}> ${l}</label>`).join("");

  const html = `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t.title}</title><meta name="robots" content="noindex">
<style>
body{font:16px/1.45 system-ui,sans-serif;margin:0;color:#1f2328;background:#f6f4ef}
main{max-width:640px;margin:0 auto;padding:12px 14px 40px}
h1{font-size:1.4em;margin:.2em 0}h2{font-size:1.15em;margin:1.4em 0 .4em}
.box{background:#fff;border:1px solid #d8dbe0;border-radius:10px;padding:12px;margin:8px 0}
.lvl{font-weight:700;font-size:1.1em;padding:6px 10px;border-radius:6px;display:inline-block}
.green{background:#d7f0dd;color:#0f5132}.yellow{background:#fff1b8;color:#5c4400}.red{background:#f8d0d0;color:#7a1010}
.muted{color:#5b6470;font-size:.9em}.ok{background:#d7f0dd;padding:10px;border-radius:8px;font-weight:600}
.err{background:#f8d0d0;padding:10px;border-radius:8px;font-weight:600}
label{display:block;margin:.6em 0 .2em;font-weight:600}.r{display:inline-block;font-weight:400;margin:0 12px 6px 0}
select,textarea,button{font:inherit;width:100%;box-sizing:border-box;padding:10px;border:1px solid #9aa1ab;border-radius:8px;background:#fff}
button{background:#1f2328;color:#fff;font-weight:700;border:0;margin-top:12px}
ul{padding-left:1.1em;margin:.3em 0}li{margin:.3em 0}a{color:#2b3a8c}
</style></head><body><main>
<p class="muted"><a href="/lite?lang=${fr ? "en" : "fr"}">${t.lang}</a> · <a href="/">${t.full}</a></p>
<h1>${t.title}</h1><p class="muted">${t.intro}</p>
${notice}
<h2>${t.status}</h2>
<div class="box"><span class="lvl ${alert.level}">${t.level[alert.level]}</span>
<p>${esc(alert.reviewPending ? t.review : alert.message)}</p>
<p class="muted">${esc(alert.areas.join(", "))} · ${timeAgo(alert.updatedMinutesAgo, lang)}${alert.approvedBy ? ` · ${t.approved} ${esc(alert.approvedBy)}` : ""}</p></div>
<h2>${t.events}</h2>
${
  events.length
    ? `<ul>${events
        .map(
          (e) =>
            `<li><b>${esc(e.area)}</b>: ${fr ? STATUS_FR[e.status] : e.status}, ${intensityWord(e.felt, lang).toLowerCase()} · ${e.reportCount} ${t.reports} · ${t.confidence} ${Math.round(e.confidence * 100)}% · ${timeAgo(e.minutesAgo, lang)}</li>`,
        )
        .join("")}</ul>`
    : `<p class="muted">${t.noEvents}</p>`
}
<h2>${t.checks}</h2>
${
  checks.length
    ? `<ul>${checks
        .map(
          (p) =>
            `<li><b>${p.label ? (fr ? LABEL_FR[p.label] : p.label) : ""}</b>: “${esc(p.rumour ?? p.title)}”<br><span class="muted">${esc(p.body.slice(0, 220))} (${esc(p.org.shortName)})</span></li>`,
        )
        .join("")}</ul>`
    : `<p class="muted">${t.noChecks}</p>`
}
<h2 id="report">${t.report}</h2>
<form method="post" action="/lite" class="box">
<input type="hidden" name="id" value="${randomUUID()}"><input type="hidden" name="lang" value="${lang}">
<label for="type">${t.what}</label>
<select id="type" name="type">${REPORT_TYPES.map((r) => `<option value="${r.id}">${fr ? TYPE_FR[r.id] : r.label}</option>`).join("")}</select>
<label>${t.strong}</label>${opt("felt", t.strongOpts)}
<label>${t.fell}</label>${opt("objects", t.fellOpts)}
<label for="when">${t.when}</label>
<select id="when" name="when">${t.whenOpts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
<label for="quarter">${t.where}</label>
<select id="quarter" name="quarter" required><option value="">${t.choose}</option>${QUARTERS.map((q) => `<option value="${q.id}">${esc(q.name)} (${esc(q.town)})</option>`).join("")}</select>
<label for="note">${t.note}</label><textarea id="note" name="note" rows="2" maxlength="1000"></textarea>
<button type="submit">${t.send}</button></form>
<p class="muted">${t.sms}</p>
</main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
