import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { SettingsForm } from "@/components/portal/content-forms";
import { CreateOrganisationForm, OrgSwitch } from "@/components/portal/forms";
import { configFromSettings } from "@/lib/fusion/config";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { ORG_PERMS } from "@/lib/auth/roles";
import { agoFrom } from "@/lib/reports";
import { supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";
import { actionGroup, getAdminPulse } from "@/lib/data/pulse";
import { Fold, GlowPanel, Histogram, Icon, Panel, RankBars, Ring, Stat, Svg } from "@/components/portal/viz";

export const metadata: Metadata = { title: "Organisations · AFKO portal", robots: { index: false, follow: false } };

const ACTION_LABEL: Record<string, string> = {
  "auth.sign_in": "Signed in",
  "auth.sign_out": "Signed out",
  "auth.password_changed": "Changed password",
  "alert.proposed": "Alert proposed (fusion engine)",
  "alert.withdrawn": "Proposal withdrawn (fusion engine)",
  "alert.approved": "Approved alert",
  "alert.held": "Held alert",
  "alert.ended": "Ended alert",
  "alert.raised": "Raised alert (confirmed by a reliable body)",
  "simulation.run": "Ran a simulation (test data only)",
  "simulation.drone_flight": "Simulated a drone flight (test data only)",
  "member.created": "Added member",
  "member.roles_changed": "Changed roles",
  "member.removed": "Removed member",
  "organisation.created": "Created organisation",
  "organisation.updated": "Changed organisation",
  "verdict.published": "Published verdict",
  "post.published": "Published news",
  "post.deleted": "Deleted news post",
  "rumour.checked": "Published rumour check",
  "rumour.dismissed": "Dismissed rumours",
  "relay.added": "Added community relay",
  "relay.removed": "Removed community relay",
  "organisation.charts_changed": "Changed public charts",
  "settings.updated": "Changed system settings",
  "alert.proposal_updated": "Proposal updated (fusion engine)",
  "sensor.registered": "Registered sensor",
  "sensor.custodian_assigned": "Assigned seismoscope custodian",
  "seismoscope.reading_submitted": "Entered seismoscope reading",
  "seismoscope.csv_imported": "Imported seismoscope file",
  "super_admin.granted": "Granted super admin",
};

/** Colour chip per kind of action (always with its text label). */
const GROUP_STYLE: Record<string, string> = {
  "Alert decisions": "bg-watch/30 text-[#6b4f00]",
  "Sign-ins": "bg-paper text-slate",
  Members: "bg-indigo/10 text-indigo",
  "Organisations and settings": "bg-orange/15 text-[#93410a]",
  "Verdicts and news": "bg-forest/10 text-forest",
  "Sensors and relay": "bg-navy/10 text-navy",
  Other: "bg-paper text-slate",
};

/** FR-SA-01..04: organisations, their permissions, and the audit log. */
export default async function AdminPage() {
  const member = await requireMember("super_admin", "/portal/admin");
  const db = await supabaseSession(); // RLS: the super admin policies apply

  const [{ data: orgs }, { data: log }, { data: profiles }, { data: settingRows }, pulse] = await Promise.all([
    db.from("organisations").select("*").order("short_name"),
    db.from("audit_log").select("id,actor_id,actor_label,organisation_id,action,target_type,details,created_at").order("created_at", { ascending: false }).limit(60),
    supabaseAdmin().from("profiles").select("id,full_name,organisation_id"),
    db.from("settings").select("key,value").in("key", ["fusion", "map_area"]),
    getAdminPulse(),
  ]);
  const cfg = configFromSettings((settingRows ?? []) as { key: string; value: Record<string, unknown> }[]);
  const perDevice = (settingRows?.find((r) => r.key === "fusion")?.value as { per_device_limit_min?: number } | undefined)?.per_device_limit_min ?? 10;
  const settingValues = {
    wave_speed_km_s: cfg.waveSpeedKmS,
    grid_spacing_m: cfg.gridSpacingM,
    zone_radius_km: cfg.zoneRadiusKm,
    depth_km: cfg.depthKm,
    area_cap_per_10_min: cfg.areaCapPer10Min,
    per_device_limit_min: perDevice,
    seismoscope_agree_mm: cfg.seismoscopeAgreeMm,
    band_high: cfg.confidenceBands.high,
    band_medium: cfg.confidenceBands.medium,
    late_station: cfg.lateWindowH.station,
    late_report: cfg.lateWindowH.report,
    late_seismoscope: cfg.lateWindowH.seismoscope,
    ...cfg.mapArea,
  };
  const people = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  const count = new Map<string, number>();
  for (const p of profiles ?? []) if (p.organisation_id) count.set(p.organisation_id, (count.get(p.organisation_id) ?? 0) + 1);
  const orgShort = new Map((orgs ?? []).map((o) => [o.id, o.short_name]));

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="admin" title="Organisations" intro="Who can use AFKO, what each organisation may do, and a record of every sign-in and decision." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5">
            {/* Organisations */}
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-[1.7rem] text-charcoal">Organisations</h2>
                <p className="mt-1 text-[0.9rem] text-slate">Switch a permission on or off; it applies at once and is logged.</p>
              </div>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 md:grid-cols-2">
                {(orgs ?? []).map((o) => (
                  <article
                    key={o.id}
                    className={`relative min-w-0 overflow-hidden rounded-[1.5rem] border bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] ${o.suspended ? "border-error/40" : "border-mist/60"}`}
                  >
                    <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${o.suspended ? "bg-error" : o.verified ? "bg-mint" : "bg-mist"}`} />
                    <div className="flex items-start gap-3">
                      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo to-navy text-[0.8rem] font-bold text-mint">
                        {o.short_name.replace(/\(.*\)/, "").trim().slice(0, 4).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-charcoal">
                          {o.short_name}
                          {o.suspended && <span className="ml-2 rounded-full bg-error/10 px-2 py-0.5 text-[0.72rem] font-semibold text-error">Suspended</span>}
                        </p>
                        <p className="truncate text-[0.82rem] text-slate">{o.name}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-paper px-2.5 py-1 text-[0.78rem] font-semibold text-charcoal tabular-nums">
                        {count.get(o.id) ?? 0} {count.get(o.id) === 1 ? "member" : "members"}
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {ORG_PERMS.map((p) => (
                        <OrgSwitch key={p.field} orgId={o.id} field={p.field} label={p.label} value={Boolean(o[p.field])} />
                      ))}
                      {o.id !== member.org?.id && <OrgSwitch orgId={o.id} field="suspended" label="Suspended" value={o.suspended} danger />}
                    </div>
                    {o.short_name !== "AFKO" && !o.suspended && (
                      <Link href={`/portal/simulation?org=${o.id}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo underline underline-offset-2">
                        Simulate data for {o.short_name}
                      </Link>
                    )}
                  </article>
                ))}
              </div>
              <aside className="lg:self-start">
                <Panel kicker="Super admin" title="New organisation" accent="mint">
                  <p className="-mt-2 mb-4 text-[0.88rem] text-slate">The first admin can receive an email invitation to confirm their address and set a password.</p>
                  <CreateOrganisationForm />
                </Panel>
              </aside>
            </div>

            <Fold title="Platform numbers" hint="Members, phones with alerts on, portal activity">
              <div className="grid gap-5">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              <GlowPanel>
                <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-mint">Platform at a glance</p>
                <h2 className="mt-1 font-display text-[1.6rem] leading-tight">Who can act on AFKO</h2>
                <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
                  <Ring tone="dark" value={pulse.orgs.verified} max={pulse.orgs.total} center={`${pulse.orgs.verified}/${pulse.orgs.total}`} label="Verified organisations" caption="Carry the verified badge" />
                  <Ring tone="dark" value={pulse.orgs.approvers} max={pulse.orgs.total} center={`${pulse.orgs.approvers}/${pulse.orgs.total}`} label="May approve alerts" caption="Not suspended" />
                  <Ring
                    tone="dark"
                    value={pulse.orgs.total - pulse.orgs.suspended}
                    max={pulse.orgs.total}
                    label="Active organisations"
                    caption={pulse.orgs.suspended ? `${pulse.orgs.suspended} suspended` : "None suspended"}
                  />
                </div>
              </GlowPanel>
              <div className="grid grid-cols-2 content-start gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <Stat icon={<Svg>{Icon.people}</Svg>} value={pulse.members.total} label="Portal members" hint={`In ${pulse.orgs.total} organisations`} />
                <Stat icon={<Svg>{Icon.bell}</Svg>} accent="mint" value={pulse.pushPhones} label="Phones with alerts on" hint="Web notifications, no account" />
                <Stat icon={<Svg>{Icon.message}</Svg>} accent="orange" value={pulse.smsSubscribers} label="SMS subscribers" hint="Numbers that sent JOIN" />
              </div>
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2">
              <Panel kicker="Last 7 days" title="Portal activity" aside={<span className="rounded-full bg-indigo px-3 py-1 text-[0.78rem] font-semibold text-mint">{pulse.auditToday} today</span>}>
                <Histogram series={pulse.audit7d} unit="actions" label="Audit log entries per day, last 7 days" />
                <div className="mt-5 border-t border-mist/50 pt-4">
                  <RankBars rows={pulse.actionMix} unit="actions" />
                </div>
              </Panel>
              <Panel kicker="Members" title="People by role" accent="mint">
                <RankBars rows={pulse.members.byRole} unit="members" />
                <p className="mt-4 text-[0.8rem] text-slate">A member can hold several roles, so the bars add up to more than the number of people.</p>
              </Panel>
            </div>

              </div>
            </Fold>

            <Fold title="System settings" hint="Fusion engine values and the monitored area. For experts; every change is logged.">
              <SettingsForm values={settingValues} />
            </Fold>

            <Fold title="Audit log" count={(log ?? []).length} hint="Every sign-in and decision. Cannot be edited or deleted.">
              <ul className="-mx-2 max-h-[560px] divide-y divide-mist/50 overflow-y-auto px-2">
                {(log ?? []).map((e) => {
                  const d = e.details as Record<string, unknown>;
                  const extra = [d.level, d.reason, d.email, Array.isArray(d.roles) ? (d.roles as string[]).join(", ") : null, d.name]
                    .filter((x) => typeof x === "string" && x)
                    .join(" · ");
                  const group = actionGroup(e.action);
                  return (
                    <li key={e.id} className="grid grid-cols-[minmax(0,1fr)] gap-1 py-3 text-[0.88rem] sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                      <span className="text-[0.8rem] text-slate tabular-nums">{agoFrom(e.created_at)}</span>
                      <span className="min-w-0 text-charcoal">
                        <span className="font-semibold">{e.actor_id ? (people.get(e.actor_id) ?? e.actor_label ?? "Removed member") : e.actor_label ? `${e.actor_label} (removed)` : "AFKO system"}</span>
                        {e.organisation_id ? <span className="text-slate"> · {orgShort.get(e.organisation_id)}</span> : null}
                        <span className="block text-slate">
                          {ACTION_LABEL[e.action] ?? e.action}
                          {extra && <> · {extra}</>}
                        </span>
                      </span>
                      <span className={`w-fit rounded-full px-2.5 py-0.5 text-[0.72rem] font-semibold ${GROUP_STYLE[group]}`}>{group}</span>
                    </li>
                  );
                })}
              </ul>
            </Fold>
          </div>
        </section>
      </main>
    </>
  );
}
