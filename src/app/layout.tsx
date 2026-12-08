import type { Metadata, Viewport } from "next";
import { Gloock, Urbanist } from "next/font/google";
import { ServiceWorker } from "@/components/app/service-worker";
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

export async function generateMetadata(): Promise<Metadata> {
  const fr = (await getLang()) === "fr";
  return {
    title: fr ? `${SITE.name} : surveillance du mont Cameroun` : `${SITE.name}: ${SITE.tagline}`,
    description: fr
      ? "Stations sismiques, sismoscopes et témoignages des habitants autour du Fako, réunis en un score de confiance clair pour que les autorités agissent plus vite."
      : SITE.description,
    appleWebApp: { capable: true, title: SITE.name, statusBarStyle: "black-translucent" },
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
        <LangProvider initial={lang}>{children}</LangProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
