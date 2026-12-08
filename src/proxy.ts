import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Portal only. Keeps the Supabase session cookie fresh and sends signed-out
 * visitors to the sign-in page. This is an optimistic check: every portal page
 * and action checks the member and their roles again in the Data Access Layer.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  // getClaims checks the session token's signature locally (signing keys are cached),
  // so most portal navigations do not wait on a round trip; pages verify with getUser.
  const { data } = await supabase.auth.getClaims();

  const publicAuthPage = ["/portal/sign-in", "/portal/forgot-password"].includes(request.nextUrl.pathname);
  if (!data?.claims?.sub && !publicAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/portal/sign-in";
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }
  response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

export const config = {
  matcher: ["/portal", "/portal/:path*"],
};
