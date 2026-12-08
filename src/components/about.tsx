import Link from "next/link";
import type { ReactNode } from "react";
import { getLang } from "@/lib/i18n/server";

/**
 * Features taken from the SRS public-app requirements:
 *  - Report what you feel: FR-ING-07, FR-OFF-01, NFR-USE-01
 *  - See reports on a map: FR-PUB-05, NFR-SEC-04
 *  - Clear alert levels:   FR-PUB-01, FR-ALR-02, NFR-USE-02
 *  - Check a rumour:       FR-PUB-06, FR-PUB-07, FR-PUB-08
 */
const ICONS: ReactNode[] = [
  <path key="r" d="M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" />,
  <path key="m" d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14" />,
  <path key="a" d="M12 3 2.5 20h19L12 3Zm0 6v5m0 3h.01" />,
  <path key="c" d="M4 5h16v11H9l-5 4V5Zm5 5h6m-6-3h8" />,
];
const HREFS = ["/report", "/cases", undefined, "/news#rumours"];

const COPY = {
  en: {
    title: "What is AFKO?",
    p1: "A free web app that brings together seismic stations, seismoscopes and what people on the ground see and feel, then gives each event a clear confidence score.",
    p2: "Built for residents of Buea, Limbe, Tiko, Mutengene and nearby communities, and for the civil protection teams, geophysicists and responders who keep them safe.",
    contact: "Contact us",
    features: [
      { title: "Report what you feel", text: "Shaking, sounds, gas or ash, in a few taps, even offline." },
      { title: "See reports on a map", text: "Grouped by neighbourhood. No names, no exact locations." },
      { title: "Clear alert levels", text: "Normal, Watch or Danger, approved by the organisation in charge." },
      { title: "Heard something? Check it here", text: "See if a rumour is true, false or under review, and who checked it." },
    ],
  },
  fr: {
    title: "Qu’est-ce qu’AFKO ?",
    p1: "Une application web gratuite qui réunit les stations sismiques, les sismoscopes et ce que les habitants voient et ressentent, puis donne à chaque événement un score de confiance clair.",
    p2: "Conçue pour les habitants de Buea, Limbe, Tiko, Mutengene et des communautés voisines, et pour les équipes de protection civile, les géophysiciens et les secours qui veillent sur eux.",
    contact: "Nous contacter",
    features: [
      { title: "Signalez ce que vous ressentez", text: "Secousses, bruits, gaz ou cendres, en quelques gestes, même hors ligne." },
      { title: "Voir les signalements sur une carte", text: "Regroupés par quartier. Aucun nom, aucune position exacte." },
      { title: "Des niveaux d’alerte clairs", text: "Normal, Vigilance ou Danger, approuvés par l’organisation responsable." },
      { title: "Entendu quelque chose ? Vérifiez ici", text: "Voyez si une rumeur est vraie, fausse ou en cours de vérification, et qui l’a vérifiée." },
    ],
  },
};

export async function About() {
  const t = COPY[await getLang()];
  const FEATURES = t.features.map((f, i) => ({ ...f, icon: ICONS[i], href: HREFS[i] }));
  return (
    <section id="about" aria-labelledby="about-heading" className="about-band relative z-10 px-4 md:px-6">
      <div className="relative mx-auto max-w-[1080px] overflow-hidden rounded-[2rem] bg-mint px-6 pb-14 pt-[296px] text-charcoal md:px-10 lg:grid lg:grid-cols-[1.1fr_300px_1fr] lg:gap-10 lg:px-12 lg:pb-14 lg:pt-14">
        {/* soft contact shadow under the hanging phone */}
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[278px] h-5 w-40 -translate-x-1/2 rounded-[50%] bg-charcoal/30 blur-lg lg:top-[318px]" />

        <div data-reveal="left" className="lg:self-center">
          <h2 id="about-heading" className="font-display text-[clamp(2rem,3.6vw,2.6rem)] leading-[1.08] lg:whitespace-nowrap">
            {t.title}
          </h2>
          <p className="mt-4 leading-relaxed text-charcoal/80">{t.p1}</p>
          <p className="mt-3 leading-relaxed text-charcoal/80">{t.p2}</p>
          <a href="#contact" className="btn btn-dark mt-6 !min-h-11 !px-6 text-sm">
            {t.contact}
          </a>
        </div>

        {/* Centre column is left empty: the phone from the hero hangs here. */}
        <div aria-hidden="true" className="hidden lg:block" />

        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:mt-0 lg:grid-cols-1 lg:self-center">
          {FEATURES.map((feature, i) => (
            <li key={feature.title} data-reveal="right" style={{ transitionDelay: `${i * 70}ms` }} className="flex gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-charcoal text-mint">
                <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {feature.icon}
                </svg>
              </span>
              <div>
                <h3 className="text-[1.02rem] font-bold leading-snug">
                  {feature.href ? (
                    <Link href={feature.href} className="underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal">
                      {feature.title}
                    </Link>
                  ) : (
                    feature.title
                  )}
                </h3>
                <p className="mt-0.5 text-[0.93rem] leading-snug text-charcoal/75">{feature.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
