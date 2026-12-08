import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertBadge } from "@/components/app/alert-status";
import { Confidence } from "@/components/app/confidence";
import { Navbar } from "@/components/navbar";
import { VerdictForm } from "@/components/portal/content-forms";
import { PortalHeader } from "@/components/portal/portal-header";
import { VerdictList } from "@/components/app/verdicts";
import { requireMember } from "@/lib/auth/dal";
import { can } from "@/lib/auth/roles";
import { getFindings } from "@/lib/data/content";
import { agoFrom, intensityWord } from "@/lib/reports";

export const metadata: Metadata = { title: "Verdicts · AFKO portal", robots: { index: false, follow: false } };

/** FR-ORG-07: each organisation publishes its own verdict; FR-PUB-04 shows them side by side. */
export default async function FindingsPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const member = await requireMember(undefined, "/portal/findings");
  const publish = can(member, "publish_verdict");
  if (!publish && !can(member, "view_map")) redirect("/portal?denied=publish_verdict");
  const events = await getFindings(7, 12);

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader
          member={member}
          current="findings"
          title="Verdicts"
          intro={
            publish
              ? `Recent public events. Your verdict appears on the public findings card under ${member.org?.shortName}, next to other organisations'.`
              : "Recent public events and each organisation's published verdict."
          }
        />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5">
            {done && ["Confirmed", "Under review", "Not confirmed", "False alarm"].includes(done) && (
              <p role="status" className="rounded-2xl border border-forest/25 bg-forest/8 px-5 py-4 font-semibold text-forest">
                Published. The public findings now show {member.org?.shortName}: {done}.
              </p>
            )}
            {events.length === 0 && <p className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-6 text-slate">No public events in the last 7 days.</p>}
            {events.map((e) => {
              const mine = e.verdicts.find((v) => v.org.id === member.org?.id) ?? null;
              return (
                <article key={e.id} className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
                  <div className="grid gap-4 md:grid-cols-[1fr_260px] md:items-start">
                    <div className="min-w-0">
                      <h2 className="font-display text-[1.45rem] leading-tight text-charcoal">{e.area ?? "Fako"}</h2>
                      <p className="mt-1 text-[0.9rem] text-slate">
                        {agoFrom(e.tStart)} · {e.status} · {e.maxMmi != null ? `${intensityWord(e.maxMmi)} shaking` : "not felt"} · {e.reports} {e.reports === 1 ? "report" : "reports"}
                      </p>
                      {e.official && (
                        <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.88rem] text-charcoal">
                          Official level <AlertBadge level={e.official.level} /> approved by {e.official.org}
                        </p>
                      )}
                    </div>
                    <Confidence value={e.confidence} />
                  </div>
                  <VerdictList verdicts={e.verdicts} />
                  {publish && (
                    <details className="mt-4 rounded-2xl bg-paper p-4" open={!mine}>
                      <summary className="cursor-pointer font-semibold text-charcoal">{mine ? `Change ${member.org?.shortName}'s verdict` : `Publish ${member.org?.shortName}'s verdict`}</summary>
                      <div className="mt-3">
                        <VerdictForm eventId={e.id} current={mine} orgName={member.org?.shortName ?? ""} />
                      </div>
                    </details>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
}
