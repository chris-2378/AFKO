import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/portal/actions";
import { PageHeader } from "@/components/app/page-header";
import { ActiveTabRow } from "./active-tab";
import { can, type Member } from "@/lib/auth/roles";

type Section = "overview" | "map" | "responder" | "alerts" | "findings" | "news" | "sms" | "sensors" | "relay" | "members" | "admin" | "notifications";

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
  ];
  return (
    <PageHeader title={title} intro={intro}>
      <div className="mt-7 flex flex-col gap-4 border-t border-white/12 pt-5 md:flex-col-reverse">
        <ActiveTabRow label="Portal">
          {links
            .filter((l) => l.show)
            .map((l) => (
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
            ))}
        </ActiveTabRow>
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
