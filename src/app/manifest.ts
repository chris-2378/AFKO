import type { MetadataRoute } from "next";
import { SITE } from "@/lib/constants";

/** Installable public app (FR-OFF-01). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE.name}: ${SITE.tagline}`,
    short_name: SITE.name,
    description: SITE.description,
    start_url: "/report",
    scope: "/",
    display: "standalone",
    background_color: "#f4f5f7",
    theme_color: "#1e1e1e",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Report a case", url: "/report" },
      { name: "See reported cases", url: "/cases" },
    ],
  };
}
