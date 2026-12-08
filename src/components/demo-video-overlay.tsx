"use client";

import { useEffect, useRef } from "react";
import { DEMO_VIDEO_SRC } from "@/lib/constants";
import { useLang } from "@/lib/i18n/client";

/** Full-screen video overlay. Loaded with next/dynamic from the phone mockup. */
export default function DemoVideoOverlay({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const fr = useLang().lang === "fr";

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={fr ? "Vidéo de démonstration" : "Demo video"}
      className="fixed inset-0 z-[100] grid place-items-center bg-charcoal/90 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-3xl">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="absolute -top-14 right-0 grid size-12 place-items-center rounded-full bg-paper text-charcoal"
          aria-label={fr ? "Fermer la vidéo" : "Close video"}
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {DEMO_VIDEO_SRC ? (
          <video
            src={DEMO_VIDEO_SRC}
            controls
            autoPlay
            preload="none"
            playsInline
            className="aspect-video w-full rounded-2xl bg-black"
          />
        ) : (
          <div className="grid aspect-video w-full place-items-center rounded-2xl border border-white/15 bg-indigo text-center">
            <div>
              <p className="font-display text-2xl text-white">{fr ? "Vidéo de démonstration bientôt disponible." : "Demo video coming soon."}</p>
              <p className="mt-2 text-sm text-white/75">{fr ? "Nous enregistrons une courte présentation de l’application." : "We are recording a short walkthrough of the app."}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
