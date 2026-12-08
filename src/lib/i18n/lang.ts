/**
 * Languages of the public app (FR-PUB-12): English and French, switchable on
 * every screen. The choice is kept in a cookie so the same addresses work in
 * both languages, offline pages included. Safe to import anywhere.
 */
export const LANGS = ["en", "fr"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "afko_lang";
export const isLang = (v: unknown): v is Lang => v === "en" || v === "fr";

/** Pick this language's copy from `{ en, fr }`. */
export const pick = <T,>(lang: Lang, copy: { en: T; fr: T }): T => copy[lang];

/** First choice from an Accept-Language header, if French or English. */
export function fromAcceptLanguage(header: string | null): Lang | null {
  for (const part of (header ?? "").split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return null;
}
