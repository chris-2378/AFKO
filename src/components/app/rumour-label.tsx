/** Rumour-check verdict: word and shape together, never colour alone (FR-PUB-07, NFR-USE-02). */
const STYLE: Record<string, { cls: string; icon: React.ReactNode }> = {
  False: { cls: "bg-error text-white", icon: <path d="M7 7l10 10M17 7 7 17" strokeWidth="2.6" stroke="currentColor" fill="none" strokeLinecap="round" /> },
  Misleading: { cls: "bg-watch text-charcoal", icon: <path d="M12 6v7M12 17.5v.5" strokeWidth="2.6" stroke="currentColor" fill="none" strokeLinecap="round" /> },
  True: { cls: "bg-forest text-white", icon: <path d="m6 12.5 4 4 8-9" strokeWidth="2.6" stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" /> },
  "Under review": { cls: "bg-mist/60 text-charcoal", icon: <circle cx="12" cy="12" r="5" strokeWidth="2.4" stroke="currentColor" fill="none" /> },
};

export function LabelBadge({ label }: { label: string }) {
  const s = STYLE[label] ?? STYLE["Under review"];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.8rem] font-bold ${s.cls}`}>
      <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true">
        {s.icon}
      </svg>
      {label}
    </span>
  );
}
