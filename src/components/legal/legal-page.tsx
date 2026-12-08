import type { ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Shared layout for the privacy policy and terms of service: header, contents list, numbered sections. */
export function LegalPage({
  title,
  intro,
  updatedLabel,
  contentsLabel,
  sections,
  other,
}: {
  title: string;
  intro: string;
  updatedLabel: string;
  contentsLabel: string;
  sections: LegalSection[];
  other: { href: string; label: string };
}) {
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title={title} intro={intro}>
          <p className="mt-4 text-sm text-mist/80">{updatedLabel}</p>
        </PageHeader>
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-12">
          <div className="mx-auto grid max-w-[1080px] gap-10 lg:grid-cols-[240px_1fr]">
            <nav aria-label={contentsLabel} className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="text-[0.8rem] font-bold uppercase tracking-[0.12em] text-slate">{contentsLabel}</h2>
              <ol className="mt-4 grid gap-2 text-[0.92rem]">
                {sections.map((s, i) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="text-indigo underline-offset-2 hover:underline">
                      {i + 1}. {s.title}
                    </a>
                  </li>
                ))}
              </ol>
              <Link href={other.href} className="mt-6 inline-block text-sm font-semibold text-indigo underline underline-offset-2">
                {other.label}
              </Link>
            </nav>
            <article className="legal max-w-[720px] rounded-[1.5rem] border border-mist/70 bg-white p-6 text-[0.98rem] leading-relaxed text-charcoal md:p-10">
              {sections.map((s, i) => (
                <section key={s.id} id={s.id} className="scroll-mt-28 [&:not(:first-child)]:mt-10">
                  <h2 className="font-display text-[1.45rem] leading-tight text-indigo-2">
                    {i + 1}. {s.title}
                  </h2>
                  <div className="mt-3 grid gap-3 [&_a]:font-semibold [&_a]:text-indigo [&_a]:underline [&_a]:underline-offset-2 [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-1.5">
                    {s.body}
                  </div>
                </section>
              ))}
            </article>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
