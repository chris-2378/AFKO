import Image from "next/image";
import type { CSSProperties } from "react";
import { HERO_COPY, NAV_COPY, ROUTES } from "@/lib/constants";
import { getLang } from "@/lib/i18n/server";
import type { Lang } from "@/lib/i18n/lang";
import { PhoneMockup } from "@/components/phone-mockup";
import { HeroAnimation } from "./hero-animation";
import { GUTTER, HERO_IMAGE, SCENE_NODES, type SceneNode, type Side } from "./hero-lines.config";
import { Portrait } from "./portrait";

/**
 * Full-screen hero: mountain background, scattered devices and people,
 * centred headline, and the phone where every line ends.
 * Server component: only the line animation and the phone click run on the client.
 */
export async function Hero() {
  const lang = await getLang();
  const t = HERO_COPY[lang];
  const nav = NAV_COPY[lang];
  return (
    <section
      id="top"
      data-hero
      aria-labelledby="hero-heading"
      className="hero relative z-20 flow-root overflow-x-clip"
      style={{ "--gutter-above": `${GUTTER.above}px`, "--gutter-below": `${GUTTER.below}px` } as CSSProperties}
    >
      {/* Background: mountain photo with a calm ink/indigo overlay. The section
          gradient is the fallback if the image fails to load. */}
      <div
        data-hero-bg
        className="absolute inset-x-0 top-0 h-[62svh] overflow-hidden md:h-[68svh] lg:h-[100svh] lg:min-h-[760px] max-h-full"
      >
        <Image
          src={HERO_IMAGE.src}
          alt={lang === "fr" ? "Le mont Cameroun au-dessus de la ville de Buea, son sommet dans les nuages" : "Mount Cameroon rising above the town of Buea, its summit wrapped in cloud"}
          fill
          priority
          sizes="100vw"
          className="object-cover"
          style={{
            objectPosition: `${HERO_IMAGE.objectPosition.x * 100}% ${HERO_IMAGE.objectPosition.y * 100}%`,
          }}
        />
        <div aria-hidden="true" className="hero-overlay absolute inset-0" />
      </div>


      <HeroAnimation />

      <div className="relative z-[2] mx-auto max-w-[1080px] px-5 pt-[calc(18svh+var(--zone-h)+28px)] md:pt-[calc(20svh+var(--zone-h)+32px)] lg:pt-[clamp(176px,22svh,220px)]">
        <div data-text className="relative mx-auto max-w-[var(--text-w)] text-center">
          <SceneGroup side="left" lang={lang} />
          <SceneGroup side="right" lang={lang} />

          <h1
            id="hero-heading"
            aria-label={t.headline}
            className="font-display text-[clamp(2.3rem,4.6vw,3.6rem)] leading-[1.1] text-balance text-white"
          >
            {t.lead}
            <span className="text-mint">{t.accent}</span>
          </h1>
          <p className="mx-auto mt-5 max-w-[32rem] text-[1rem] leading-relaxed text-mist md:text-[1.06rem]">{t.subline}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href={ROUTES.reportCase} className="btn btn-primary w-full sm:w-auto">
              {nav.reportCase} <Arrow />
            </a>
            <a href={ROUTES.reportedCases} className="btn btn-outline w-full sm:w-auto">
              {nav.seeCases}
            </a>
          </div>
        </div>

        {/* The phone: every line ends here. Half of it hangs over the About band. */}
        <div className="relative mt-16 flex justify-center -mb-[260px] lg:mt-20 lg:-mb-[300px]">
          <div data-phone className="relative">
            <PhoneMockup />
          </div>
        </div>
      </div>
    </section>
  );
}

export function Arrow() {
  return (
    <svg viewBox="0 0 20 20" className="btn-arrow size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10h12m-5-5 5 5-5 5" />
    </svg>
  );
}

