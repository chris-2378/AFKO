import "server-only";
import { cache } from "react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";
import { can, type Ability, type Member, type Role } from "./roles";

/**
 * Data Access Layer: the one place that decides who the visitor is.
 * The user comes from Supabase Auth (verified with the Auth server, not just
 * the cookie); roles and organisation come from `profiles`.
 */
export const getMember = cache(async (): Promise<Member | null> => {
  const supabase = await supabaseSession();
  const { data, error } = await supabase.auth.getUser();
  // a dropped connection is not a sign-out: show "Try again" instead of the sign-in page
  if (error && (isAuthRetryableFetchError(error) || (error.status ?? 0) >= 500)) throw new Error("Could not reach the AFKO sign-in service.");
  if (error || !data.user) return null;

  const { data: p, error: pErr } = await supabaseAdmin()
    .from("profiles")
    .select("id,full_name,roles,is_super_admin,organisations(id,name,short_name,verified,suspended,can_view_combined,can_approve_alerts,can_publish_news)")
    .eq("id", data.user.id)
    .maybeSingle();
  if (pErr) throw new Error(`Could not load your profile: ${pErr.message}`);
  // an Auth user without a profile (for example a self sign-up) has no access at all
  if (!p) return null;

  const o = p.organisations as unknown as {
    id: string;
    name: string;
    short_name: string;
    verified: boolean;
    suspended: boolean;
    can_view_combined: boolean;
    can_approve_alerts: boolean;
    can_publish_news: boolean;
  } | null;
  return {
    id: p.id,
    email: data.user.email ?? "",
    fullName: p.full_name || data.user.email || "Member",
    roles: (p.roles ?? []) as Role[],
    isSuperAdmin: p.is_super_admin,
    org: o
      ? {
          id: o.id,
          name: o.name,
          shortName: o.short_name,
          verified: o.verified,
          suspended: o.suspended,
          canViewCombined: o.can_view_combined,
          canApproveAlerts: o.can_approve_alerts,
          canPublishNews: o.can_publish_news,
        }
      : null,
  };
});

/** For pages: signed out → sign-in; signed in without the ability → portal home with a note. */
export async function requireMember(ability?: Ability, from = "/portal"): Promise<Member> {
  const m = await getMember();
  if (!m) redirect(`/portal/sign-in?next=${encodeURIComponent(from)}`);
  if (ability && !can(m, ability)) redirect(`/portal?denied=${ability}`);
  return m;
}

/** For actions: returns the member or an error message (never throws to the form). */
export async function memberFor(ability?: Ability): Promise<{ member: Member } | { error: string }> {
  const m = await getMember();
  if (!m) return { error: "Your session has ended. Sign in again." };
  if (ability && !can(m, ability)) return { error: "You do not have permission to do this." };
  return { member: m };
}

/** FR-ALR-05, FR-SA-04: every login, approval, hold and change is recorded. */
export async function audit(
  m: (Pick<Member, "id"> & { org: { id: string } | null; fullName?: string; email?: string }) | null,
  action: string,
  target?: { type: string; id: string },
  details: Record<string, unknown> = {},
) {
  const label = m ? [m.fullName, m.email].filter(Boolean).join(", ") || null : null; // survives the member's removal
  const { error } = await supabaseAdmin()
    .from("audit_log")
    .insert({ actor_id: m?.id ?? null, actor_label: label, organisation_id: m?.org?.id ?? null, action, target_type: target?.type ?? null, target_id: target?.id ?? null, details });
  if (error) throw new Error(`Could not record audit log entry "${action}": ${error.message}`);
}
