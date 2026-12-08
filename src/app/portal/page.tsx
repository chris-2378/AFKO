import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { ChangePasswordForm } from "@/components/portal/forms";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { can, ORG_PERMS, ROLE_HELP, ROLE_LABEL } from "@/lib/auth/roles";
import { supabaseSession } from "@/lib/supabase/session";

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

  let pending = 0;
  if (can(member, "decide_alerts")) {
    const { count } = await (await supabaseSession()).from("alerts").select("id", { count: "exact", head: true }).eq("status", "proposed");
    pending = count ?? 0;
  }

  const cards = [
    can(member, "decide_alerts") && {
      href: "/portal/alerts",
      title: pending ? `${pending} alert${pending === 1 ? "" : "s"} waiting for a decision` : "Alerts",
      text: "Approve and send, or hold with a reason. Nothing reaches the public until an approver decides.",
      urgent: pending > 0,
    },
    can(member, "view_map") && {
      href: "/portal/map",
      title: "Analyst map",
      text: "Events with their uncertainty ovals, stations, seismoscopes, the exact report heatmap and coverage gaps.",
    },
    can(member, "import_relay") && {
      href: "/portal/relay",
      title: "Relay file import",
      text: "Import offline public reports from a hash-checked relay file and re-score affected events.",
    },
    can(member, "view_responder") && {
      href: "/portal/responder",
      title: "Responder view",
      text: "A phone-friendly summary of the official status, affected areas and current guidance.",
    },
    !can(member, "decide_alerts") && can(member, "view_map") && {
      href: "/portal/alerts",
      title: "Alerts",
      text: "See proposed and approved alert levels and who decided them.",
    },
    (can(member, "publish_verdict") || can(member, "view_map")) && {
      href: "/portal/findings",
      title: "Verdicts",
      text: can(member, "publish_verdict")
        ? `Publish ${member.org?.shortName ?? "your organisation"}'s verdict on each event. It appears on the public findings card.`
        : "See each organisation's published verdict on recent events.",
    },
    can(member, "publish_news") && {
      href: "/portal/news",
      title: "News and rumours",
      text: "Answer trending rumours as True, False or Misleading, and publish news under your organisation's name.",
    },
    can(member, "view_sms") && {
      href: "/portal/sms",
      title: "SMS",
      text: "Who received each alert by SMS, who confirmed, and the messages coming in.",
    },
    can(member, "manage_members") && {
      href: "/portal/members",
      title: "Members",
      text: "Add people to your organisation, set their roles, or remove them.",
    },
    member.isSuperAdmin && {
      href: "/portal/admin",
      title: "Organisations and audit log",
      text: "Create and suspend organisations, set what each may do, and see every sign-in and decision.",
    },
  ].filter(Boolean) as { href: string; title: string; text: string; urgent?: boolean }[];

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="overview" title="Overview" intro="What you can do in the AFKO portal, based on your roles." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="grid content-start gap-4">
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
                <p className="rounded-[1.5rem] border border-mist/70 bg-white p-6 text-slate">
                  Your roles do not open any portal section yet. Seismoscope readings and the responder view are coming next.
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {cards.map((c) => (
                  <Link
                    key={c.href + c.title}
                    href={c.href}
                    className={`group flex flex-col rounded-[1.5rem] border p-6 transition-colors ${
                      c.urgent ? "border-watch-strong/50 bg-watch/15 hover:border-watch-strong" : "border-mist/70 bg-white hover:border-slate"
                    }`}
                  >
                    <span className="font-display text-[1.45rem] leading-tight text-charcoal">{c.title}</span>
                    <span className="mt-2 flex-1 text-[0.93rem] leading-relaxed text-slate">{c.text}</span>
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

            <aside className="grid content-start gap-4">
              <div className="rounded-[1.5rem] border border-mist/70 bg-white p-6">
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
              <details className="group rounded-[1.5rem] border border-mist/70 bg-white p-6">
                <summary className="cursor-pointer list-none font-bold text-charcoal">
                  Change password <span className="text-[0.85rem] font-normal text-slate">(do this after your first sign-in)</span>
                </summary>
                <div className="mt-4">
                  <ChangePasswordForm />
                </div>
              </details>
            </aside>
          </div>
        </section>
      </main>
    </>
  );
}
