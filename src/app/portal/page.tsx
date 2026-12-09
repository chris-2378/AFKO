import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { ChangePasswordForm } from "@/components/portal/forms";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { can, ORG_PERMS, ROLE_HELP, ROLE_LABEL } from "@/lib/auth/roles";
import { getPulse } from "@/lib/data/pulse";
import { Fold, GlowPanel, Histogram, Icon, Panel, Ring, STATUS_COLORS, StackBar, Stat, Svg } from "@/components/portal/viz";

export const metadata: Metadata = { title: "Portal · AFKO", robots: { index: false, follow: false } };

const DENIED: Record<string, string> = {
  view_map: "The analyst map needs the analyst, approver or admin role, in an organisation allowed to view combined data.",
  view_responder: "The responder view is limited to members with the responder role.",
  decide_alerts: "Deciding alerts needs the approver role, in an organisation allowed to approve alerts.",
  manage_members: "Managing members needs the organisation admin role.",
  super_admin: "That page is for the AFKO super admin only.",
  publish_verdict: "Verdicts need the analyst or communications officer role, in an organisation allowed to view combined data.",
  publish_news: "News and rumour checks need the communications officer role, in an organisation allowed to publish news.",
  view_sms: "The SMS page is for approvers and admins of an organisation that approves alerts.",
};

