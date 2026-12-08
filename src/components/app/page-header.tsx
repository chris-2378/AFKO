import type { ReactNode } from "react";

/** Dark band under the floating navbar, matching the landing hero. */
export function PageHeader({ title, intro, children }: { title: ReactNode; intro?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header relative overflow-hidden px-5 pb-10 pt-28 text-white md:pb-14 md:pt-36">
      <div className="relative mx-auto max-w-[1080px]">
        <h1 className="font-display text-[clamp(2.1rem,4.4vw,3.2rem)] leading-[1.08]">{title}</h1>
        {intro && <p className="mt-3 max-w-xl text-[1.02rem] leading-relaxed text-mist">{intro}</p>}
        {children}
      </div>
    </header>
  );
}
