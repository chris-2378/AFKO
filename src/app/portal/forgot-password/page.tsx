import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Navbar } from "@/components/navbar";
import { ForgotPasswordForm } from "@/components/portal/forms";

export const metadata: Metadata = {
  title: "Reset password · AFKO",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title="Reset your password" intro="We’ll send a secure reset link if an account matches that email address." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-12">
          <div className="mx-auto max-w-[440px]">
            <ForgotPasswordForm />
          </div>
        </section>
      </main>
    </>
  );
}
