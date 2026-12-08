"use client";

import Image from "next/image";
import { useState } from "react";
import { PARTNERS } from "@/lib/constants";

/** "Read more about our partners": expands a 2 × 2 grid of partner cards. */
export function PartnersMore() {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-10">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="partners-details"
        onClick={() => setOpen((v) => !v)}
        className="btn btn-dark"
      >
        {open ? "Show less" : "Read more about our partners"}
        <svg viewBox="0 0 20 20" className={`size-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 8 5 5 5-5" />
        </svg>
      </button>

      <div
        id="partners-details"
        className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden" inert={!open}>
          <ul className="mx-auto mt-10 grid max-w-[880px] gap-4 text-left md:grid-cols-2 md:gap-5">
            {PARTNERS.map((p) => (
              <li key={p.short} className="flex flex-col rounded-3xl border border-mist/70 bg-white p-6 md:p-7">
                <div className="flex items-center gap-4">
                  <span className="relative grid h-16 w-20 shrink-0 place-items-center rounded-2xl bg-paper p-2">
                    <span className="relative block size-full">
                      <Image src={p.logo.src} alt="" fill sizes="80px" className="object-contain" />
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-slate">{p.short}</p>
                    <h3 className="text-[1.12rem] font-bold leading-snug text-charcoal">{p.name}</h3>
                  </div>
                </div>
                <p className="mt-4 flex-1 text-[0.98rem] leading-relaxed text-slate">{p.description}</p>
                <div className="mt-6 flex justify-center">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Read more about ${p.name} on their official website (opens in a new tab)`}
                    className="btn group !min-h-11 border border-charcoal/15 !px-6 text-sm text-charcoal hover:border-charcoal hover:bg-charcoal hover:text-white"
                  >
                    Read more
                    <svg viewBox="0 0 16 16" className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 11 11 5M6 5h5v5" />
                    </svg>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
