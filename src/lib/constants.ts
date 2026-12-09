/**
 * Single place for copy, routes and swappable values on the landing page.
 * Change a value here and every section picks it up.
 */

export const SITE = {
  name: "AFKO",
  tagline: "Mount Cameroon monitoring",
  description:
    "Seismic stations, seismoscope readings and eyewitness reports from around Fako, combined into one clear score so authorities can act faster.",
  contactEmail: "contact@example.cm", // placeholder
  contactPhone: "+237 6XX XXX XXX", // placeholder
} as const;

/**
 * Public app routes (no login). These pages are not part of the landing page
 * build yet: point them at the real routes once they exist.
 */
export const ROUTES = {
  home: "/",
  reportCase: "/report",
  reportedCases: "/cases",
  news: "/news",
} as const;

export const NAV_COPY = {
  en: {
    home: "Home",
    reports: "Reports",
    reportCase: "Report a case",
    seeCases: "See reported cases",
    news: "News",
    about: "About",
    partners: "Partners",
    contact: "Contact",
    language: "Language",
  },
  fr: {
    home: "Accueil",
    reports: "Signalements",
    reportCase: "Signaler un cas",
    seeCases: "Voir les cas signalés",
    news: "Actualités",
    about: "À propos",
    partners: "Partenaires",
    contact: "Contact",
    language: "Langue",
  },
};

export type NavLink = { label: string; href: string } | { label: string; children: { label: string; href: string }[] };

export function navLinks(t: (typeof NAV_COPY)["en"]): NavLink[] {
  return [
    { label: t.home, href: "/#top" },
    {
      label: t.reports,
      children: [
        { label: t.reportCase, href: ROUTES.reportCase },
        { label: t.seeCases, href: ROUTES.reportedCases },
      ],
    },
    { label: t.news, href: ROUTES.news },
    { label: t.about, href: "/#about" },
    { label: t.partners, href: "/#partners" },
    { label: t.contact, href: "/#contact" },
  ];
}

export const HERO_COPY = {
  en: {
    headline: "Monitoring Mount Cameroon, Together.",
    lead: "Monitoring Mount Cameroon, ",
    accent: "Together.",
    subline:
      "AFKO brings together seismic stations, seismoscope readings and reports from people living around Fako, Buea, Limbe, Tiko and Mutengene, then turns them into a clear confidence score so authorities can act faster.",
  },
  fr: {
    headline: "Surveiller le mont Cameroun, ensemble.",
    lead: "Surveiller le mont Cameroun, ",
    accent: "ensemble.",
    subline:
      "AFKO réunit les stations sismiques, les relevés des sismoscopes et les signalements des habitants du Fako, de Buea, Limbe, Tiko et Mutengene, puis en tire un score de confiance clair pour que les autorités agissent plus vite.",
  },
};

/**
 * Demo video shown when the phone screen is clicked.
 * Leave empty to show "Demo video coming soon."
 * Example: "/video/demo.mp4" (file placed in public/video/).
 */
export const DEMO_VIDEO_SRC = "";

/**
 * Partners shown in "Working with". Logos live in public/images/partners/.
 * TODO: confirm each `url` with the partner. MINAT and MINSANTE are their
 * official domains; IRGM and DMN had no clearly current site in a web search,
 * so the addresses below are the best available and should be checked.
 */
export const PARTNERS = [
  {
    short: "MINAT",
    name: "Ministry of Territorial Administration",
    logo: { src: "/images/partners/minat.png", width: 370, height: 109 },
    url: "https://minat.gov.cm",
    description:
      "Oversees territorial administration and civil protection in Cameroon, and coordinates the official response when an alert is raised.",
  },
  {
    short: "Regional Delegation",
    name: "Regional Delegation of Scientific Research and Innovation, South West",
    logo: { src: "/images/partners/minresi-sw.png", width: 240, height: 240 },
    url: "https://minresi.cm",
    description:
      "Represents the Ministry of Scientific Research and Innovation in the South West Region and supports research on Mount Cameroon and the communities around it.",
  },
  {
    short: "IRGM",
    name: "Institute for Geological and Mining Research",
    logo: { src: "/images/partners/irgm.png", width: 176, height: 192 },
    url: "https://www.irgm-cameroun.org",
    description:
      "Runs geological and volcanic research in Cameroon. Its Buea station (ARGV) monitors seismic and volcanic activity on Mount Cameroon.",
  },
  {
    short: "UB",
    name: "University of Buea",
    logo: { src: "/images/partners/ub.png", width: 240, height: 240 },
    url: "https://www.ubuea.cm",
    description:
      "Its geology department studies Mount Cameroon and looks after the community seismoscopes in schools around Buea, whose readings reach the shared map.",
  },
] as const;

export const CONTACT_SUBJECTS = [
  "Partnership",
  "Technical problem",
  "Urgent situation",
  "Other",
] as const;
