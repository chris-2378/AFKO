"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useCopy } from "@/lib/i18n/client";

const COPY = {
  en: {
    watchLabel: "Watch how it works: play the demo video",
    watch: "Watch how it works",
    greeting: "Good morning",
    lang: "EN",
    status: "Current status",
    normal: "Normal",
    noAction: "No action needed · Civil Protection",
    felt: "Felt something?",
    taps: "Report it in 3 taps",
    report: "Report",
    recent: "Recent events",
    all: "View all",
    events: [
      { area: "Buea · Molyko", t: "08:02", level: "Under review", w: "55%" },
      { area: "Limbe · Down Beach", t: "Yesterday", level: "Confirmed", w: "85%" },
      { area: "Tiko · Likomba", t: "Mon", level: "Not confirmed", w: "25%" },
    ],
    tabs: ["Home", "Report", "Map", "News"],
  },
  fr: {
    watchLabel: "Voir comment ça marche : lire la vidéo de démonstration",
    watch: "Voir comment ça marche",
    greeting: "Bonjour",
    lang: "FR",
    status: "Niveau actuel",
    normal: "Normal",
    noAction: "Aucune action requise · Protection civile",
    felt: "Ressenti quelque chose ?",
    taps: "Signalez-le en 3 gestes",
    report: "Signaler",
    recent: "Événements récents",
    all: "Tout voir",
    events: [
      { area: "Buea · Molyko", t: "08:02", level: "En cours d’examen", w: "55%" },
      { area: "Limbe · Down Beach", t: "Hier", level: "Confirmé", w: "85%" },
      { area: "Tiko · Likomba", t: "Lun.", level: "Non confirmé", w: "25%" },
    ],
    tabs: ["Accueil", "Signaler", "Carte", "Actualités"],
  },
};

// Loaded only when the user opens it, so it adds nothing to the first load.
const DemoVideoOverlay = dynamic(() => import("./demo-video-overlay"), { ssr: false });

/**
 * Phone frame showing a preview of the public app (static mock, from the SRS
 * public screens). Clicking it opens the demo video; swap the video in
 * src/lib/constants.ts (DEMO_VIDEO_SRC).
 */
export function PhoneMockup() {
  const [open, setOpen] = useState(false);
  const t = useCopy(COPY);

  return (
    <>
      <div className="phone-float relative w-[240px] lg:w-[280px]">
        <div className="relative aspect-[9/19] rounded-[2.6rem] bg-charcoal p-[9px] shadow-[0_30px_60px_-30px_rgb(0_0_0/0.7),inset_0_0_0_1px_rgb(255_255_255/0.12)]">
          <span aria-hidden="true" className="absolute -left-[3px] top-[22%] h-12 w-[3px] rounded-l bg-charcoal" />
          <span aria-hidden="true" className="absolute -right-[3px] top-[18%] h-16 w-[3px] rounded-r bg-charcoal" />

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="group relative block size-full overflow-hidden rounded-[2.05rem] bg-paper text-left"
            aria-label={t.watchLabel}
          >
            <AppPreview t={t} />

            {/* play button: liquid glass over the app preview */}
            <span className="absolute inset-x-0 bottom-[10.5%] flex justify-center transition-transform duration-300">
              <span className="flex items-center gap-2.5 rounded-full">
                <span className="frost grid size-12 place-items-center rounded-full !bg-charcoal/85 text-white transition-transform duration-300 group-hover:scale-110 lg:size-14">
                  <svg viewBox="0 0 24 24" className="ml-0.5 size-5" fill="currentColor" aria-hidden="true">
                    <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z" />
                  </svg>
                </span>
                <span className="rounded-full bg-charcoal/85 px-3.5 py-1.5 text-[0.72rem] font-semibold text-white">
                  {t.watch}
                </span>
              </span>
            </span>
          </button>
        </div>
      </div>
      {open && <DemoVideoOverlay onClose={() => setOpen(false)} />}
    </>
  );
}

