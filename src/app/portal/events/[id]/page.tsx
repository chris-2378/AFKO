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
  const b = event.breakdown as {
    S?: number; K?: number; P?: number; stationsTriggered?: number; stationsWorking?: number; seismoscopesAgree?: number; seismoscopesWithReading?: number;
    reportsCounted?: number; reportsTotal?: number; quarters?: number; trustSum?: number; spread?: number; consistency?: number; fallsWithDistance?: boolean | null;
    scopeReadings?: { code: string; peakMm: number; directionDeg: number | null; agrees: boolean }[];
    elevationBands?: { id: string; label: string; reports: number; meanMmi: number | null; maxMmi: number | null }[];
    baseline?: { last24h: number; perDay: number; above: boolean }; levelReason?: string; magnitude?: number;
  };
  const shakes = evidence.filter((e) => e.source === "phone_shake").length;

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
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5">
            <Link href="/portal/map" className="w-fit text-sm font-semibold text-indigo underline underline-offset-2">
              Back to analyst map
            </Link>

            <section className="grid gap-4 rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:grid-cols-2 md:p-6">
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

            {/* FR-ORG-04 / SRS 5.3: confidence by source */}
            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
              <h2 className="font-display text-[1.4rem] text-charcoal">Confidence by source</h2>
              <p className="mt-1 text-[0.85rem] text-slate">C = 0.5 × S (stations) + 0.2 × K (seismoscopes) + 0.3 × P (people) = {event.confidence.toFixed(2)}</p>
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                <Part letter="S" weight={0.5} value={b.S ?? 0} title="Stations" lines={[`${b.stationsTriggered ?? 0} triggered of ${b.stationsWorking ?? 0} working`, (b.stationsTriggered ?? 0) < 2 ? "Zero unless at least 2 trigger" : "Triggered ÷ working"]} />
                <Part letter="K" weight={0.2} value={b.K ?? 0} title="Seismoscopes" lines={[`${b.seismoscopesAgree ?? 0} of ${b.seismoscopesWithReading ?? 0} readings agree`, "Peak above threshold, motion along the line to the source"]} />
                <Part
                  letter="P"
                  weight={0.3}
                  value={b.P ?? 0}
                  title="People"
                  lines={[
                    `${b.reportsCounted ?? 0} counted of ${b.reportsTotal ?? 0} reports${shakes ? ` (${shakes} phone sensor${shakes === 1 ? "" : "s"})` : ""}`,
                    `trust ${b.trustSum ?? 0} · ${b.quarters ?? 0} quarter${b.quarters === 1 ? "" : "s"} · consistency ${Math.round((b.consistency ?? 0) * 100)}%`,
                    b.fallsWithDistance === false ? "Intensity does not fall with distance: prank pattern" : b.fallsWithDistance ? "Intensity falls with distance, as expected" : "Too few distances to test the fall-off",
                  ]}
                />
              </div>
              {b.baseline && (
                <p className={`mt-4 rounded-xl p-3 text-[0.88rem] ${b.baseline.above ? "bg-watch/20 font-semibold text-charcoal" : "bg-paper text-slate"}`}>
                  7-day baseline: {b.baseline.last24h} event{b.baseline.last24h === 1 ? "" : "s"} in the 24 hours to this one, against a usual {b.baseline.perDay} a day.
                  {b.baseline.above ? " Activity is clearly above normal" + (b.levelReason ? ", so the proposed level was raised to Yellow." : ".") : " Within normal activity."}
                </p>
              )}
            </section>

            {(b.scopeReadings?.length ?? 0) > 0 && (
              <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">Seismoscope readings</h2>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {b.scopeReadings!.map((r) => (
                    <li key={r.code} className="flex items-center justify-between gap-3 rounded-xl bg-paper p-3 text-[0.88rem]">
                      <span className="font-semibold text-charcoal">{r.code}</span>
                      <span className="text-slate">
                        {r.peakMm} mm{r.directionDeg != null ? ` · ${r.directionDeg}°` : ""}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[0.78rem] font-bold ${r.agrees ? "bg-forest/15 text-forest" : "bg-mist/60 text-slate"}`}>{r.agrees ? "Agrees" : "Does not agree"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* FR-FUS-07 */}
            {(b.elevationBands?.length ?? 0) > 0 && (
              <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">Felt intensity by elevation</h2>
                <p className="mt-1 text-[0.85rem] text-slate">Consistent reports, grouped by height on the mountain (SRTM elevation grid).</p>
                <div className="mt-4 grid gap-2">
                  {b.elevationBands!.map((band) => (
                    <div key={band.id} className="grid grid-cols-[120px_1fr_auto] items-center gap-3 text-[0.88rem]">
                      <span className="font-semibold text-charcoal">{band.label}</span>
                      <span className="h-3 overflow-hidden rounded-full bg-paper" aria-hidden="true">
                        <span className="block h-full rounded-full bg-indigo" style={{ width: `${Math.min(100, ((band.meanMmi ?? 0) / 8) * 100)}%` }} />
                      </span>
                      <span className="tabular-nums text-slate">
                        MMI {band.meanMmi?.toFixed(1)} avg · {band.reports} report{band.reports === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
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

            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
              <h2 className="font-display text-[1.4rem] text-charcoal">Evidence timeline</h2>
              {evidence.length === 0 ? (
                <p className="mt-2 text-[0.9rem] text-slate">No evidence is currently linked to this event.</p>
              ) : (
                <ol className="mt-4 grid gap-3">
                  {evidence.map((item) => (
                    <li key={item.id} className="border-l-2 border-indigo/25 pl-4">
                      <p className="font-semibold capitalize text-charcoal">{item.source === "phone_shake" ? "Phone sensor" : item.source.replaceAll("_", " ")}
                        {item.sourceRef && !/^[0-9a-f]{8}-/i.test(item.sourceRef) ? ` · ${item.sourceRef}` : ""}
                        {item.quarterId ? ` · ${item.quarterId.replaceAll("-", " ")}` : ""}</p>
                      <p className="text-[0.85rem] text-slate">
                        Observed {clock(item.tEarliest)}{item.tLatest !== item.tEarliest ? ` – ${clock(item.tLatest)}` : ""}
                        {" · "}received {clock(item.receivedAt)}
                        {item.intensityMmi != null ? ` · MMI ${item.intensityMmi.toFixed(1)}` : ""}
                      </p>
                      {(item.detail || item.elevationM != null || item.channel) && (
                        <p className="text-[0.82rem] text-charcoal/80">
                          {[item.detail, item.channel && item.channel !== "simulator" ? `via ${item.channel}` : item.channel, item.elevationM != null ? `${item.elevationM} m` : null].filter(Boolean).join(" · ")}
                        </p>
                      )}
                      {item.media.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {item.media.map((m) =>
                            m.kind === "photo" ? (
                              <a key={m.url} href={m.url} target="_blank" rel="noopener noreferrer">
                                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link to a private file */}
                                <img src={m.url} alt="Photo sent with this report" className="size-20 rounded-lg object-cover" />
                              </a>
                            ) : (
                              <audio key={m.url} src={m.url} controls className="h-10 max-w-full" aria-label={`Voice note, ${m.durationS ?? "?"} seconds`} />
                            ),
                          )}
                        </div>
                      )}
                      {item.quality !== "ok" && (
                        <p className="text-[0.82rem] text-watch-strong">{item.quality}: {item.qualityReason ?? "quality flag recorded"}</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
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

function Part({ letter, weight, value, title, lines }: { letter: string; weight: number; value: number; title: string; lines: string[] }) {
  return (
    <div className="rounded-xl bg-paper p-4">
      <p className="flex items-baseline justify-between">
        <span className="font-semibold text-charcoal">
          {letter} · {title}
        </span>
        <span className="tabular-nums text-[0.85rem] text-slate">
          {value.toFixed(2)} × {weight} = {(value * weight).toFixed(2)}
        </span>
      </p>
      <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white" aria-hidden="true">
        <span className="block h-full rounded-full bg-charcoal" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      {lines.map((l) => (
        <p key={l} className="mt-1.5 text-[0.82rem] text-slate">
          {l}
        </p>
      ))}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-paper p-3"><dt className="text-[0.75rem] text-slate">{label}</dt><dd className="font-semibold text-charcoal">{value}</dd></div>;
}
