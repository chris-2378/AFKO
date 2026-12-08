/**
 * Trending-rumours queue (FR-ORG-09): public submissions that say the same
 * thing are grouped, so a communications officer answers them once.
 */
const STOP = new Set(
  "A AN THE AND OR IS ARE WAS WERE BE TO OF IN ON AT FOR THAT THIS IT THEY THEM SAY SAYS SAID PEOPLE WILL WOULD THERE HAS HAVE I WE YOU HE SHE LE LA LES UN UNE DES DE DU ET EST SONT QUE QUI IL ILS ELLE ON DANS POUR AU AUX VA VONT DIT DISENT".split(" "),
);

export function keywords(text: string) {
  return new Set(
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map(stem)
      .map((w) => SAME[w] ?? w),
  );
}

/** ERUPTION, ERUPTED, ERUPTING, ERUPTS → ERUPT. */
function stem(w: string) {
  for (const end of ["ING", "ION", "ED", "S"]) if (w.length - end.length >= 4 && w.endsWith(end)) return w.slice(0, -end.length);
  return w;
}

/** Words people use for the same thing, in English, Pidgin and French. */
const SAME: Record<string, string> = {
  VOLCANO: "MOUNTAIN", VOLCAN: "MOUNTAIN", MONTAGNE: "MOUNTAIN", FAKO: "MOUNTAIN",
  EVACUATE: "LEAVE", EVACUAT: "LEAVE", EVACUER: "LEAVE", QUITTER: "LEAVE", COMOT: "LEAVE",
  EVERYBODY: "EVERYONE",
  SOIR: "TONIGHT",
  EAU: "WATER", EMPOISONNEE: "POISON", POISON: "POISON",
  TREMBLEMENT: "EARTHQUAKE", SEISME: "EARTHQUAKE", QUAKE: "EARTHQUAKE",
};

function similar(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared / Math.min(a.size, b.size) >= 0.5 && shared >= Math.min(3, a.size, b.size);
}

export type Submission = { id: string; text: string; source: "web" | "sms"; quarter_id: string | null; created_at: string; status: string };
export type RumourGroup = { ids: string[]; text: string; count: number; sms: number; quarters: string[]; first: string; last: string; status: string };

export function groupRumours(subs: Submission[]): RumourGroup[] {
  const groups: { words: Set<string>; items: Submission[] }[] = [];
  for (const s of [...subs].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const w = keywords(s.text);
    const g = groups.find((x) => similar(x.words, w));
    if (g) {
      g.items.push(s);
      for (const k of w) g.words.add(k);
    } else groups.push({ words: w, items: [s] });
  }
  return groups
    .map((g) => {
      // the wording closest to what most people said (words in at least half the messages), then the shortest
      const sets = g.items.map((i) => keywords(i.text));
      const core = new Set([...g.words].filter((w) => sets.filter((k) => k.has(w)).length * 2 >= sets.length));
      const score = (k: Set<string>) => (k.size ? [...k].filter((w) => core.has(w)).length / k.size + [...core].filter((w) => k.has(w)).length / Math.max(1, core.size) : 0);
      const best = g.items.map((item, i) => ({ item, s: score(sets[i]) })).sort((a, b) => b.s - a.s || a.item.text.length - b.item.text.length)[0];
      const text = best.item.text;
      return {
        ids: g.items.map((i) => i.id),
        text,
        count: g.items.length,
        sms: g.items.filter((i) => i.source === "sms").length,
        quarters: [...new Set(g.items.map((i) => i.quarter_id).filter((q): q is string => !!q))],
        first: g.items[0].created_at,
        last: g.items[g.items.length - 1].created_at,
        status: g.items.some((i) => i.status === "checking") ? "checking" : "new",
      };
    })
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/** Words that suddenly appear in many incoming SMS (FR-ORG-09). */
export function smsSpikes(messages: { text: string; created_at: string; phone_hash: string | null }[], nowMs: number) {
  const HOUR = 3600_000;
  const recent = new Map<string, Set<string>>();
  const before = new Map<string, number>();
  for (const m of messages) {
    const age = nowMs - Date.parse(m.created_at);
    for (const w of keywords(m.text)) {
      if (/^\d+$/.test(w) || ["AFKO", "STATUS", "STATUT", "JOIN", "STOP", "REJOINDRE", "RUMOUR", "RUMEUR"].includes(w)) continue;
      if (age <= HOUR) {
        if (!recent.has(w)) recent.set(w, new Set());
        recent.get(w)!.add(m.phone_hash ?? m.created_at);
      } else if (age <= 24 * HOUR) before.set(w, (before.get(w) ?? 0) + 1);
    }
  }
  return [...recent.entries()]
    .map(([word, phones]) => ({ word, phones: phones.size, usual: (before.get(word) ?? 0) / 23 }))
    .filter((s) => s.phones >= 3 && s.phones >= 3 * s.usual)
    .sort((a, b) => b.phones - a.phones)
    .slice(0, 8);
}
