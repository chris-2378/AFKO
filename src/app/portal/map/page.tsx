import type { Metadata } from "next";
import { LiveRefresh } from "@/components/app/live-refresh";
import { Navbar } from "@/components/navbar";
import { OperationsExplorer } from "@/components/portal/operations-explorer";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { getOperationsMapData } from "@/lib/data/operations";

export const metadata: Metadata = {
  title: "Analyst map · AFKO portal",
  robots: { index: false, follow: false },
};

/** Organisation portal, analyst map (FR-ORG-03). Only members allowed to see combined data. */
export default async function AnalystMapPage() {
  const member = await requireMember("view_map", "/portal/map");
  const data = await getOperationsMapData();
  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="map" title="Analyst map" intro="Every event the fusion engine found, with stations, seismoscopes, reports and coverage." />
        <section className="bg-paper px-4 pb-20 pt-6 md:px-5 md:pt-10">
          <div className="mx-auto mb-3 max-w-[1200px]">
            <LiveRefresh label="Live: updates as evidence arrives" />
          </div>
          <OperationsExplorer data={data} />
        </section>
      </main>
    </>
  );
}
