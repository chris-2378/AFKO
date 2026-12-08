/**
 * Shaking summaries from the phone sensor wait here (on the phone) until they can
 * be sent. Sent from any AFKO page when the connection is back (FR-OFF-03).
 */
export type Summary = { id: string; device: string; at: string; peak_ms2: number; duration_s: number; confidence: number; quarter_id: string };

const QUEUE = "afko-shakes";

export const readQueue = (): Summary[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE) ?? "[]");
  } catch {
    return [];
  }
};
export const writeQueue = (q: Summary[]) => localStorage.setItem(QUEUE, JSON.stringify(q.slice(-20)));

let sending: Promise<number> | null = null;

/** Sends what is waiting; one run at a time (the report page and the app shell both call it). */
export function flushShakes(): Promise<number> {
  sending ??= send().finally(() => (sending = null));
  return sending;
}

async function send() {
  const q = readQueue();
  const left: Summary[] = [];
  for (const s of q) {
    try {
      const res = await fetch("/api/shakes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(s) });
      if (res.status >= 500 || res.status === 429) left.push(s);
    } catch {
      left.push(s);
    }
  }
  // keep anything recorded while this was sending
  const taken = new Set(q.map((x) => x.id));
  writeQueue([...left, ...readQueue().filter((x) => !taken.has(x.id))]);
  return q.length - left.length;
}

