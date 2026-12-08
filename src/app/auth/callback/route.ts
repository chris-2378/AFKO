import { redirect } from "next/navigation";
import { supabaseSession } from "@/lib/supabase/session";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const requestedNext = url.searchParams.get("next");
  const target = requestedNext ? new URL(requestedNext, url.origin) : new URL("/portal", url.origin);
  const isPortalPath = target.pathname === "/portal" || target.pathname.startsWith("/portal/");
  const nextPath = target.origin === url.origin && isPortalPath ? target.pathname : "/portal";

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
