import "server-only";

/**
 * Ndemi's engine: Google's Gemini API, called from the server only.
 * The key lives in the GEMINI_API_KEY environment variable (.env.local and Vercel),
 * never in code or in the browser. GEMINI_MODEL picks the model.
 */
export const aiConfigured = () => !!process.env.GEMINI_API_KEY;

const MODEL = () => process.env.GEMINI_MODEL || "gemini-flash-latest";
// GEMINI_BASE_URL is only for automated tests (a local stand-in for the API)
const BASE = () => (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");

export type Turn = { role: "user" | "model"; text: string };

export class AiError extends Error {}

/** One call to Gemini. Returns the text, or JSON when a schema is given. */
export async function gemini(opts: {
  system: string;
  turns: Turn[];
  temperature?: number;
  maxTokens?: number;
  json?: object; // a response schema: Gemini then answers with JSON only
  timeoutMs?: number;
}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("Ndemi is not switched on yet: the GEMINI_API_KEY setting is missing.");
  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: opts.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: {
      temperature: opts.temperature ?? 0.4,
      maxOutputTokens: opts.maxTokens ?? 800,
      ...(opts.json ? { responseMimeType: "application/json", responseSchema: opts.json } : {}),
    },
  };
  let res: Response;
  try {
    res = await fetch(`${BASE()}/v1beta/models/${encodeURIComponent(MODEL())}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      cache: "no-store",
    });
  } catch {
    throw new AiError("Ndemi could not be reached. Try again in a moment.");
  }
  if (!res.ok) {
    console.error("[gemini]", res.status);
    throw new AiError(res.status === 429 ? "Ndemi is busy. Try again in a minute." : "Ndemi could not answer just now. Try again in a moment.");
  }
  const data = (await res.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[] } | null;
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new AiError("Ndemi had no answer. Try asking another way.");
  return text;
}

/** Simple per-visitor limit for the public assistant (per server instance). */
const hits = new Map<string, number[]>();
export function rateLimited(id: string, perMinute = 8, perHour = 60) {
  const now = Date.now();
  const list = (hits.get(id) ?? []).filter((t) => now - t < 3_600_000);
  if (list.filter((t) => now - t < 60_000).length >= perMinute || list.length >= perHour) {
    hits.set(id, list);
    return true;
  }
  list.push(now);
  hits.set(id, list);
  if (hits.size > 5000) hits.delete(hits.keys().next().value!);
  return false;
}
