import type { Metadata, Viewport } from "next";
import { Gloock, Urbanist } from "next/font/google";
import { ServiceWorker } from "@/components/app/service-worker";
import { InstallApp } from "@/components/app/install-app";
import { NdemiChat } from "@/components/ai/ndemi-chat";
import { AppAlertsPrompt } from "@/components/app/app-alerts-prompt";
import { SITE } from "@/lib/constants";
import { LangProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import "./globals.css";

// Self-hosted at build time by next/font: no runtime request to Google.
const gloock = Gloock({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-gloock",
});
const urbanist = Urbanist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-urbanist",
});

/** [image width, height, CSS width, CSS height, pixel ratio] of the launch images in /public/splash */
const SPLASH = [
  [1290, 2796, 430, 932, 3],
  [1179, 2556, 393, 852, 3],
  [1284, 2778, 428, 926, 3],
  [1170, 2532, 390, 844, 3],
  [1125, 2436, 375, 812, 3],
  [1242, 2688, 414, 896, 3],
  [828, 1792, 414, 896, 2],
  [750, 1334, 375, 667, 2],
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const fr = (await getLang()) === "fr";
  return {
    title: fr ? `${SITE.name} : surveillance du mont Cameroun` : `${SITE.name}: ${SITE.tagline}`,
    description: fr
      ? "Stations sismiques, sismoscopes et témoignages des habitants autour du Fako, réunis en un score de confiance clair pour que les autorités agissent plus vite."
      : SITE.description,
    // iPhone: home-screen name, and the launch screen (logo with AFKO under it) per screen size
    appleWebApp: {
      capable: true,
      title: SITE.name,
      statusBarStyle: "black-translucent",
      startupImage: SPLASH.map(([w, h, cw, ch, dpr]) => ({
        url: `/splash/apple-splash-${w}x${h}.png`,
        media: `(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
      })),
    },
    icons: { apple: "/icons/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = {
  themeColor: "#1e1e1e",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const lang = await getLang();
  return (
    <html lang={lang} data-scroll-behavior="smooth" className={`${gloock.variable} ${urbanist.variable}`}>
      <body>
        <LangProvider initial={lang}>
          {children}
          <ServiceWorker />
          <InstallApp />
          <AppAlertsPrompt />
          <NdemiChat />
        </LangProvider>
      </body>
    </html>
  );
}
