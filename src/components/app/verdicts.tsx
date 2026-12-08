import type { PublicVerdict } from "@/lib/data/content";
import { agoFrom } from "@/lib/reports";

const TONE: Record<string, string> = {
  Confirmed: "bg-charcoal text-white",
  "Under review": "bg-watch/40 text-charcoal",
  "Not confirmed": "bg-mist/50 text-charcoal",
  "False alarm": "bg-mist/50 text-charcoal",
};

export function VerifiedMark({ verified }: { verified: boolean }) {
  if (!verified) return <span className="text-[0.78rem] text-slate">Not verified</span>;
  return (
    <span className="inline-flex items-center gap-1 text-[0.78rem] font-semibold text-forest" title="Verified by AFKO">
      <svg viewBox="0 0 20 20" className="size-3.5" fill="currentColor" aria-hidden="true">
        <path d="M10 1.5 12.4 3.6l3.1-.2.7 3.1 2.6 1.8-1.3 2.9.6 3.1-2.9 1.2-1.6 2.7-3-.8-3 .8-1.6-2.7-2.9-1.2.6-3.1L1.2 8.3l2.6-1.8.7-3.1 3.1.2L10 1.5Zm-1 11.3 5-5-1.2-1.2L9 10.4 7.2 8.6 6 9.8l3 3Z" />
      </svg>
      Verified
    </span>
  );
}

/** Every organisation's verdict side by side (FR-PUB-04). */
export function VerdictList({ verdicts, tone = "light" }: { verdicts: PublicVerdict[]; tone?: "light" }) {
  if (!verdicts.length) return <p className="mt-4 text-[0.9rem] text-slate">No organisation has published a verdict yet.</p>;
  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-2" data-tone={tone}>
      {verdicts.map((v) => (
        <li key={v.org.id} className="rounded-2xl border border-mist/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-charcoal">
              {v.org.shortName} <VerifiedMark verified={v.org.verified} />
            </p>
            <span className={`rounded-full px-2.5 py-0.5 text-[0.8rem] font-bold ${TONE[v.verdict] ?? "bg-mist/50"}`}>{v.verdict}</span>
          </div>
          <p className="mt-2 text-[0.92rem] leading-relaxed text-charcoal">{v.summary}</p>
          <p className="mt-1 text-[0.78rem] text-slate">Published {agoFrom(v.publishedAt)}</p>
        </li>
      ))}
    </ul>
  );
}
