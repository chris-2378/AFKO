"use client";

import { useEffect, useRef } from "react";

/** Keeps the current portal tab visible in the horizontally scrolling tab row on small screens. */
export function ActiveTabRow({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    const active = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (!nav || !active) return;
    const overflow = active.offsetLeft + active.offsetWidth - (nav.scrollLeft + nav.clientWidth);
    if (overflow > 0) nav.scrollLeft += overflow + 20;
  }, []);
  return (
    <nav ref={ref} aria-label={label} className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:rounded-[1.4rem] md:border md:border-white/10 md:bg-white/5 md:p-1.5 md:backdrop-blur">
      {children}
    </nav>
  );
}
