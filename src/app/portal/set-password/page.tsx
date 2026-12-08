import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Navbar } from "@/components/navbar";
import { ChangePasswordForm } from "@/components/portal/forms";
import { requireMember } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Set portal password · AFKO",
  robots: { index: false, follow: false },
};

export default async function SetPasswordPage() {
  const member = await requireMember(undefined, "/portal/set-password");
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title="Set your portal password" intro={`Choose a password for ${member.email}. Use at least 12 characters.`} />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-12">
          <div className="mx-auto max-w-[440px] rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-7">
            <ChangePasswordForm />
          </div>
        </section>
      </main>
    </>
  );
}
