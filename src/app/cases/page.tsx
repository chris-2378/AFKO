import type { Metadata } from "next";
import { AlertStatus } from "@/components/app/alert-status";
import { PageHeader } from "@/components/app/page-header";
import { CasesExplorer } from "@/components/cases/cases-explorer";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { getPublicMapData } from "@/lib/data/public";
import { ROUTES } from "@/lib/constants";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Reported cases · AFKO",
  description: "Reports from around Mount Cameroon, grouped by neighbourhood. No exact locations or names are shown.",
};

export default async function ReportedCasesPage() {
  const [data, lang] = await Promise.all([getPublicMapData(), getLang()]);
  const fr = lang === "fr";
  return (
    <>
      <Navbar />
      <main id="top">
        <PageHeader
          title={fr ? "Cas signalés" : "Reported cases"}
          intro={
            fr
              ? "Ce que signalent les habitants autour du Fako, regroupé par quartier, avec la confiance de chaque événement."
              : "What people around Fako are reporting, grouped by neighbourhood, with each event's confidence."
          }
        >
          <AlertStatus alert={data.alert} />
        </PageHeader>

        <section aria-label={fr ? "Carte des cas signalés" : "Reported cases map"} className="bg-paper px-5 pb-20 pt-8 md:pt-10">
          <CasesExplorer data={data} />
          <div className="mx-auto mt-12 flex max-w-[1080px] flex-col items-start gap-4 rounded-[1.5rem] bg-charcoal p-6 text-white md:flex-row md:items-center md:justify-between md:p-8">
            <div>
              <p className="font-display text-[1.6rem] leading-tight">{fr ? "Vous avez ressenti quelque chose ?" : "Felt something?"}</p>
              <p className="mt-1 text-mist">{fr ? "Signalez-le en quelques touches. Ça marche même sans internet." : "Report it in a few taps. It works even without internet."}</p>
            </div>
            <a href={ROUTES.reportCase} className="btn btn-primary">
              {fr ? "Signaler un cas" : "Report a case"}
            </a>
          </div>
          <p className="mx-auto mt-6 max-w-[1080px] text-[0.82rem] text-slate">
            {fr
              ? "Comprend des données du simulateur AFKO pendant les essais. AFKO ne prédit pas les éruptions ; les alertes publiques sont émises uniquement par une organisation autorisée."
              : "Includes data from the AFKO simulator during testing. AFKO does not predict eruptions; public alerts are issued only by an authorised organisation."}
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
