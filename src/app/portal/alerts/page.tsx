import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertBadge } from "@/components/app/alert-status";
import { Navbar } from "@/components/navbar";
import { AlertDecision } from "@/components/portal/forms";
import { RaiseAlertForm } from "@/components/portal/raise-alert";
import { QUARTERS } from "@/lib/map/quarters";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { can } from "@/lib/auth/roles";
import { agoFrom } from "@/lib/reports";
import { supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";
import { Ring } from "@/components/portal/viz";

export const metadata: Metadata = { title: "Alerts · AFKO portal", robots: { index: false, follow: false } };

type Row = {
  id: string;
  event_id: string | null;
  level: "green" | "yellow" | "red";
  status: "proposed" | "approved" | "held" | "superseded";
  message: string;
  areas: string[];
  hold_reason: string | null;
  decided_by: string | null;
  decided_by_label: string | null;
  decided_by_org: string | null;
  proposed_at: string;
  decided_at: string | null;
  events: {
    area: string | null;
    status: string;
    confidence: number;
    max_mmi: number | null;
    magnitude: number | null;
    version: number;
    breakdown: { S?: number; K?: number; P?: number; stationsTriggered?: number; stationsWorking?: number; seismoscopesAgree?: number; seismoscopesWithReading?: number; reportsCounted?: number; quarters?: number };
  } | null;
};

/** FR-ALR-01..03, FR-ALR-05: proposals wait for an approver; every decision is named and logged. */
const DONE: Record<string, string> = {
  approve: "Approved and sent. The public status now shows this level.",
  hold: "Held. The reason is recorded in the audit log.",
  end: "Alert ended. The public status is back to Normal.",
  raised: "Alert sent. The public status shows it and phones with alerts on are being notified.",
};

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const member = await requireMember(undefined, "/portal/alerts");
  const decide = can(member, "decide_alerts");
  if (!decide && !can(member, "view_map")) redirect("/portal?denied=decide_alerts");

  const { data } = await (await supabaseSession())
    .from("alerts")
    .select("id,event_id,level,status,message,areas,hold_reason,decided_by,decided_by_label,decided_by_org,proposed_at,decided_at,events(area,status,confidence,max_mmi,magnitude,version,breakdown)")
    .order("proposed_at", { ascending: false })
    .limit(60);
  const alerts = (data ?? []) as unknown as Row[];

  // who decided: names come from profiles across organisations, so read them on the server
  const ids = [...new Set(alerts.flatMap((a) => (a.decided_by ? [a.decided_by] : [])))];
  const [people, orgs] = await Promise.all([
    ids.length ? supabaseAdmin().from("profiles").select("id,full_name").in("id", ids) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    supabaseAdmin().from("organisations").select("id,short_name"),
  ]);
  const name = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));
  const org = new Map((orgs.data ?? []).map((o) => [o.id, o.short_name]));
  const by = (a: Row) => [(a.decided_by ? name.get(a.decided_by) : null) ?? a.decided_by_label, a.decided_by_org ? org.get(a.decided_by_org) : null].filter(Boolean).join(", ");

  const ago = agoFrom;
  const proposed = alerts.filter((a) => a.status === "proposed");
  const inForce = alerts.filter((a) => a.status === "approved");
  const history = alerts.filter((a) => a.status === "held" || a.status === "superseded").slice(0, 20);

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader
          member={member}
          current="alerts"
          title="Alerts"
          intro={decide ? "The fusion engine proposes a level. Nothing reaches the public until you approve it." : "Proposed and approved alert levels. Only approvers can decide."}
        />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8">
            {done && DONE[done] && (
              <p role="status" className="rounded-2xl border border-forest/25 bg-forest/8 px-5 py-4 font-semibold text-forest">
                {DONE[done]}
              </p>
            )}
            <div>
              <h2 className="font-display text-[1.7rem] text-charcoal">In force</h2>
              {inForce.length === 0 ? (
                <p className="mt-2 text-slate">No alert in force. The public sees Normal.</p>
              ) : (
                <div className="mt-3 grid gap-4">
                  {inForce.map((a) => (
                    <AlertCard key={a.id} a={a} ago={ago} by={by(a)}>
                      {decide && <AlertDecision alertId={a.id} mode="approved" />}
                    </AlertCard>
                  ))}
                </div>
              )}
            </div>

            {decide && (
              <details className="group rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                  <span>
                    <span className="block font-display text-[1.4rem] text-charcoal">Raise an alert now</span>
                    <span className="block text-[0.88rem] text-slate">When a reliable body has confirmed a danger, send it to everyone without waiting for the engine.</span>
                  </span>
                  <span aria-hidden="true" className="text-2xl text-slate transition-transform group-open:rotate-45">+</span>
                </summary>
                <div className="mt-5 border-t border-mist/60 pt-5">
                  <RaiseAlertForm quarters={QUARTERS.map((q) => ({ id: q.id, name: q.name, town: q.town }))} />
                </div>
              </details>
            )}

            <div>
              <h2 className="font-display text-[1.7rem] text-charcoal">Waiting for a decision</h2>
              {proposed.length === 0 ? (
                <p className="mt-2 text-slate">Nothing waiting. Proposals appear here when an event is confirmed and felt.</p>
              ) : (
                <div className="mt-3 grid gap-4">
                  {proposed.map((a) => (
                    <AlertCard key={a.id} a={a} ago={ago} by="">
                      {decide ? <AlertDecision alertId={a.id} mode="proposed" /> : <p className="mt-3 text-[0.88rem] text-slate">Waiting for an approver.</p>}
                    </AlertCard>
                  ))}
                </div>
              )}
            </div>

            {history.length > 0 && (
              <div>
                <h2 className="font-display text-[1.7rem] text-charcoal">Earlier decisions</h2>
                <ul className="mt-3 divide-y divide-mist/60 rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)]">
                  {history.map((a) => (
                    <li key={a.id} className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
                      <AlertBadge level={a.level} />
                      <span className="min-w-0 flex-1 text-[0.9rem] text-charcoal">
                        <span className="font-semibold">{a.status === "held" ? "Held" : "Ended or replaced"}</span>
                        {a.events?.area ? ` · ${a.events.area}` : ""}
                        {a.hold_reason ? <span className="block text-slate">Reason: {a.hold_reason}</span> : null}
                      </span>
                      <span className="text-[0.82rem] text-slate">
                        {by(a) || "automatic"} · {ago(a.decided_at ?? a.proposed_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </main>
    </>
  );
}

function AlertCard({ a, ago, by, children }: { a: Row; ago: (iso: string | null) => string; by: string; children?: React.ReactNode }) {
  const e = a.events;
  const b = e?.breakdown ?? {};
  const live = a.status === "approved";
  const tone = live ? "dark" : "light";
  const stripe = a.level === "red" ? "bg-error" : a.level === "yellow" ? "bg-watch" : "bg-mint";
  return (
    <article
      className={`relative min-w-0 overflow-hidden rounded-[1.5rem] p-5 md:p-6 ${
        live ? "glow-panel text-white" : "border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)]"
      }`}
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${stripe}`} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <AlertBadge level={a.level} />
            <span className={`text-[0.85rem] ${live ? "text-mist" : "text-slate"}`}>
              {live ? `Approved by ${by} · ${ago(a.decided_at)}` : `Proposed ${ago(a.proposed_at)} by the fusion engine`}
            </span>
          </div>
          <p className={`mt-3 text-[1.05rem] font-semibold ${live ? "text-white" : "text-charcoal"}`}>{a.message}</p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            {(a.areas.length ? a.areas : ["Fako"]).map((q) => (
              <span key={q} className={`rounded-full px-2.5 py-0.5 text-[0.78rem] font-semibold ${live ? "bg-white/10 text-white" : "bg-indigo/8 text-indigo"}`}>
                {q}
              </span>
            ))}
          </p>
          {e && (
            <p className={`mt-3 text-[0.86rem] ${live ? "text-mist" : "text-slate"}`}>
              <span className={`font-semibold ${live ? "text-white" : "text-charcoal"}`}>{e.status}</span> · {e.area} · v{e.version}
              {e.magnitude != null ? ` · M ${e.magnitude.toFixed(1)} (indicative)` : ""}
              {e.max_mmi != null ? ` · felt up to MMI ${e.max_mmi.toFixed(1)}` : " · not felt"} · {b.reportsCounted ?? 0} reports from {b.quarters ?? 0}{" "}
              {b.quarters === 1 ? "quarter" : "quarters"}
            </p>
          )}
          {a.event_id && (
            <Link href={`/portal/events/${a.event_id}`} className={`mt-3 inline-flex text-sm font-semibold underline underline-offset-2 ${live ? "text-mint" : "text-indigo"}`}>
              Review event evidence and history
            </Link>
          )}
          {children}
        </div>
        {e && (
          <div className={`grid grid-cols-3 gap-3 self-start rounded-2xl p-4 ${live ? "border border-white/10 bg-white/5" : "bg-paper"}`}>
            <Ring tone={tone} size={84} value={Math.round(e.confidence * 100)} max={100} center={e.confidence.toFixed(2)} label="Confidence" />
            <Ring tone={tone} size={84} value={b.stationsTriggered ?? 0} max={b.stationsWorking ?? 0} center={`${b.stationsTriggered ?? 0}/${b.stationsWorking ?? 0}`} label="Stations" />
            <Ring
              tone={tone}
              size={84}
              value={b.seismoscopesAgree ?? 0}
              max={b.seismoscopesWithReading ?? 0}
              center={`${b.seismoscopesAgree ?? 0}/${b.seismoscopesWithReading ?? 0}`}
              label="Seismoscopes"
            />
          </div>
        )}
      </div>
    </article>
  );
}
