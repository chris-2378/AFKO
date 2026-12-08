import type { Metadata } from "next";
import { AlertBadge } from "@/components/app/alert-status";
import { LiveRefresh } from "@/components/app/live-refresh";
import { Navbar } from "@/components/navbar";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { getPublicMapData } from "@/lib/data/public";
import { timeAgo } from "@/lib/reports";

export const metadata: Metadata = { title: "Responder view · AFKO portal", robots: { index: false, follow: false } };

export default async function ResponderPage() {
  const member = await requireMember("view_responder", "/portal/responder");
  const data = await getPublicMapData();
  const { alert } = data;
  const latestEvent = data.events[0] ?? null;
  const instruction = alert.reviewPending
    ? "No new official warning has been issued. Follow current civil-protection guidance and wait for an authorised update."
    : alert.message;

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="responder" title="Responder view" intro="A field-ready summary of the official status, affected areas and latest public event." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-4">
            <LiveRefresh />
            {alert.reviewPending && (
              <p role="status" className="rounded-2xl border border-watch-strong/40 bg-watch/15 px-5 py-4 font-semibold text-charcoal">
                Expert review required. Official warning not issued.
              </p>
            )}
            <section className="rounded-[1.5rem] bg-charcoal p-6 text-white md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[0.8rem] font-semibold text-mist">Current official status</p>
                <AlertBadge level={alert.level} size="lg" />
              </div>
              <dl className="mt-6 grid gap-5 sm:grid-cols-2">
                <div>
                  <dt className="text-[0.78rem] font-semibold uppercase tracking-wide text-mist">Where</dt>
                  <dd className="mt-1 text-[1.15rem] font-bold">{alert.areas.join(", ")}</dd>
                </div>
                <div>
                  <dt className="text-[0.78rem] font-semibold uppercase tracking-wide text-mist">How bad</dt>
                  <dd className="mt-1 text-[1.15rem] font-bold">
                    {latestEvent ? `${latestEvent.status} · ${latestEvent.area}` : alert.level === "green" ? "No active public event" : alert.level}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.78rem] font-semibold uppercase tracking-wide text-mist">How sure</dt>
                  <dd className="mt-1 text-[1.15rem] font-bold">
                    {latestEvent ? `${Math.round(latestEvent.confidence * 100)}% · ${latestEvent.precisionLabel}` : "No event confidence available"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.78rem] font-semibold uppercase tracking-wide text-mist">Last updated</dt>
                  <dd className="mt-1 text-[1.15rem] font-bold">{timeAgo(alert.updatedMinutesAgo)}</dd>
                </div>
              </dl>
              <div className="mt-6 rounded-2xl border border-white/15 bg-white/8 p-4">
                <p className="text-[0.78rem] font-semibold uppercase tracking-wide text-mist">What to do</p>
                <p className="mt-1 text-[1rem] font-semibold leading-relaxed">{instruction}</p>
                {alert.approvedBy && <p className="mt-2 text-[0.82rem] text-mist">Official status approved by {alert.approvedBy}.</p>}
              </div>
            </section>

            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
              <h2 className="font-display text-[1.4rem] text-charcoal">Affected neighbourhoods</h2>
              {alert.areas.length ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {alert.areas.map((area) => <li key={area} className="rounded-full bg-paper px-4 py-2 text-sm font-semibold text-charcoal">{area}</li>)}
                </ul>
              ) : <p className="mt-2 text-slate">No affected neighbourhoods listed.</p>}
              {latestEvent && (
                <p className="mt-4 text-[0.85rem] text-slate">
                  Latest public event: {latestEvent.area} · {latestEvent.status} · confidence {latestEvent.confidence.toFixed(2)} · {timeAgo(latestEvent.minutesAgo)}
                </p>
              )}
            </section>
          </div>
        </section>
      </main>
    </>
  );
}
