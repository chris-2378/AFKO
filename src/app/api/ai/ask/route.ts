import { NextResponse } from "next/server";
import { AiError, aiConfigured, gemini, rateLimited, type Turn } from "@/lib/ai/gemini";
import { ndemiSystem } from "@/lib/ai/knowledge";
import { getMember } from "@/lib/auth/dal";

/**
 * Ask Ndemi. Body: { question, context?, page?, lang?, history? }.
 * `context` is the text of what the person is looking at (an alert, a news post,
 * an event's score), so Ndemi can explain it. No account is needed; a short
 * per-visitor limit keeps the shared key from being used up.
 */
type Body = { question?: unknown; context?: unknown; page?: unknown; lang?: unknown; history?: unknown };
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");

export async function GET() {
  return NextResponse.json({ on: aiConfigured() });
}

export async function POST(req: Request) {
  if (!aiConfigured()) return NextResponse.json({ error: "Ndemi is not switched on yet." }, { status: 503 });
  const b = (await req.json().catch(() => null)) as Body | null;
  const question = clip(b?.question, 600);
  if (question.length < 2) return NextResponse.json({ error: "Write a question." }, { status: 400 });
  const member = await getMember().catch(() => null);
  const who = member?.id ?? (req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "anon");
  if (rateLimited(who, member ? 20 : 8, member ? 200 : 60))
    return NextResponse.json({ error: "Too many questions in a short time. Wait a minute and try again." }, { status: 429 });

  const lang = b?.lang === "fr" ? "fr" : "en";
  const context = clip(b?.context, member ? 6000 : 2500);
  const history: Turn[] = (Array.isArray(b?.history) ? b.history : [])
    .slice(-6)
    .map((t: { role?: unknown; text?: unknown }) => ({ role: t?.role === "model" ? ("model" as const) : ("user" as const), text: clip(t?.text, 1200) }))
    .filter((t: Turn) => t.text);
  const turns: Turn[] = [
    ...history,
    { role: "user", text: context ? `What I am looking at:\n"""\n${context}\n"""\n\nMy question: ${question}` : question },
  ];
  // Gemini expects the conversation to start with the person
  while (turns.length && turns[0].role !== "user") turns.shift();
  try {
    const answer = await gemini({ system: ndemiSystem({ lang, staff: !!member, page: clip(b?.page, 80) }), turns, temperature: 0.3, maxTokens: 700 });
    return NextResponse.json({ answer });
  } catch (e) {
    return NextResponse.json({ error: e instanceof AiError ? e.message : "Ndemi could not answer just now." }, { status: 502 });
  }
}
