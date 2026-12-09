import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { PortalHeader } from "@/components/portal/portal-header";
import { RunCard, SimulationRunner } from "@/components/portal/simulation";
import { requireMember } from "@/lib/auth/dal";
import { aiConfigured } from "@/lib/ai/gemini";
import { recentRuns } from "@/lib/sim/run";
import { supabaseAdmin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Simulation · AFKO portal", robots: { index: false, follow: false } };

/**
 * Simulation sandbox: Ndemi makes test data for one organisation, AFKO's fusion engine
 * scores it in memory, and the result is shown with its confidence breakdown.
 * Nothing here touches live evidence, events, the map, alerts or the public site.
 */
export default async function SimulationPage({ searchParams }: { searchParams: Promise<{ org?: string }> }) {
  const member = await requireMember("run_simulation", "/portal/simulation");
  const { org: wanted } = await searchParams;
  const { data } = await supabaseAdmin().from("organisations").select("id,short_name,kind,suspended").eq("suspended", false).order("short_name");
  const all = (data ?? []).filter((o) => o.short_name !== "AFKO");
  const orgs = member.isSuperAdmin ? all : all.filter((o) => o.id === member.org?.id);
  const minat = orgs.find((o) => /^MINAT/.test(o.short_name));
  const initial = orgs.find((o) => o.id === wanted)?.id ?? minat?.id ?? orgs[0]?.id ?? "";
  const runs = initial ? await recentRuns(initial, 8) : [];
  const ai = aiConfigured();

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="simulation" title="Simulation" intro="Test AFKO with realistic data for an organisation, and see how the engine decides and scores it." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-6">
            <p className="rounded-2xl border border-indigo/20 bg-indigo/5 px-5 py-3 text-[0.9rem] text-charcoal">
              <strong>Test only.</strong> Simulated data stays in this page: it never reaches the public site, the map, alerts or the real data.{" "}
              {ai ? "Ndemi makes new data each time, different from earlier runs." : "Ndemi is not switched on yet (GEMINI_API_KEY), so the built-in generator makes the data."}
            </p>
            <div className="rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6">
              <h2 className="font-display text-[1.6rem] text-charcoal">Run a simulation</h2>
              <p className="mt-1 text-[0.9rem] text-slate">
                Data comes from several sources: stations, seismoscopes, the web app, SMS, USSD, community relays, phone shake sensors and the organisation&apos;s own field team.
              </p>
              <div className="mt-5">
                {orgs.length ? <SimulationRunner orgs={orgs} initial={initial} /> : <p className="text-slate">No organisation to simulate.</p>}
              </div>
            </div>
            {runs.length > 0 && (
              <div className="grid gap-3">
                <h2 className="font-display text-[1.5rem] text-charcoal">Earlier runs · {orgs.find((o) => o.id === initial)?.short_name}</h2>
                {runs.map((r) => (
                  <RunCard key={r.id} run={r} open={false} />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
