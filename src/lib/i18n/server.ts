import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { fromAcceptLanguage, isLang, LANG_COOKIE, type Lang } from "./lang";

/**
 * The visitor's language: their choice (cookie), else their phone's language, else English.
 * The service worker asks for a page in a given language (x-afko-lang) to save both
 * versions for offline use.
 */
export const getLang = cache(async (): Promise<Lang> => {
  const asked = (await headers()).get("x-afko-lang") ?? undefined;
  if (isLang(asked)) return asked;
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(chosen)) return chosen;
  return fromAcceptLanguage((await headers()).get("accept-language")) ?? "en";
});
