import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/portal/actions";
import { PageHeader } from "@/components/app/page-header";
import { ActiveTabRow } from "./active-tab";
import { can, type Member } from "@/lib/auth/roles";

type Section = "overview" | "map" | "responder" | "alerts" | "findings" | "news" | "sms" | "sensors" | "relay" | "members" | "admin" | "notifications" | "simulation" | "drones";

/** The few sections most people need; the rest sit under "More" so a newcomer is not overwhelmed. */
const PRIMARY: Section[] = ["overview", "map", "alerts", "simulation", "sms", "notifications"];

/** Portal page header: title, who is signed in, and only the sections this member can open. */
export function PortalHeader({ member, current, title, intro, children }: { member: Member; current: Section; title: string; intro?: string; children?: ReactNode }) {
  const links: { id: Section; label: string; href: string; show: boolean }[] = [
    { id: "overview", label: "Overview", href: "/portal", show: true },
    { id: "map", label: "Analyst map", href: "/portal/map", show: can(member, "view_map") },
    { id: "responder", label: "Responder view", href: "/portal/responder", show: can(member, "view_responder") },
    { id: "alerts", label: "Alerts", href: "/portal/alerts", show: can(member, "decide_alerts") || can(member, "view_map") },
    { id: "findings", label: "Verdicts", href: "/portal/findings", show: can(member, "publish_verdict") || can(member, "view_map") },
    { id: "news", label: "News and rumours", href: "/portal/news", show: can(member, "publish_news") },
    { id: "notifications", label: "Staff alerts", href: "/portal/notifications", show: true },
    { id: "sms", label: "SMS", href: "/portal/sms", show: can(member, "view_sms") },
    { id: "sensors", label: "Sensors", href: "/portal/sensors", show: can(member, "view_sensors") },
    { id: "relay", label: "Relay import", href: "/portal/relay", show: can(member, "import_relay") },
    { id: "members", label: "Members", href: "/portal/members", show: can(member, "manage_members") },
    { id: "admin", label: "Organisations", href: "/portal/admin", show: member.isSuperAdmin },
    { id: "simulation", label: "Simulation", href: "/portal/simulation", show: can(member, "run_simulation") },
    { id: "drones", label: "Drones and mesh", href: "/portal/drones", show: can(member, "view_map") },
  ];
  const visible = links.filter((l) => l.show);
  const main = visible.filter((l) => PRIMARY.includes(l.id) || l.id === current);
  const more = visible.filter((l) => !main.includes(l));
  const chip = (l: (typeof links)[number]) => (
    <Link
      key={l.id}
      href={l.href}
      aria-current={l.id === current ? "page" : undefined}
      className={`shrink-0 rounded-full px-3.5 py-2 text-[0.9rem] font-semibold transition-colors ${
        l.id === current ? "bg-mint text-charcoal shadow-[0_0_18px_-4px_rgb(160_255_159/0.7)]" : "text-white hover:bg-white/12"
      }`}
    >
      {l.label}
    </Link>
  );
  return (
    <PageHeader title={title} intro={intro}>
      <div className="mt-7 flex flex-col gap-4 border-t border-white/12 pt-5 md:flex-col-reverse">
        <div className="relative flex min-w-0 items-start gap-1.5">
          {/* clipped, so the scrolling tabs never slide under the More button */}
          <div className="min-w-0 flex-1 overflow-hidden md:overflow-visible">
            <ActiveTabRow label="Portal">{main.map(chip)}</ActiveTabRow>
          </div>
          {more.length > 0 && (
            <details className="group relative shrink-0">
              <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-full border border-white/15 px-3.5 py-2 text-[0.9rem] font-semibold text-white hover:bg-white/12">
                More
                <svg viewBox="0 0 20 20" className="size-4 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m5 8 5 5 5-5" />
                </svg>
              </summary>
              <nav aria-label="More portal sections" className="absolute right-0 top-full z-40 mt-2 grid w-60 gap-0.5 rounded-2xl border border-white/10 bg-charcoal p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]">
                {more.map((l) => (
                  <Link key={l.id} href={l.href} className="rounded-xl px-3.5 py-2.5 text-[0.92rem] font-semibold text-white hover:bg-white/10">
                    {l.label}
                  </Link>
                ))}
              </nav>
            </details>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 md:justify-end">
          <p className="min-w-0 text-[0.88rem] leading-snug text-mist md:text-right">
            <span className="block font-semibold text-white md:inline">{member.fullName}</span>
            <span className="md:before:content-['_·_']">
              {[member.org?.shortName, member.isSuperAdmin ? "Super admin" : null].filter(Boolean).join(" · ")}
            </span>
          </p>
          <form action={signOut} className="shrink-0">
            <button type="submit" className="btn btn-outline !min-h-10 whitespace-nowrap !px-5 text-sm">
              Sign out
            </button>
          </form>
        </div>
      </div>
      {children}
    </PageHeader>
  );
}