/** Static preview of the public app home screen (status, report, recent events). */
function AppPreview({ t }: { t: (typeof COPY)["en"] }) {
  return (
    <span aria-hidden="true" className="flex size-full flex-col text-charcoal">
      {/* status bar + notch */}
      <span className="relative flex items-center justify-between px-5 pt-2.5 text-[0.55rem] font-semibold">
        <span>9:41</span>
        <span className="absolute left-1/2 top-2 h-4 w-16 -translate-x-1/2 rounded-full bg-charcoal" />
        <span className="flex gap-1">
          <span className="h-1.5 w-3 rounded-sm bg-charcoal/70" />
          <span className="h-1.5 w-2 rounded-sm bg-charcoal/40" />
        </span>
      </span>

      <span className="px-4 pt-4">
        <span className="block text-[0.55rem] text-slate">{t.greeting}</span>
        <span className="flex items-center justify-between">
          <span className="text-[0.78rem] font-bold">Buea, Fako</span>
          <span className="grid size-5 place-items-center rounded-full bg-[#e4e7ee] text-[0.5rem]">{t.lang}</span>
        </span>
      </span>

      {/* status card */}
      <span className="mx-3 mt-3 rounded-2xl bg-indigo p-3 text-white">
        <span className="flex items-center justify-between">
          <span className="text-[0.5rem] font-semibold uppercase tracking-[0.12em] text-white/65">{t.status}</span>
          <span className="text-[0.45rem] text-white/50">06:12</span>
        </span>
        <span className="mt-1.5 flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-full bg-mint">
            <span className="size-2.5 rounded-full bg-[#2f8a3a]" />
          </span>
          <span>
            <span className="block text-[0.8rem] font-bold leading-none">{t.normal}</span>
            <span className="block text-[0.48rem] text-white/65">{t.noAction}</span>
          </span>
        </span>
      </span>

      {/* report card (like the promo card in the reference) */}
      <span className="mx-3 mt-2 flex items-center justify-between rounded-2xl bg-mint p-3">
        <span>
          <span className="block text-[0.66rem] font-bold leading-tight">{t.felt}</span>
          <span className="block text-[0.5rem] leading-tight text-charcoal/70">{t.taps}</span>
          <span className="mt-1.5 inline-block rounded-full bg-charcoal px-2 py-0.5 text-[0.48rem] font-semibold text-white">{t.report}</span>
        </span>
        <svg viewBox="0 0 40 40" className="size-10" aria-hidden="true">
          <path d="M4 34 17 12l6 9 4-5 9 18z" fill="#1E1E1E" opacity=".85" />
          <path d="M2 28h8l2-4 3 7 2-3h5" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>

      {/* recent events */}
      <span className="mt-3 flex items-center justify-between px-4">
        <span className="text-[0.62rem] font-bold">{t.recent}</span>
        <span className="text-[0.5rem] font-semibold text-indigo">{t.all}</span>
      </span>
      {t.events.map((e) => (
        <span key={e.area} className="mx-3 mt-1.5 flex items-center gap-2 rounded-xl bg-white px-2.5 py-1.5 shadow-[0_2px_8px_-4px_rgb(30_30_30/0.25)]">
          <span className="grid size-5 shrink-0 place-items-center rounded-lg bg-[#e4e7ee]">
            <span className="size-1.5 rounded-full bg-orange" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex justify-between text-[0.52rem] font-semibold">
              <span className="truncate">{e.area}</span>
              <span className="text-slate/80">{e.t}</span>
            </span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <span className="h-1 flex-1 rounded-full bg-[#e4e7ee]">
                <span className="block h-full rounded-full bg-indigo" style={{ width: e.w }} />
              </span>
              <span className="text-[0.42rem] text-slate">{e.level}</span>
            </span>
          </span>
        </span>
      ))}

      {/* bottom nav */}
      <span className="mt-auto flex justify-around border-t border-charcoal/5 bg-white px-2 pb-3 pt-2 text-[0.45rem] font-semibold text-slate">
        {t.tabs.map((l, i) => (
          <span key={l} className={`flex flex-col items-center gap-0.5 ${i === 0 ? "text-indigo" : ""}`}>
            <span className={`size-2.5 rounded-[4px] ${i === 0 ? "bg-indigo" : "bg-charcoal/20"}`} />
            {l}
          </span>
        ))}
      </span>
    </span>
  );
}
