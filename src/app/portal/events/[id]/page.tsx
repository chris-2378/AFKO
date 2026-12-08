import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Confidence } from "@/components/app/confidence";
import { Navbar } from "@/components/navbar";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { getOperationsEventDetails } from "@/lib/data/operations";
import { agoFrom } from "@/lib/reports";

export const metadata: Metadata = { title: "Event details · AFKO portal", robots: { index: false, follow: false } };

const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Douala",
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(iso));

export default async function EventDetailsPage({ params }: PageProps<"/portal/events/[id]">) {
  const member = await requireMember("view_map", "/portal/map");
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const details = await getOperationsEventDetails(id);
  if (!details) notFound();
  const { event, evidence, versions } = details;
  const arrivals = evidence.filter((item) => item.source === "station");
  const snapshots = versions.map((item) => {
    const snapshot = item.snapshot;
    return {
      ...item,
      status: typeof snapshot.status === "string" ? snapshot.status : "Event state",
      confidence: typeof snapshot.confidence === "number" ? snapshot.confidence : null,
    };
  });
  const offline = event.offlineSensors;

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader
          member={member}
          current="map"
          title="Event details"
          intro={`${event.area} · ${event.status} · ${event.publicStatus === "Hidden" ? "Not shown publicly" : `Public status: ${event.publicStatus}`}`}
        />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] gap-5">
            <Link href="/portal/map" className="w-fit text-sm font-semibold text-indigo underline underline-offset-2">
              Back to analyst map
            </Link>

            <section className="grid gap-4 rounded-[1.5rem] border border-mist/70 bg-white p-5 md:grid-cols-2 md:p-6">
              <div>
                <p className="text-[0.75rem] font-bold uppercase tracking-[0.08em] text-slate">Event · version {event.version}{event.version > 1 ? " · Updated" : ""}</p>
                <h2 className="mt-1 font-display text-[1.6rem] leading-tight text-charcoal">{event.area}</h2>
                <p className="mt-1 text-[0.9rem] text-slate">
                  {event.precision === "preliminary" ? "Preliminary location" : "Lower precision"}
                  {event.lat != null && event.lon != null ? ` · ${event.lat.toFixed(3)}, ${event.lon.toFixed(3)}` : ""}
                </p>
                <p className="mt-1 text-[0.82rem] text-slate">
                  Began {clock(event.tStart)} · ended {clock(event.tEnd)} · updated {agoFrom(event.updatedAt)}
                </p>
              </div>
              <div>
                <Confidence value={event.confidence} />
                <dl className="mt-4 grid grid-cols-2 gap-3 text-[0.85rem]">
                  <Metric label="Arrival fit RMS" value={event.fitErrorS == null ? "Not located from station picks" : `${event.fitErrorS.toFixed(3)} s`} />
                  <Metric label="Event version" value={`v${event.version}`} />
                  {event.truth && (
                    <>
                      <Metric label="Simulator location error" value={`${event.truth.errorKm.toFixed(2)} km`} />
                      <Metric label="Simulator timing error" value={event.truth.timingErrorS == null ? "n/a" : `${event.truth.timingErrorS.toFixed(2)} s`} />
                    </>
                  )}
                </dl>
              </div>
            </section>

            <section className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
              <h2 className="font-display text-[1.4rem] text-charcoal">Arrival times and fit</h2>
              {arrivals.length === 0 ? (
                <p className="mt-2 text-[0.9rem] text-slate">No station picks are linked to this event.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-[0.88rem]">
                    <thead className="border-b border-mist text-[0.75rem] uppercase tracking-wide text-slate">
                      <tr><th className="py-2 pr-4">Station</th><th className="py-2 pr-4">Phase</th><th className="py-2 pr-4">Arrival time (UTC)</th><th className="py-2">Fit residual</th></tr>
                    </thead>
                    <tbody className="divide-y divide-mist/60">
                      {arrivals.map((item) => {
                        const arrivalMs = (Date.parse(item.tEarliest) + Date.parse(item.tLatest)) / 2;
                        const arrival = new Date(arrivalMs).toISOString();
                        return (
                          <tr key={item.id}>
                            <td className="py-2.5 pr-4 font-semibold text-charcoal">{item.sourceRef ?? "Station"}</td>
                            <td className="py-2.5 pr-4 text-charcoal">{item.phase ?? "P"}</td>
                            <td className="py-2.5 pr-4 font-mono text-[0.8rem] text-charcoal">{arrival}</td>
                            <td className="py-2.5 text-charcoal">{item.residualS == null ? "n/a" : `${item.residualS > 0 ? "+" : ""}${item.residualS.toFixed(2)} s`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-2 text-[0.78rem] text-slate">
                Arrival time is the midpoint of the stored pick window; fit residuals compare observed and predicted P-wave times.
              </p>
            </section>

            <section className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
              <h2 className="font-display text-[1.4rem] text-charcoal">Evidence timeline</h2>
              {evidence.length === 0 ? (
                <p className="mt-2 text-[0.9rem] text-slate">No evidence is currently linked to this event.</p>
              ) : (
                <ol className="mt-4 grid gap-3">
                  {evidence.map((item) => (
                    <li key={item.id} className="border-l-2 border-indigo/25 pl-4">
                      <p className="font-semibold capitalize text-charcoal">{item.source.replaceAll("_", " ")}{item.sourceRef ? ` · ${item.sourceRef}` : ""}</p>
                      <p className="text-[0.85rem] text-slate">
                        Observed {clock(item.tEarliest)}{item.tLatest !== item.tEarliest ? ` – ${clock(item.tLatest)}` : ""}
                        {" · "}received {clock(item.receivedAt)}
                        {item.intensityMmi != null ? ` · MMI ${item.intensityMmi.toFixed(1)}` : ""}
                      </p>
                      {item.quality !== "ok" && (
                        <p className="text-[0.82rem] text-watch-strong">{item.quality}: {item.qualityReason ?? "quality flag recorded"}</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
              <h2 className="font-display text-[1.4rem] text-charcoal">Version history</h2>
              <ol className="mt-3 grid gap-3">
                <li className="rounded-xl bg-paper p-4">
                  <p className="font-semibold text-charcoal">Current · v{event.version} · {event.status}</p>
                  <p className="text-[0.82rem] text-slate">Updated {clock(event.updatedAt)}</p>
                </li>
                {snapshots.map((item) => (
                  <li key={item.version} className="rounded-xl bg-paper p-4">
                    <p className="font-semibold text-charcoal">Previous · v{item.version} · {item.status}</p>
                    <p className="text-[0.82rem] text-slate">
                      Saved {clock(item.createdAt)}{item.confidence != null ? ` · confidence ${item.confidence.toFixed(2)}` : ""}
                      {item.reason ? ` · ${item.reason}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
              {offline.length > 0 && (
                <div className="mt-4 rounded-xl border border-watch-strong/30 bg-watch/10 p-4">
                  <h3 className="font-semibold text-charcoal">Sensors offline during this event</h3>
                  {offline.map((sensor) => <p key={sensor.code} className="mt-1 text-[0.85rem] text-slate">{sensor.code} · {sensor.name}{sensor.since ? ` · since ${clock(sensor.since)}` : ""}</p>)}
                </div>
              )}
            </section>
          </div>
        </section>
      </main>
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-paper p-3"><dt className="text-[0.75rem] text-slate">{label}</dt><dd className="font-semibold text-charcoal">{value}</dd></div>;
}
