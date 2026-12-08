import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page-header";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { ReportForm } from "@/components/report/report-form";
import { SafetyPanel } from "@/components/report/safety-panel";
import { AlertNotifications } from "@/components/app/alert-notifications";
import { ShakeSensor } from "@/components/report/shake-sensor";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Report a case · AFKO",
  description: "Felt shaking, smelt gas or saw ash or rockfall around Mount Cameroon? Report it in a few taps, even offline.",
};

export default async function ReportPage() {
  const fr = (await getLang()) === "fr";
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader
          title={fr ? "Signaler un cas" : "Report a case"}
          intro={fr ? "Dites-nous ce que vous avez ressenti ou vu. Moins d’une minute, et ça marche sans internet." : "Tell us what you felt or saw. It takes under a minute and works without internet."}
        />
        <section className="bg-paper px-4 pb-20 pt-6 md:px-5 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            <div>
              <ReportForm />
              <ShakeSensor />
            </div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6">
              <SafetyPanel />
              <AlertNotifications />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
