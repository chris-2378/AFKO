import type { Metadata } from "next";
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
};

/** FR-SA-01..04: organisations, their permissions, and the audit log. */
export default async function AdminPage() {
  const member = await requireMember("super_admin", "/portal/admin");
  const db = await supabaseSession(); // RLS: the super admin policies apply

  const [{ data: orgs }, { data: log }, { data: profiles }, { data: settingRows }] = await Promise.all([
    db.from("organisations").select("*").order("short_name"),
    db.from("audit_log").select("id,actor_id,actor_label,organisation_id,action,target_type,details,created_at").order("created_at", { ascending: false }).limit(60),
    supabaseAdmin().from("profiles").select("id,full_name,organisation_id"),
    db.from("settings").select("key,value").in("key", ["fusion", "map_area"]),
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
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
              {(orgs ?? []).map((o) => (
                <article key={o.id} className={`rounded-[1.5rem] border bg-white p-5 ${o.suspended ? "border-error/40" : "border-mist/70"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-charcoal">
                        {o.short_name}
                        {o.suspended && <span className="ml-2 text-[0.8rem] font-semibold text-error">Suspended</span>}
                      </p>
                      <p className="truncate text-[0.85rem] text-slate">{o.name}</p>
                    </div>
                    <span className="shrink-0 text-[0.82rem] text-slate">
                      {count.get(o.id) ?? 0} {count.get(o.id) === 1 ? "member" : "members"}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ORG_PERMS.map((p) => (
                      <OrgSwitch key={p.field} orgId={o.id} field={p.field} label={p.label} value={Boolean(o[p.field])} />
                    ))}
                    {o.id !== member.org?.id && <OrgSwitch orgId={o.id} field="suspended" label="Suspended" value={o.suspended} danger />}
                  </div>
                </article>
              ))}
            </div>
            <aside className="content-start rounded-[1.5rem] border border-mist/70 bg-white p-6 lg:self-start">
              <h2 className="font-display text-[1.5rem] text-charcoal">New organisation</h2>
              <p className="mb-4 mt-1 text-[0.9rem] text-slate">Only the super admin can create one. The first admin can receive an email invitation to confirm their address and set a password.</p>
              <CreateOrganisationForm />
            </aside>
          </div>

          <div className="mx-auto mt-12 max-w-[1080px] rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
            <h2 className="font-display text-[1.7rem] text-charcoal">System settings</h2>
            <p className="mb-4 mt-1 text-[0.9rem] text-slate">Fusion values and the monitored area. Every change is recorded in the audit log.</p>
            <SettingsForm values={settingValues} />
          </div>

          <div className="mx-auto mt-12 max-w-[1080px]">
            <h2 className="font-display text-[1.7rem] text-charcoal">Audit log</h2>
            <p className="mt-1 text-[0.9rem] text-slate">Latest 60 entries. Entries cannot be edited or deleted from the portal.</p>
            <ul className="mt-4 divide-y divide-mist/60 rounded-[1.5rem] border border-mist/70 bg-white">
              {(log ?? []).map((e) => {
                const d = e.details as Record<string, unknown>;
                const extra = [d.level, d.reason, d.email, Array.isArray(d.roles) ? (d.roles as string[]).join(", ") : null, d.name]
                  .filter((x) => typeof x === "string" && x)
                  .join(" · ");
                return (
                  <li key={e.id} className="flex flex-col gap-0.5 px-5 py-3 text-[0.88rem] sm:flex-row sm:items-baseline sm:gap-4">
                    <span className="shrink-0 text-slate sm:w-24">{agoFrom(e.created_at)}</span>
                    <span className="min-w-0 flex-1 text-charcoal">
                      <span className="font-semibold">{e.actor_id ? (people.get(e.actor_id) ?? e.actor_label ?? "Removed member") : e.actor_label ? `${e.actor_label} (removed)` : "AFKO system"}</span>
                      {e.organisation_id ? <span className="text-slate"> ({orgShort.get(e.organisation_id)})</span> : null} · {ACTION_LABEL[e.action] ?? e.action}
                      {extra && <span className="text-slate"> · {extra}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </main>
    </>
  );
}
