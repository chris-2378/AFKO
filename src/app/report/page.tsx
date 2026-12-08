import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { ReportForm } from "@/components/report/report-form";
import { SafetyPanel } from "@/components/report/safety-panel";

export const metadata: Metadata = {
  title: "Report a case · AFKO",
  description: "Felt shaking, smelt gas or saw ash or rockfall around Mount Cameroon? Report it in a few taps, even offline.",
};

export default function ReportPage() {
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader title="Report a case" intro="Tell us what you felt or saw. It takes under a minute and works without internet." />
        <section className="bg-paper px-4 pb-20 pt-6 md:px-5 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] gap-6 lg:grid-cols-[1fr_340px] lg:items-start">
            <div>
              <ReportForm />
            </div>
            <SafetyPanel />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
