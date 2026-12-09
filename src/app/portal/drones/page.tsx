import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { FlyDrone, MeshDiagram } from "@/components/portal/mesh";
import { PortalHeader } from "@/components/portal/portal-header";
import { Fold } from "@/components/portal/viz";
import { requireMember } from "@/lib/auth/dal";
import { can } from "@/lib/auth/roles";
import { ensureNodes, loadNodes } from "@/lib/mesh/nodes";
import { linksOf } from "@/lib/mesh/route";
import { agoFrom } from "@/lib/reports";
import { supabaseAdmin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Drones and mesh · AFKO portal", robots: { index: false, follow: false } };

const KIND: Record<string, string> = { ground_motion: "Ground motion", gas: "Gas", thermal: "Ground heat", observation: "Observation", status: "Status" };
function dataText(kind: string, d: Record<string, unknown>) {
  if (kind === "ground_motion") return `MMI ${d.mmi ?? "?"}${d.peak_ms2 != null ? ` · peak ${d.peak_ms2} m/s²` : ""}`;
  if (kind === "gas") return `SO₂ ${d.so2_ppm ?? "?"} ppm · H₂S ${d.h2s_ppm ?? "?"} ppm`;
  if (kind === "thermal") return `${d.ground_temp_c ?? "?"} °C at ground`;
  return JSON.stringify(d).slice(0, 80);
}

/** Drones fill gaps between ground devices; the mesh carries their readings to a gateway. */
export default async function DronesPage() {
  const member = await requireMember("view_map", "/portal/drones");
  await ensureNodes();
  const nodes = await loadNodes();
  const links = linksOf(nodes).map(([a, b]) => [a, b] as [string, string]);
  const { data: packets } = await supabaseAdmin().from("mesh_packets").select("id,drone,seq,kind,observed_at,data,hops,gateway,routes_seen,simulated,evidence_id").order("received_at", { ascending: false }).limit(30);

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="drones" title="Drones and mesh" intro="Drones reach places the ground devices do not cover. Their readings hop from device to device until one with internet uploads them." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-6">
            <div className="rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6">
              <h2 className="font-display text-[1.6rem] text-charcoal">How it works</h2>
              <ol className="mt-3 grid gap-2 text-[0.9rem] sm:grid-cols-4">
                {[
                  ["Drone reads", "Ground motion, gas and ground heat where no device is."],
                  ["Signs and sends", "Each reading is signed, so nobody can fake or change it."],
                  ["Mesh carries it", "Device to device by radio. Out of reach, the drone keeps it and sends later."],
                  ["Gateway uploads", "AFKO drops copies that came by two routes; ground motion feeds the engine."],
                ].map(([h, d], i) => (
                  <li key={h} className="rounded-2xl bg-paper p-3">
                    <span className="grid size-7 place-items-center rounded-full bg-indigo text-[0.8rem] font-bold text-mint">{i + 1}</span>
                    <span className="mt-2 block font-semibold text-charcoal">{h}</span>
                    <span className="block text-slate">{d}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-[0.86rem] text-slate">
                The drone itself is not connected yet. Everything AFKO needs on its side is ready: the packet format, signatures, mesh routes, the gateway upload (<code className="text-charcoal">/api/mesh</code>) and this page.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6">
              <h2 className="font-display text-[1.6rem] text-charcoal">The mesh today</h2>
              <p className="mt-1 text-[0.9rem] text-slate">
                {nodes.length} ground devices, {nodes.filter((n) => n.role === "gateway").length} with internet, {links.length} radio links.
              </p>
              <div className="mt-4">
                <MeshDiagram nodes={nodes} links={links} />
              </div>
            </div>

            {can(member, "run_simulation") && (
              <div className="rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6">
                <h2 className="font-display text-[1.6rem] text-charcoal">Test it: simulate a flight</h2>
                <p className="mt-1 mb-4 text-[0.9rem] text-slate">A drone flies from Buea up the slopes, across the west side and down to Limbe. Simulated readings are marked and never feed the engine.</p>
                <FlyDrone nodes={nodes} links={links} />
              </div>
            )}

            <Fold title="Readings received" count={(packets ?? []).length} hint="Latest 30, newest first">
              {(packets ?? []).length === 0 ? (
                <p className="text-slate">None yet.</p>
              ) : (
                <ul className="divide-y divide-mist/60 text-[0.88rem]">
                  {(packets ?? []).map((p) => (
                    <li key={p.id} className="grid gap-1 py-2.5 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:gap-4">
                      <span className="text-slate tabular-nums">{agoFrom(p.observed_at)}</span>
                      <span className="min-w-0 text-charcoal">
                        <strong>{KIND[p.kind] ?? p.kind}</strong> · {dataText(p.kind, p.data as Record<string, unknown>)}
                        <span className="block break-words text-slate">
                          {p.drone} → {(p.hops as { node: string }[]).map((h) => h.node).join(" → ")}
                          {p.routes_seen > 1 ? ` · arrived by ${p.routes_seen} routes (copies dropped)` : ""}
                        </span>
                      </span>
                      <span className={`w-fit rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold ${p.simulated ? "bg-paper text-slate" : p.evidence_id ? "bg-forest/10 text-forest" : "bg-indigo/10 text-indigo"}`}>
                        {p.simulated ? "Simulated" : p.evidence_id ? "Used by engine" : "Stored"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Fold>
          </div>
        </section>
      </main>
    </>
  );
}
