import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { PublicChartsForm } from "@/components/portal/content-forms";
import { AddMemberForm, MemberRoles, RemoveMember } from "@/components/portal/forms";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { supabaseAdmin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Members · AFKO portal", robots: { index: false, follow: false } };

/** FR-ORG-11: an organisation admin manages their own organisation's members only. */
export default async function MembersPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const member = await requireMember("manage_members", "/portal/members");
  const admin = supabaseAdmin();

  let q = admin.from("profiles").select("id,full_name,roles,is_super_admin,organisation_id,created_at").order("created_at");
  if (!member.isSuperAdmin) q = q.eq("organisation_id", member.org!.id);
  const [{ data: profiles }, { data: orgs }, users] = await Promise.all([
    q,
    admin.from("organisations").select("id,short_name,public_charts,logo_url").order("short_name"),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const email = new Map((users.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const invitationPending = new Set((users.data?.users ?? []).filter((u) => !u.email_confirmed_at).map((u) => u.id));
  const ownOrg = (orgs ?? []).find((o) => o.id === member.org?.id) ?? null;
  const orgName = new Map((orgs ?? []).map((o) => [o.id, o.short_name]));
  const list = (profiles ?? []).map((p) => ({
    id: p.id,
    name: p.full_name || email.get(p.id) || "Member",
    email: email.get(p.id) ?? "",
    invitationPending: invitationPending.has(p.id),
    roles: (p.roles ?? []) as Role[],
    superAdmin: p.is_super_admin,
    org: p.organisation_id ? orgName.get(p.organisation_id) ?? "" : "",
  }));

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader
          member={member}
          current="members"
          title="Members"
          intro={member.isSuperAdmin ? "Everyone with a portal account, in every organisation." : `People who can sign in for ${member.org?.shortName}.`}
        />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          {done === "removed" && (
            <p role="status" className="mx-auto mb-5 max-w-[1080px] rounded-2xl border border-forest/25 bg-forest/8 px-5 py-4 font-semibold text-forest">
              Member removed. They can no longer sign in; their past actions stay in the audit log.
            </p>
          )}
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
            <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
              {list.map((p) => (
                <li key={p.id} className="rounded-[1.5rem] border border-mist/70 bg-white">
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 p-5">
                      <span className="min-w-0">
                        <span className="block font-semibold text-charcoal">
                          {p.name}
                          {p.id === member.id && <span className="font-normal text-slate"> (you)</span>}
                        </span>
                        <span className="block truncate text-[0.85rem] text-slate">
                          {p.email}
                          {member.isSuperAdmin && p.org ? ` · ${p.org}` : ""}
                        </span>
                        <span className="mt-2 flex flex-wrap gap-1.5">
                          {p.superAdmin && <span className="rounded-full bg-indigo px-2.5 py-0.5 text-[0.75rem] font-semibold text-white">Super admin</span>}
                          {p.invitationPending && <span className="rounded-full bg-watch/15 px-2.5 py-0.5 text-[0.75rem] font-semibold text-watch-strong">Email confirmation pending</span>}
                          {p.roles.map((r) => (
                            <span key={r} className="rounded-full bg-paper px-2.5 py-0.5 text-[0.75rem] font-semibold text-charcoal">
                              {ROLE_LABEL[r]}
                            </span>
                          ))}
                        </span>
                      </span>
                      {p.id !== member.id && <span className="shrink-0 pt-0.5 text-sm font-semibold text-indigo group-open:hidden">Edit</span>}
                    </summary>
                    {p.id !== member.id && (
                      <div className="grid gap-4 border-t border-mist/60 p-5">
                        <MemberRoles memberId={p.id} roles={p.roles} />
                        <RemoveMember memberId={p.id} name={p.name} />
                      </div>
                    )}
                  </details>
                </li>
              ))}
            </ul>
            <aside className="grid content-start gap-5 lg:self-start">
              <div className="rounded-[1.5rem] border border-mist/70 bg-white p-6">
                <h2 className="font-display text-[1.5rem] text-charcoal">Add a member</h2>
                <p className="mb-4 mt-1 text-[0.9rem] text-slate">They’ll receive an email invitation, confirm their address, and choose their own password.</p>
                <AddMemberForm orgs={member.isSuperAdmin ? (orgs ?? []).map((o) => ({ id: o.id, shortName: o.short_name })) : undefined} />
              </div>
              {ownOrg && (
                <div id="public-card" className="rounded-[1.5rem] border border-mist/70 bg-white p-6">
                  <h2 className="font-display text-[1.5rem] text-charcoal">Public findings card</h2>
                  <p className="mb-4 mt-1 text-[0.9rem] text-slate">What {ownOrg.short_name} shows on the public News &amp; findings page, next to its verdicts.</p>
                  <PublicChartsForm selected={(ownOrg.public_charts ?? []) as string[]} logoUrl={ownOrg.logo_url} />
                </div>
              )}
            </aside>
          </div>
        </section>
      </main>
    </>
  );
}