function SceneGroup({ side, lang }: { side: Side; lang: Lang }) {
  const nodes = SCENE_NODES.filter((n) => n.side === side);
  const sideClasses =
    side === "left" ? "left-0 lg:left-auto lg:right-full" : "right-0 lg:right-auto lg:left-full";

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-[calc(100%+20px)] h-[var(--zone-h)] w-1/2 lg:bottom-[calc(-1*var(--gutter-below))] lg:top-[calc(-1*var(--gutter-above))] lg:h-auto lg:w-[var(--gutter-w)] ${sideClasses}`}
    >
      {nodes.map((node) => (
        <SceneItem key={node.id} node={node} lang={lang} />
      ))}
    </div>
  );
}

/** French for the scene's labels and image descriptions (hero-lines.config.ts holds the English). */
const SCENE_FR: Record<string, string> = {
  "Seismic station": "Station sismique",
  Seismoscope: "Sismoscope",
  "FKO-01 · Live": "FKO-01 · En direct",
  "Resident of Buea": "Habitant de Buea",
  "Farmer from Limbe": "Agricultrice de Limbe",
  "Trader from Mutengene": "Commerçant de Mutengene",
  "Resident of Tiko": "Habitante de Tiko",
  "Teacher from Buea": "Enseignant de Buea",
  "Community relay from Limbe": "Relais communautaire de Limbe",
};
const sceneText = (text: string, lang: Lang) => (lang === "fr" ? (SCENE_FR[text] ?? text) : text);

function SceneItem({ node, lang }: { node: SceneNode; lang: Lang }) {
  const toLeft = (x: number) => (node.side === "left" ? x : 100 - x);
  const style = {
    "--cx": `${toLeft(node.compact.x)}%`,
    "--cy": `${node.compact.y}%`,
    "--wx": `${toLeft(node.wide.x)}%`,
    "--wy": `${node.wide.y}%`,
    "--cs": `${node.size?.compact ?? 0}px`,
    "--ws": `${node.size?.wide ?? 0}px`,
  } as CSSProperties;

  const position =
    "absolute left-[var(--cx)] top-[var(--cy)] -translate-x-1/2 -translate-y-1/2 lg:left-[var(--wx)] lg:top-[var(--wy)]";

  if (node.kind === "device") {
    return (
      <div data-node={node.id} className={`${position} hidden md:block`} style={style}>
        <DeviceCard label={sceneText(node.label ?? "Device", lang)} readout={sceneText(node.readout ?? "", lang)} kind={node.side === "left" ? "station" : "scope"} />
      </div>
    );
  }

  return (
    <div data-node={node.id} className={`${position} size-[var(--cs)] lg:size-[var(--ws)]`} style={style}>
      <div
        className="sway relative size-full rounded-full border-2 border-white/80 shadow-[0_10px_24px_-10px_rgb(0_0_0/0.6)]"
        style={{
          animationDuration: `${node.sway?.duration ?? 4}s`,
          animationDelay: `-${node.sway?.delay ?? 0}s`,
        }}
      >
        <div className="relative size-full overflow-hidden rounded-full">
          {node.src ? (
            <Image src={node.src} alt={sceneText(node.alt ?? "", lang)} fill sizes="(min-width: 1024px) 84px, 46px" className="object-cover" />
          ) : (
            // replace with person image: set `src` for this node in hero-lines.config.ts
            <Portrait variant={node.portrait ?? "man-afro"} />
          )}
        </div>
      </div>
    </div>
  );
}

function DeviceCard({ label, readout, kind }: { label: string; readout: string; kind: "station" | "scope" }) {
  return (
    <div className="frost flex w-[172px] items-center gap-2.5 rounded-2xl p-2.5 lg:w-[176px]">
      {/* replace with device image */}
      <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-mist/90 text-charcoal">
        {kind === "station" ? (
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v3M8.5 6.5a5 5 0 0 1 7 0M6 4a8.5 8.5 0 0 1 12 0" />
            <rect x="7" y="10" width="10" height="10" rx="2" />
            <path d="M9 16h1.5l1-2.5 1.5 4 1-1.5H15" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="8" />
            <path d="M12 12 16.5 8.5M12 4v2M20 12h-2M12 20v-2M4 12h2" />
            <circle cx="12" cy="12" r="1.3" fill="currentColor" />
          </svg>
        )}
      </div>
      <div className="min-w-0 text-left">
        <p className="truncate text-[0.78rem] font-semibold leading-tight text-white lg:text-[0.82rem]">{label}</p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[0.7rem] font-medium tabular-nums text-mist">
          <span className="live-dot size-1.5 shrink-0 rounded-full bg-mint" />
          {readout}
        </p>
      </div>
    </div>
  );
}
