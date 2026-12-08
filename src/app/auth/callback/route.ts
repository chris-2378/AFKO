import { redirect } from "next/navigation";
import { finishSignIn, safeNext } from "@/lib/auth/check-access";
import { supabaseSession } from "@/lib/supabase/session";

/**
 * Where Supabase sends the browser back to:
 * - Google sign-in (and the default email templates): `?code=` to exchange for a session
 * - AFKO's invite and reset templates: `?token_hash=&type=invite|recovery`
 * - a failed or cancelled Google sign-in: `?error=&error_code=`
 * Every path ends in the same access check as password sign-in.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = url.searchParams.get("next");
  const fail = (code: string) => redirect(`/portal/sign-in?error=${code}${safeNext(next) ? `&next=${encodeURIComponent(safeNext(next)!)}` : ""}`);

  const oauthError = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (oauthError) {
    console.error("[auth callback]", oauthError);
    if (oauthError === "signup_disabled") fail("not_authorised");
    if (oauthError === "access_denied") fail("oauth_cancelled");
    fail("oauth_failed");
  }

  const supabase = await supabaseSession();
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  let session;
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      console.error("[auth callback code]", error?.code ?? "No user returned.");
      // a missing code verifier usually means the link was opened in another browser
      fail(next === "/portal/set-password" ? "email_link" : "oauth_failed");
    }
    session = data;
  } else if (tokenHash && (type === "invite" || type === "recovery")) {
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error || !data.user) {
      console.error("[auth callback otp]", error?.code ?? "No user returned.");
      fail("email_link");
    }
    session = data;
  } else {
    fail("email_link");
  }

  const result = await finishSignIn(supabase, session!.user!, session!.session?.access_token, next);
  if (!result.ok) fail(result.error);
  redirect(result.ok ? result.to : "/portal");
}
