import { redirect } from "next/navigation";
import { audit } from "@/lib/auth/dal";
import { supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";

const NEW_ACCOUNT_MS = 10 * 60_000;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const code = url.searchParams.get("code");
  const requestedNext = url.searchParams.get("next");
  const target = requestedNext ? new URL(requestedNext, url.origin) : new URL("/portal", url.origin);
  const isPortalPath = target.pathname === "/portal" || target.pathname.startsWith("/portal/");
  const nextPath = target.origin === url.origin && isPortalPath ? target.pathname : "/portal";

  // Google (OAuth) sign-in: Supabase returns either a one-time code or an error
  const oauthError = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (oauthError) {
    console.error("[auth callback oauth]", oauthError);
    redirect(oauthError === "signup_disabled" ? "/portal/sign-in?error=no-access" : "/portal/sign-in?error=google");
  }
  if (code) {
    const supabase = await supabaseSession();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      console.error("[auth callback oauth]", error?.code ?? "No user returned.");
      redirect("/portal/sign-in?error=google");
    }
    const user = data.user;
    const admin = supabaseAdmin();
    const { data: profile, error: profileError } = await admin.from("profiles").select("id,organisation_id,full_name").eq("id", user.id).maybeSingle();
    if (profileError) {
      console.error("[auth callback profile]", profileError.code);
      await supabase.auth.signOut();
      redirect("/portal/sign-in?error=google");
    }
    if (!profile) {
      // not an AFKO member: end the session, and remove an account Google sign-in only just created
      await supabase.auth.signOut();
      const onlyOAuth = (user.identities ?? []).every((i) => i.provider !== "email");
      if (onlyOAuth && Date.now() - Date.parse(user.created_at) < NEW_ACCOUNT_MS) {
        const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
        if (deleteError) console.error("[auth callback cleanup]", deleteError.code);
      }
      redirect("/portal/sign-in?error=no-access");
    }
    await audit(
      { id: profile.id, org: profile.organisation_id ? { id: profile.organisation_id } : null, fullName: profile.full_name, email: user.email ?? "" },
      "auth.sign_in",
      undefined,
      { method: "google" },
    );
    redirect(nextPath);
  }

  // invitation and password-recovery email links
  if (!tokenHash || (type !== "invite" && type !== "recovery")) {
    redirect("/portal/sign-in?error=email-link");
  }

  const { error } = await (await supabaseSession()).auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) {
    console.error("[auth callback]", error.code);
    redirect("/portal/sign-in?error=email-link");
  }

  redirect(nextPath);
}
