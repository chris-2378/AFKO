"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useState, useTransition } from "react";
import { LANG_COOKIE, type Lang } from "./lang";

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; switching: boolean }>({ lang: "en", setLang: () => {}, switching: false });

/**
 * Holds the language for client components. Switching updates them at once
 * (also offline), then refreshes the server-rendered parts.
 */
export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, set] = useState<Lang>(initial);
  const [switching, start] = useTransition();
  const router = useRouter();
  const setLang = useCallback(
    (l: Lang) => {
      document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = l;
      set(l);
      if (navigator.onLine) start(() => router.refresh());
      else void openSavedCopy(l);
    },
    [router],
  );
  return <Ctx.Provider value={{ lang, setLang, switching }}>{children}</Ctx.Provider>;
}

/** Offline: reload into the saved page in the chosen language, when the app has it. */
async function openSavedCopy(l: Lang) {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return;
  sw.postMessage({ type: "LANG", lang: l });
  const has = await new Promise<boolean>((resolve) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => resolve(e.data === true);
    sw.postMessage({ type: "HAS", path: location.pathname, lang: l }, [ch.port2]);
    setTimeout(() => resolve(false), 1500);
  });
  if (has) location.reload();
}

export const useLang = () => useContext(Ctx);

/** Copy for the current language from `{ en, fr }`. */
export function useCopy<T>(copy: { en: T; fr: T }): T {
  return copy[useContext(Ctx).lang];
}
