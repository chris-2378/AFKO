import Link from "next/link";
import { getLang } from "@/lib/i18n/server";
import { NdemiLogo } from "./ndemi-logo";
import { NdemiOpen } from "./ndemi-open";

const COPY = {
  en: {
    kicker: "Built-in assistant",
    title: "Meet Ndemi",
    name: "Named after Mongo ma Ndemi, the Bakweri name for Mount Cameroon.",
    text: "Ndemi lives inside AFKO and explains, in plain words, anything you do not understand: an alert, a confidence score, a news post, a rumour check or how to report. Partner teams use it in the portal to understand the analysis and how each score was calculated.",
    points: ["Explains what is on your screen", "English and French", "For residents and for partner teams", "Never replaces official alerts"],
    cta: "Ask Ndemi",
    report: "Report a case",
  },
  fr: {
    kicker: "Assistant intégré",
    title: "Voici Ndemi",
    name: "Son nom vient de Mongo ma Ndemi, le nom bakweri du mont Cameroun.",
    text: "Ndemi est intégré à AFKO et explique, avec des mots simples, tout ce que vous ne comprenez pas : une alerte, un score de confiance, une actualité, une vérification de rumeur ou comment signaler. Les équipes partenaires l’utilisent dans le portail pour comprendre l’analyse et le calcul de chaque score.",
    points: ["Explique ce qui est à l’écran", "Anglais et français", "Pour les habitants et les équipes partenaires", "Ne remplace jamais les alertes officielles"],
    cta: "Demander à Ndemi",
    report: "Signaler un cas",
  },
};

/** Landing page: AFKO's built-in assistant. */
export async function NdemiSection() {
  const t = COPY[await getLang()];
  return (
    <section id="ndemi" aria-labelledby="ndemi-heading" className="bg-paper px-4 pt-20 md:px-6 md:pt-24">
      <div className="relative mx-auto grid max-w-[1080px] items-center gap-8 overflow-hidden rounded-[2rem] bg-gradient-to-br from-indigo via-indigo-2 to-navy px-6 py-12 text-white md:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] md:px-12 md:py-14">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-mint/15 blur-3xl" />
        <div data-reveal="left" className="relative min-w-0">
          <p className="text-[0.75rem] font-bold uppercase tracking-[0.14em] text-mint">{t.kicker}</p>
          <h2 id="ndemi-heading" className="mt-2 flex items-center gap-3 font-display text-[clamp(2rem,4vw,2.8rem)] leading-none">
            {t.title}
          </h2>
          <p className="mt-3 text-[0.9rem] italic text-mist">{t.name}</p>
          <p className="mt-4 leading-relaxed text-white/85">{t.text}</p>
          <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {t.points.map((p) => (
              <li key={p} className="flex items-start gap-2 text-[0.93rem]">
                <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-mint" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m4 10 4 4 8-8" />
                </svg>
                {p}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <NdemiOpen label={t.cta} />
            <Link href="/report" className="btn btn-outline">
              {t.report}
            </Link>
          </div>
        </div>
        <div data-reveal="right" className="relative mx-auto grid w-full max-w-[340px] place-items-center">
          <div className="relative grid aspect-square w-full place-items-center rounded-[2.5rem] bg-white/6 ring-1 ring-white/10">
            <div aria-hidden="true" className="absolute inset-8 rounded-full bg-mint/10 blur-2xl" />
            <NdemiLogo size={200} className="relative drop-shadow-[0_20px_40px_rgb(0_0_0/0.35)]" />
            <p className="absolute bottom-6 font-display text-[1.6rem] tracking-wide">Ndemi</p>
          </div>
        </div>
      </div>
    </section>
  );
}