export default async function PortalHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const member = await requireMember();
  const { denied } = await searchParams;

  const pulse = await getPulse();
  const pending = can(member, "decide_alerts") ? pulse.pending : 0;
  const seeDeliveries = can(member, "view_sms") || member.isSuperAdmin;
  const LEVEL = {
    green: { word: "Normal", cls: "bg-mint text-forest" },
    yellow: { word: "Watch", cls: "bg-watch text-charcoal" },
    red: { word: "Danger", cls: "bg-error text-white" },
  } as const;

  const cards = [
    can(member, "decide_alerts") && {
      href: "/portal/alerts",
      title: pending ? `${pending} alert${pending === 1 ? "" : "s"} waiting for a decision` : "Alerts",
      text: "Approve and send, or hold with a reason. Nothing reaches the public until an approver decides.",
      urgent: pending > 0,
      icon: Icon.bell,
    },
    can(member, "view_map") && {
      href: "/portal/map",
      title: "Analyst map",
      text: "Events with their uncertainty ovals, stations, seismoscopes, the exact report heatmap and coverage gaps.",
      icon: Icon.pulse,
    },
    can(member, "run_simulation") && {
      href: "/portal/simulation",
      title: "Simulation",
      text: "Ndemi makes test data for an organisation; see the outcome and how the score was calculated.",
      icon: Icon.pulse,
    },
    can(member, "view_map") && {
      href: "/portal/drones",
      title: "Drones and mesh",
      text: "How drone readings reach AFKO through the ground devices, and a test flight.",
      icon: Icon.antenna,
    },
    can(member, "import_relay") && {
      href: "/portal/relay",
      title: "Relay file import",
      text: "Import offline public reports from a hash-checked relay file and re-score affected events.",
      icon: Icon.log,
    },
    can(member, "view_responder") && {
      href: "/portal/responder",
      title: "Responder view",
      text: "A phone-friendly summary of the official status, affected areas and current guidance.",
      icon: Icon.shield,
    },
    !can(member, "decide_alerts") && can(member, "view_map") && {
      href: "/portal/alerts",
      title: "Alerts",
      text: "See proposed and approved alert levels and who decided them.",
      icon: Icon.bell,
    },
    (can(member, "publish_verdict") || can(member, "view_map")) && {
      href: "/portal/findings",
      title: "Verdicts",
      text: can(member, "publish_verdict")
        ? `Publish ${member.org?.shortName ?? "your organisation"}'s verdict on each event. It appears on the public findings card.`
        : "See each organisation's published verdict on recent events.",
      icon: Icon.check,
    },
    can(member, "publish_news") && {
      href: "/portal/news",
      title: "News and rumours",
      text: "Answer trending rumours as True, False or Misleading, and publish news under your organisation's name.",
      icon: Icon.message,
    },
    can(member, "view_sms") && {
      href: "/portal/sms",
      title: "SMS",
      text: "Who received each alert by SMS, who confirmed, and the messages coming in.",
      icon: Icon.message,
    },
    can(member, "manage_members") && {
      href: "/portal/members",
      title: "Members",
      text: "Add people to your organisation, set their roles, or remove them.",
      icon: Icon.people,
    },
    member.isSuperAdmin && {
      href: "/portal/admin",
      title: "Organisations and audit log",
      text: "Create and suspend organisations, set what each may do, and see every sign-in and decision.",
      icon: Icon.building,
    },
  ].filter(Boolean) as { href: string; title: string; text: string; urgent?: boolean; icon: React.ReactNode }[];

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="overview" title="Overview" intro="What you can do in the AFKO portal, based on your roles." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5">
            {/* Live status */}
            <GlowPanel>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-mint">Live status · Fako</p>
                  <h2 className="mt-1 font-display text-[1.6rem] leading-tight">
                    {pulse.level ? `${LEVEL[pulse.level.level].word} for ${pulse.level.areas.length} ${pulse.level.areas.length === 1 ? "quarter" : "quarters"}` : "Normal: no alert in force"}
                  </h2>
                  <p className="mt-1 text-[0.86rem] text-mist">
                    {pulse.level ? `Approved by ${pulse.level.org ?? "an authorised organisation"}, ${pulse.level.minutesAgo < 90 ? `${pulse.level.minutesAgo} min` : `${Math.round(pulse.level.minutesAgo / 60)} h`} ago` : "Alerts appear here once an approver decides."}
                  </p>
                </div>
                <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[0.85rem] font-bold ${LEVEL[pulse.level?.level ?? "green"].cls}`}>
                  <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-current" />
                  {LEVEL[pulse.level?.level ?? "green"].word}
                </span>
              </div>
              <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-center">
                <div className="grid grid-cols-3 gap-2">
                  <Ring tone="dark" size={96} value={pulse.stations.working} max={pulse.stations.total} center={`${pulse.stations.working}/${pulse.stations.total}`} label="Stations" caption="working now" />
                  <Ring tone="dark" size={96} value={pulse.scopes.working} max={pulse.scopes.total} center={`${pulse.scopes.working}/${pulse.scopes.total}`} label="Seismoscopes" caption="working now" />
                  <Ring tone="dark" size={96} value={Math.round((pulse.avgConfidence ?? 0) * 100)} max={100} center={pulse.avgConfidence == null ? "–" : pulse.avgConfidence.toFixed(2)} label="Confidence" caption="average, public events 7 d" />
                </div>
                <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="flex items-baseline justify-between text-[0.84rem]">
                    <span className="font-semibold">Reports, last 24 hours</span>
                    <span className="font-display text-[1.3rem] text-mint tabular-nums">{pulse.reportsToday}</span>
                  </p>
                  <div className="mt-2">
                    <Histogram tone="dark" height={70} series={pulse.reports24h} unit="reports" label="Reports per hour, last 24 hours" />
                  </div>
                </div>
              </div>
            </GlowPanel>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <Stat icon={<Svg>{Icon.bell}</Svg>} accent="watch" value={pulse.pending} label="Waiting" hint="Alerts to decide" />
              <Stat icon={<Svg>{Icon.pulse}</Svg>} value={pulse.events7d.confirmed + pulse.events7d.review} label="Events" hint="Last 7 days" />
              <Stat icon={<Svg>{Icon.people}</Svg>} accent="forest" value={pulse.reportsToday} label="Reports" hint="Last 24 hours" />
            </div>
            <Fold title="More numbers" hint="Engine decisions, events per day, stations and SMS">
              <div className="grid gap-5">
                <div className="grid grid-cols-2 gap-3">
                  <Stat icon={<Svg>{Icon.antenna}</Svg>} accent={pulse.stations.offline ? "orange" : "mint"} value={pulse.stations.offline} label="Stations offline" hint={pulse.stations.offline ? "Coverage gaps on the map" : "Full coverage"} />
                  {seeDeliveries ? (
                    <Stat icon={<Svg>{Icon.check}</Svg>} accent="forest" value={`${pulse.deliveries7d.confirmed}/${pulse.deliveries7d.total}`} label="Alerts confirmed" hint="Replies OK, last 7 days" />
                  ) : (
                    <Stat icon={<Svg>{Icon.people}</Svg>} accent="forest" value={pulse.reportsToday} label="Reports today" hint="Web, SMS, USSD and relays" />
                  )}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2">
              <Panel kicker="Last 7 days" title="What the engine decided">
                <StackBar
                  parts={[
                    { label: "Confirmed", value: pulse.events7d.confirmed, color: STATUS_COLORS.confirmed },
                    { label: "Under review", value: pulse.events7d.review, color: STATUS_COLORS.review },
                    { label: "Hidden (noise or suspected prank)", value: pulse.events7d.hidden, color: STATUS_COLORS.hidden },
                  ]}
                />
              </Panel>
              <Panel kicker="Last 7 days" title="Events per day" accent="mint">
                <Histogram series={pulse.eventsWeek} unit="events" label="Public events per day, last 7 days" />
              </Panel>
            </div>
              </div>
            </Fold>
          </div>

          <div className="mx-auto mt-10 grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5">
            <div className="grid min-w-0 content-start gap-4">
              <h2 className="font-display text-[1.6rem] text-charcoal">Your sections</h2>
              {denied && DENIED[denied] && (
                <p role="alert" className="rounded-2xl border border-watch-strong/40 bg-watch/15 px-5 py-4 text-[0.95rem] text-charcoal">
                  {DENIED[denied]}
                </p>
              )}
              {member.org?.suspended && (
                <p role="alert" className="rounded-2xl bg-error/8 px-5 py-4 text-[0.95rem] font-medium text-error">
                  {member.org.shortName} is suspended. Contact the AFKO super admin.
                </p>
              )}
              {cards.length === 0 && !member.org?.suspended && (
                <p className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-6 text-slate">
                  Your roles do not open any portal section yet. Seismoscope readings and the responder view are coming next.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cards.map((c) => (
                  <Link
                    key={c.href + c.title}
                    href={c.href}
                    className={`group flex flex-col rounded-[1.5rem] border p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] transition-all hover:-translate-y-0.5 ${
                      c.urgent ? "border-watch-strong/50 bg-watch/15 hover:border-watch-strong" : "border-mist/60 bg-white hover:border-indigo/40"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-xl ${c.urgent ? "bg-watch text-charcoal" : "bg-indigo text-mint"}`}>
                        <Svg>{c.icon}</Svg>
                      </span>
                      <span className="font-display text-[1.3rem] leading-tight text-charcoal">{c.title}</span>
                    </span>
                    <span className="mt-2 flex-1 text-[0.9rem] leading-snug text-slate">{c.text}</span>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo">
                      Open
                      <svg viewBox="0 0 20 20" className="size-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 10h12m-5-5 5 5-5 5" />
                      </svg>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
            <Fold title="Your account" hint="Your organisation, your roles, and your password">
              <div className="grid gap-4 md:grid-cols-2">
              <div className="relative overflow-hidden rounded-[1.25rem] bg-paper p-5">
                <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-indigo via-navy to-mint" />
                <p className="text-[0.75rem] font-bold uppercase tracking-[0.08em] text-slate">Your organisation</p>
                {member.org ? (
                  <>
                    <p className="mt-1 text-[1.1rem] font-bold text-charcoal">
                      {member.org.name}
                      {member.org.verified && <span className="ml-2 align-middle text-[0.75rem] font-semibold text-forest">Verified</span>}
                    </p>
                    <ul className="mt-3 grid gap-1 text-[0.88rem]">
                      {ORG_PERMS.filter((p) => p.field !== "verified").map((p) => {
                        const on = { can_view_combined: member.org!.canViewCombined, can_approve_alerts: member.org!.canApproveAlerts, can_publish_news: member.org!.canPublishNews }[p.field];
                        return (
                          <li key={p.field} className={on ? "text-charcoal" : "text-slate/70 line-through"}>
                            {p.label}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="mt-1 text-slate">None</p>
                )}
                <p className="mt-5 text-[0.75rem] font-bold uppercase tracking-[0.08em] text-slate">Your roles</p>
                <ul className="mt-2 grid gap-2">
                  {member.isSuperAdmin && (
                    <li className="text-[0.9rem]">
                      <span className="font-semibold text-charcoal">Super admin</span>
                      <span className="block text-[0.8rem] text-slate">Runs AFKO: organisations, permissions, audit log</span>
                    </li>
                  )}
                  {member.roles.map((r) => (
                    <li key={r} className="text-[0.9rem]">
                      <span className="font-semibold text-charcoal">{ROLE_LABEL[r]}</span>
                      <span className="block text-[0.8rem] text-slate">{ROLE_HELP[r]}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <details className="group rounded-[1.25rem] bg-paper p-5 self-start">
                <summary className="cursor-pointer list-none font-bold text-charcoal">
                  Change password <span className="text-[0.85rem] font-normal text-slate">(do this after your first sign-in)</span>
                </summary>
                <div className="mt-4">
                  <ChangePasswordForm />
                </div>
              </details>
              </div>
            </Fold>


          </div>
        </section>
      </main>
    </>
  );
}
