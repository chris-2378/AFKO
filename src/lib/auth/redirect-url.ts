function appBaseUrl(): URL {
  const configured = process.env.APP_SITE_URL?.trim();
  const base = configured || (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "");
  if (!base) throw new Error("APP_SITE_URL must be configured for authentication emails.");

  const appUrl = new URL(base);
  const localHttp = process.env.NODE_ENV === "development" && ["localhost", "127.0.0.1"].includes(appUrl.hostname);
  if (appUrl.protocol !== "https:" && !(localHttp && appUrl.protocol === "http:")) {
    throw new Error("APP_SITE_URL must use HTTPS outside local development.");
  }
  return appUrl;
}

export function appOrigin(): string {
  return appBaseUrl().origin;
}

export function authCallbackUrl(nextPath: string): string {
  const origin = appOrigin();
  const destination = new URL(nextPath, origin);
  const inPortal = destination.pathname === "/portal" || destination.pathname.startsWith("/portal/");
  if (destination.origin !== origin || !inPortal) {
    throw new Error("Authentication email redirect must stay within the portal.");
  }

  const callback = new URL("/auth/callback", origin);
  callback.searchParams.set("next", destination.pathname);
  return callback.toString();
}
