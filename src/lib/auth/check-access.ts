import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { audit } from "@/lib/auth/dal";
import type { AuthError } from "@/lib/auth/messages";
import { supabaseAdmin } from "@/lib/supabase/server";

/** A Google sign-in that created an Auth user this recently, for someone with no profile, is undone. */
const NEW_ACCOUNT_MS = 10 * 60_000;

type Access = { ok: true; home: string } | { ok: false; error: AuthError };

/**
 * The one access rule for every sign-in method (password, Google, email link):
 * the Auth user must have an AFKO profile, linked to an organisation that is
 * not suspended (the super admin is exempt from both). Profiles are never
 * created here: accounts come only from invitations.
 */
export async function checkAccess(user: User): Promise<Access & { profile?: { id: string; organisation_id: string | null; full_name: string } }> {
  const { data: p, error } = await supabaseAdmin()
    .from("profiles")
    .select("id,organisation_id,full_name,is_super_admin,organisations(suspended)")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    console.error("[auth access]", error.code);
    return { ok: false, error: "service_unavailable" };
  }
  if (!p) return { ok: false, error: "not_authorised" };
  const org = p.organisations as unknown as { suspended: boolean } | null;
  if (!p.is_super_admin) {
    if (!p.organisation_id || !org) return { ok: false, error: "no_organisation" };
    if (org.suspended) return { ok: false, error: "org_suspended" };
  }
  return { ok: true, home: p.is_super_admin ? "/portal/admin" : "/portal", profile: p };
}

/** How this session was signed in, from the token's `amr` claim (password, oauth, otp, recovery…). */
function signInMethod(accessToken: string | undefined): string {
  try {
    const payload = JSON.parse(Buffer.from(accessToken!.split(".")[1], "base64url").toString("utf8"));
    return String(payload.amr?.at(-1)?.method ?? payload.amr?.[0]?.method ?? "unknown");
  } catch {
    return "unknown";
  }
}

/**
 * Runs the access check on a fresh session. On refusal it signs the user out
 * (and removes an Auth user that an uninvited Google sign-in just created);
 * on success it records the sign-in. Returns where to send the user.
 */
export async function finishSignIn(
  supabase: SupabaseClient,
  user: User,
  accessToken: string | undefined,
  requestedNext: string | null,
): Promise<{ ok: true; to: string } | { ok: false; error: AuthError }> {
  const access = await checkAccess(user);
  if (!access.ok) {
    await supabase.auth.signOut();
    const onlyOAuth = (user.identities ?? []).length > 0 && (user.identities ?? []).every((i) => i.provider !== "email");
    if (access.error === "not_authorised" && onlyOAuth && Date.now() - Date.parse(user.created_at) < NEW_ACCOUNT_MS) {
      const { error } = await supabaseAdmin().auth.admin.deleteUser(user.id);
      if (error) console.error("[auth access cleanup]", error.code);
    }
    return access;
  }
  const p = access.profile!;
  await audit(
    { id: p.id, org: p.organisation_id ? { id: p.organisation_id } : null, fullName: p.full_name, email: user.email ?? "" },
    "auth.sign_in",
    undefined,
    { method: signInMethod(accessToken) },
  );
  return { ok: true, to: safeNext(requestedNext) ?? access.home };
}

/** An internal portal path, or null. "/portal" alone counts as "no preference" so each role lands on its home. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || next === "/portal") return null;
  try {
    const url = new URL(next, "http://x");
    if (url.origin !== "http://x" || !url.pathname.startsWith("/portal/") || url.pathname === "/portal/sign-in") return null;
    return url.pathname + url.search;
  } catch {
    return null;
  }
}
