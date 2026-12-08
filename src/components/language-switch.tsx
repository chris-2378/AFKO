"use client";

import { useLang } from "@/lib/i18n/client";
import type { Lang } from "@/lib/i18n/lang";

const NAMES: Record<Lang, { short: string; full: string }> = {
  en: { short: "EN", full: "English" },
  fr: { short: "FR", full: "Français" },
};

/** English / Français, on every public screen (FR-PUB-12). */
export function LanguageSwitch({ tone = "dark", full = false }: { tone?: "dark" | "light"; full?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <div role="radiogroup" aria-label={lang === "fr" ? "Langue" : "Language"} className={`inline-flex rounded-full p-1 ${tone === "dark" ? "bg-white/10" : "border border-mist/70 bg-white"}`}>
      {(Object.keys(NAMES) as Lang[]).map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          lang={l}
          aria-label={NAMES[l].full}
          onClick={() => lang !== l && setLang(l)}
          className={`min-h-9 rounded-full px-3 text-[0.85rem] font-bold transition-colors ${
            lang === l ? (tone === "dark" ? "bg-white text-charcoal" : "bg-charcoal text-white") : tone === "dark" ? "text-white hover:bg-white/12" : "text-slate hover:text-charcoal"
          }`}
        >
          {full ? NAMES[l].full : NAMES[l].short}
        </button>
      ))}
    </div>
  );
}
