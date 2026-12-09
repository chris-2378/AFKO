"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { LogoMark } from "@/components/logo";
import { useCopy } from "@/lib/i18n/client";
import { JUST_INSTALLED } from "./app-alerts-prompt";

/**
 * "Install AFKO" button (FR-OFF-01). Android / Chrome / Edge: opens the system
 * install prompt. iPhone (no prompt exists): shows the two Safari steps.
 * Hidden once installed, inside the installed app, and for 3 days after "Not now".
 */
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISS_KEY = "afko-install-dismissed";
const noop = () => () => {};
const standaloneNow = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const iosSafariNow = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/i.test(navigator.userAgent);
const dismissedNow = () => Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < 3 * 86400_000;

export function InstallApp() {
  const standalone = useSyncExternalStore(noop, standaloneNow, () => true);
  const ios = useSyncExternalStore(noop, iosSafariNow, () => false);
  const dismissedAtLoad = useSyncExternalStore(noop, dismissedNow, () => true);
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [hidden, setHidden] = useState(false);
  const [steps, setSteps] = useState(false);
  const t = useCopy({
    en: { install: "Install AFKO", sub: "Alerts and reports, like an app", notNow: "Not now", ios1: "Tap the Share button", ios2: "Choose Add to Home Screen", close: "Close" },
    fr: { install: "Installer AFKO", sub: "Alertes et signalements, comme une appli", notNow: "Plus tard", ios1: "Touchez le bouton Partager", ios2: "Choisissez Sur l'écran d'accueil", close: "Fermer" },
  });

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it for our button
      setPrompt(e as PromptEvent);
    };
    const onInstalled = () => {
      setPrompt(null);
      setHidden(true);
      sessionStorage.setItem(JUST_INSTALLED, "1");
      window.dispatchEvent(new Event("afko-installed")); // next: offer alerts on this phone
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone || hidden || dismissedAtLoad || (!prompt && !ios)) return null;

  const install = async () => {
    if (!prompt) return setSteps(true);
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    setPrompt(null);
    if (outcome === "accepted") {
      setHidden(true);
      sessionStorage.setItem(JUST_INSTALLED, "1");
      window.dispatchEvent(new Event("afko-installed"));
    }
  };
  const notNow = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setHidden(true);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:justify-end md:px-6 md:pb-6">
      <div role="dialog" aria-label={t.install} className="pointer-events-auto w-full max-w-[420px] rounded-[1.4rem] border border-mint/30 bg-charcoal/95 p-3 text-white shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)] backdrop-blur">
        {steps ? (
          <div className="p-2">
            <p className="font-semibold">{t.install}</p>
            <ol className="mt-3 grid gap-2 text-[0.92rem] text-mist">
              <li className="flex items-center gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo text-[0.8rem] font-bold text-mint">1</span>
                {t.ios1}
                <svg viewBox="0 0 24 24" className="size-5 text-white" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                </svg>
              </li>
              <li className="flex items-center gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo text-[0.8rem] font-bold text-mint">2</span>
                {t.ios2}
              </li>
            </ol>
            <button type="button" onClick={notNow} className="mt-4 w-full rounded-full border border-white/20 py-2.5 text-sm font-semibold hover:bg-white/10">
              {t.close}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <LogoMark id="install-logo" className="size-11 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[1.1rem] leading-tight">AFKO</span>
              <span className="hidden truncate text-[0.8rem] text-mist min-[400px]:block">{t.sub}</span>
            </span>
            <button type="button" onClick={notNow} className="shrink-0 rounded-full px-2.5 py-2 text-[0.82rem] font-semibold text-mist hover:text-white">
              {t.notNow}
            </button>
            <button type="button" onClick={install} className="btn btn-primary shrink-0 !min-h-11 !px-4 text-sm">
              {t.install}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
