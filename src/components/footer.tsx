import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES, SITE } from "@/lib/constants";
import { Logo } from "./logo";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Platform",
    links: [
      { label: "Report a case", href: ROUTES.reportCase },
      { label: "See reported cases", href: ROUTES.reportedCases },
      { label: "News & rumour checks", href: ROUTES.news },
    ],
  },
  {
    title: "Organisation",
    links: [
      { label: "About AFKO", href: "/#about" },
      { label: "Partners", href: "/#partners" },
      { label: "Contact", href: "/#contact" },
      { label: "Light version (2G)", href: "/lite" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
    ],
  },
];

// Generated when the page is built.
const YEAR = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-indigo-2 px-5 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_0%_0%,rgb(26_52_73/0.9),transparent_70%)]" />

      <div className="relative mx-auto max-w-[1080px] pt-16 md:pt-20">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_1.75fr] lg:gap-14">
          {/* Brand */}
          <div>
            <Link href="/" className="inline-flex rounded-full" aria-label="AFKO home">
              <Logo id="footer-logo" />
            </Link>
            <p className="mt-6 max-w-sm font-display text-[1.65rem] leading-[1.2] text-white">
              One clear picture of Mount Cameroon, for everyone around it.
            </p>
            <p className="mt-4 max-w-sm text-[0.98rem] leading-relaxed text-mist">
              Station readings, seismoscopes and what people feel, checked together.
            </p>
            <a href={ROUTES.reportCase} className="btn btn-primary mt-7 !min-h-11 !px-6 text-sm">
              Report a case
            </a>
          </div>

          {/* Links + contact */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 md:grid-cols-[0.9fr_0.9fr_1.3fr]">
            {COLUMNS.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <h2 className="text-[0.8rem] font-bold uppercase tracking-[0.12em] text-mist/80">{col.title}</h2>
                <ul className="mt-5 grid gap-3">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <a href={l.href} className="footer-link">
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}

            <div className="col-span-2 md:col-span-1">
              <h2 className="text-[0.8rem] font-bold uppercase tracking-[0.12em] text-mist/80">Get in touch</h2>
              <ul className="mt-5 grid gap-4 text-[0.98rem]">
                <ContactLine icon={<path d="M4 6h16v12H4zM4 7l8 6 8-6" />}>
                  <a href={`mailto:${SITE.contactEmail}`} className="footer-link">
                    {SITE.contactEmail}
                  </a>
                </ContactLine>
                <ContactLine icon={<path d="M7 3h3l1.5 4-2 1.3a10 10 0 0 0 6.2 6.2L17 12.5l4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 5 5a2 2 0 0 1 2-2Z" />}>
                  <span className="text-white/90">{SITE.contactPhone}</span>
                </ContactLine>
                <ContactLine icon={<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />}>
                  <span className="text-white/90">Buea, Fako Division, South West Region</span>
                </ContactLine>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col gap-4 border-t border-white/12 py-7 text-sm text-mist md:flex-row md:items-center md:justify-between">
          <p>© {YEAR} {SITE.name}. All rights reserved.</p>
          <p className="max-w-md text-mist/80 md:text-right">
            AFKO does not predict eruptions. Public alerts are issued only after approval by an authorised organisation.
          </p>
        </div>
      </div>
    </footer>
  );
}

function ContactLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-white/8 text-mint">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {icon}
        </svg>
      </span>
      <span className="pt-1 leading-snug">{children}</span>
    </li>
  );
}
