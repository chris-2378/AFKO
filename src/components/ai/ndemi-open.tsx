"use client";

import { useLang } from "@/lib/i18n/client";
import { askNdemi } from "./ndemi-chat";
import { NdemiLogo } from "./ndemi-logo";

/** "Ask Ndemi" button: opens the assistant (or says it is coming when not switched on). */
export function NdemiOpen({ label }: { label: string }) {
  const fr = useLang().lang === "fr";
  return (
    <button
      type="button"
      data-ndemi="open"
      onClick={() => {
        if (document.documentElement.dataset.ndemi === "on") askNdemi({ question: fr ? "Qu’est-ce qu’AFKO et comment peux-tu m’aider ?" : "What is AFKO and how can you help me?" });
        else alert(fr ? "Ndemi sera bientôt disponible." : "Ndemi is being switched on. Try again soon.");
      }}
      className="btn bg-mint text-charcoal hover:brightness-105"
    >
      <NdemiLogo size={22} />
      {label}
    </button>
  );
}
