import Image from "next/image";
import { PARTNERS } from "@/lib/constants";
import { PartnersMore } from "./partners-more";

export function Partners() {
  return (
    <section id="partners" aria-labelledby="partners-heading" className="bg-paper px-5 py-20 md:py-24">
      <div className="mx-auto max-w-[1080px] text-center">
        <h2 id="partners-heading" className="section-title">
          Working with
        </h2>
        <p className="mt-3 text-[1.02rem] text-slate">The organisations keeping Fako safe.</p>

        <ul className="mx-auto mt-10 grid max-w-[880px] grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {PARTNERS.map((partner, i) => (
            <li key={partner.short} data-reveal={i < 2 ? "left" : "right"} style={{ transitionDelay: `${(i % 2) * 60}ms` }}>
              <a
                href={partner.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${partner.name} (opens official website in a new tab)`}
                className="partner-logo group flex h-full flex-col items-center gap-3 rounded-2xl border border-mist/70 bg-white px-4 pb-4 pt-5"
              >
                <span className="relative block h-[72px] w-full">
                  <Image
                    src={partner.logo.src}
                    alt={`${partner.name} logo`}
                    fill
                    sizes="200px"
                    className="object-contain"
                  />
                </span>
                <span className="flex items-center gap-1 text-[0.85rem] font-semibold text-charcoal">
                  {partner.short}
                  <svg viewBox="0 0 16 16" className="size-3.5 text-slate transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 11 11 5M6 5h5v5" />
                  </svg>
                </span>
              </a>
            </li>
          ))}
        </ul>

        <PartnersMore />
      </div>
    </section>
  );
}
