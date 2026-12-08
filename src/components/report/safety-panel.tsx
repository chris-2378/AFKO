"use client";

import { useLang } from "@/lib/i18n/client";
import { EMERGENCY_CONTACTS, SAFETY_APPROVED, SAFETY_GUIDANCE, SAFETY_GUIDANCE_FR } from "@/lib/safety";

/** Works offline: no data fetching, in English or French (FR-PUB-11). */
export function SafetyPanel() {
  const fr = useLang().lang === "fr";
  const pending = fr ? "En attente de validation officielle" : "Pending official approval";
  const guidance = fr ? SAFETY_GUIDANCE_FR : SAFETY_GUIDANCE;
  return (
    <aside aria-labelledby="safety-heading" className="flex flex-col gap-4">
      <section className="rounded-[1.5rem] bg-charcoal p-6 text-white">
        <h2 id="safety-heading" className="font-display text-[1.5rem] leading-tight">
          {fr ? "Restez en sécurité" : "Stay safe"}
        </h2>
        {!SAFETY_APPROVED && <p className="mt-1 text-[0.82rem] text-watch">{pending}</p>}
        <div className="mt-4 grid gap-4">
          {guidance.map((g) => (
            <div key={g.title}>
              <h3 className="text-[0.95rem] font-bold text-mint">{g.title}</h3>
              <ul className="mt-1 grid gap-0.5 text-[0.92rem] leading-snug text-mist">
                {g.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section aria-labelledby="contacts-heading" className="rounded-[1.5rem] border border-mist/70 bg-white p-6">
        <h2 id="contacts-heading" className="font-display text-[1.3rem] leading-tight text-charcoal">
          {fr ? "Numéros d’urgence" : "Emergency numbers"}
        </h2>
        <p className="mt-1 inline-block rounded-full bg-watch/20 px-3 py-0.5 text-[0.78rem] font-semibold text-charcoal">{pending}</p>
        <ul className="mt-3 grid gap-2">
          {EMERGENCY_CONTACTS.map((c) => (
            <li key={c.number}>
              <a href={`tel:${c.number}`} className="flex min-h-12 items-center justify-between rounded-2xl bg-paper px-4 font-semibold text-charcoal hover:bg-mist/40">
                {fr ? c.labelFr : c.label}
                <span className="tabular-nums text-indigo">{c.number}</span>
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[0.8rem] text-slate">{fr ? "Si vous êtes en danger, appelez d’abord. Signalez ensuite." : "If you are in danger, call first. Report afterwards."}</p>
      </section>
    </aside>
  );
}
