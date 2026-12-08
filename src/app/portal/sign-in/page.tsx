import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Navbar } from "@/components/navbar";
import { SignInForm } from "@/components/portal/forms";
import { getMember } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Organisation sign-in · AFKO",
  robots: { index: false, follow: false },
};

/** FR-ORG-01: email and password only. Accounts come from an admin; there is no public sign-up. */
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const safeNext = next?.startsWith("/portal") && !next.startsWith("//") ? next : "/portal";
  if (await getMember()) redirect(safeNext);
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title="Organisation sign-in" intro="For partner organisations: analysts, approvers, communications officers and seismoscope custodians." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-12">
          <div className="mx-auto max-w-[440px]">
            {error === "email-link" && (
              <p role="alert" className="mb-4 rounded-xl bg-error/8 px-4 py-3 text-sm font-medium text-error">
                That email link is expired or invalid. Request a new link and try again.
              </p>
            )}
            <SignInForm next={safeNext} />
            <p className="mt-5 text-[0.88rem] leading-relaxed text-slate">
              Accounts are created by your organisation&apos;s admin. There is no public sign-up. To report something you felt, you do not need an account:{" "}
              <Link href="/report" className="font-semibold text-indigo underline underline-offset-2">
                report a case
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
