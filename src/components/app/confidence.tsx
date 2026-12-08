"use client";

import { useLang } from "@/lib/i18n/client";
import { confidenceLabel } from "@/lib/i18n/words";
import { confidenceWord } from "@/lib/reports";

/** Confidence as a word, a number and a bar (SRS 5.3, FR-PUB-02). */
export function Confidence({ value, showNumber = true, tone = "light" }: { value: number; showNumber?: boolean; tone?: "light" | "dark" }) {
  const word = confidenceWord(value);
  const { lang } = useLang();
  const fr = lang === "fr";
  const label = confidenceLabel(word, lang);
  const fill = word === "High" ? "bg-forest" : word === "Medium" ? "bg-watch-strong" : "bg-slate";
  return (
    <div className="min-w-0">
      <p className={`flex items-baseline justify-between gap-2 text-[0.82rem] ${tone === "dark" ? "text-mist" : "text-slate"}`}>
        <span>
          {fr ? "Confiance : " : "Confidence: "}
          <strong className={tone === "dark" ? "text-white" : "text-charcoal"}>{label}</strong>
        </span>
        {showNumber && <span className="tabular-nums">{value.toFixed(2)}</span>}
      </p>
      <div
        className={`mt-1 h-1.5 overflow-hidden rounded-full ${tone === "dark" ? "bg-white/12" : "bg-mist/40"}`}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={value}
        aria-label={`${fr ? "Confiance" : "Confidence"} ${label}, ${value.toFixed(2)}`}
      >
        <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}
