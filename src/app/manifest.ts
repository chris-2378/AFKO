import type { MetadataRoute } from "next";
import { SITE } from "@/lib/constants";

/**
 * Installable app (FR-OFF-01). Android builds the launch screen from this:
 * the icon on background_color with `name` under it, so the name is just "AFKO".
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE.name,
    short_name: SITE.name,
    description: `${SITE.tagline}. ${SITE.description}`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1e1e1e",
    theme_color: "#1e1e1e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Report a case", url: "/report" },
      { name: "See reported cases", url: "/cases" },
      { name: "Staff alerts", url: "/portal/notifications" },
    ],
  };
}
