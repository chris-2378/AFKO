/**
 * Hero scene configuration: background image, where the lines start on the
 * mountain, and where each device and person sits.
 *
 * Coordinates are fractions or percentages, never pixels, so the scene scales
 * with the screen. The line paths themselves are generated at runtime from
 * these anchors (see hero-animation.tsx), so moving a person here moves the
 * line through their head automatically.
 *
 * Two layouts:
 *  - compact (< 1024px): devices and people sit in a band ABOVE the text,
 *    left half and right half of the screen. Devices hide below 768px.
 *  - wide (>= 1024px): devices and people sit in the side gutters BESIDE the
 *    text. The gutter box spans from GUTTER.above px above the text block to
 *    GUTTER.below px below it.
 *
 * x is measured from the OUTER edge of each side (left edge for the left side,
 * right edge for the right side), so the two sides mirror easily.
 */

import type { PortraitVariant } from "./portrait";

export type Fraction = { x: number; y: number };
export type Side = "left" | "right";

export type SceneNode = {
  id: string;
  kind: "person" | "device";
  side: Side;
  /** Percent position (0–100) of the node centre inside its group box. */
  compact: Fraction;
  wide: Fraction;
  /** Diameter in px for people (compact, wide). Ignored for devices. */
  size?: { compact: number; wide: number };
  /** Device label shown on the card. */
  label?: string;
  /** Short mono readout under the device label. */
  readout?: string;
  /** Person image in /public. Leave undefined to show the placeholder. */
  src?: string;
  alt?: string;
  /** Illustrated portrait shown while there is no photo. */
  portrait?: PortraitVariant;
  /** Head-sway timing so no two people move in sync. */
  sway?: { duration: number; delay: number };
};

/** Mountain photo: intrinsic size and how it is cropped (object-position). */
export const HERO_IMAGE = {
  src: "/images/mount-cameroon.webp",
  width: 661,
  height: 399,
  objectPosition: { x: 0.42, y: 0.3 },
} as const;

/**
 * Where the two lines leave the mountain, as fractions of the photo
 * (0,0 = top-left of the photo). Both sit on the green slope just below the
 * cloud band: left of the cloud and right of the cloud. If the crop pushes a
 * point off screen it is clamped back inside, which keeps it on the slope.
 */
export const LINE_ORIGINS: Record<Side, Fraction> = {
  left: { x: 0.26, y: 0.3 },
  right: { x: 0.745, y: 0.35 },
};

/** Gutter box extent around the text block on wide screens, in px. */
export const GUTTER = { above: 110, below: 40 } as const;

export const SCENE_NODES: SceneNode[] = [
  // Left side: 1 device + 3 people
  {
    id: "left-device",
    kind: "device",
    side: "left",
    label: "Seismic station",
    readout: "FKO-01 · Live",
    compact: { x: 64, y: 14 },
    wide: { x: 30, y: 46 },
  },
  {
    id: "left-p1",
    kind: "person",
    side: "left",
    compact: { x: 18, y: 34 },
    wide: { x: 80, y: 62 },
    size: { compact: 46, wide: 76 },
    alt: "Resident of Buea",
    portrait: "elder-man-grey",
    sway: { duration: 3.4, delay: 0 },
  },
  {
    id: "left-p2",
    kind: "person",
    side: "left",
    compact: { x: 56, y: 62 },
    wide: { x: 30, y: 76 },
    size: { compact: 40, wide: 66 },
    alt: "Farmer from Limbe",
    portrait: "woman-headwrap",
    sway: { duration: 4.6, delay: 0.7 },
  },
  {
    id: "left-p3",
    kind: "person",
    side: "left",
    compact: { x: 20, y: 88 },
    wide: { x: 70, y: 93 },
    size: { compact: 44, wide: 84 },
    alt: "Trader from Mutengene",
    portrait: "man-glasses-beard",
    sway: { duration: 3.9, delay: 1.5 },
  },

  // Right side: 1 device + 3 people
  {
    id: "right-device",
    kind: "device",
    side: "right",
    label: "Seismoscope",
    readout: "SCP-04 · 0.8 mm",
    compact: { x: 64, y: 22 },
    wide: { x: 24, y: 50 },
  },
  {
    id: "right-p1",
    kind: "person",
    side: "right",
    compact: { x: 16, y: 26 },
    wide: { x: 74, y: 64 },
    size: { compact: 42, wide: 72 },
    alt: "Resident of Tiko",
    portrait: "woman-natural",
    sway: { duration: 4.2, delay: 0.4 },
  },
  {
    id: "right-p2",
    kind: "person",
    side: "right",
    compact: { x: 54, y: 66 },
    wide: { x: 24, y: 79 },
    size: { compact: 46, wide: 84 },
    alt: "Teacher from Buea",
    portrait: "man-afro",
    sway: { duration: 3.1, delay: 1.1 },
  },
  {
    id: "right-p3",
    kind: "person",
    side: "right",
    compact: { x: 22, y: 90 },
    wide: { x: 66, y: 95 },
    size: { compact: 40, wide: 66 },
    alt: "Community relay from Limbe",
    portrait: "elder-woman-wrap",
    sway: { duration: 4.9, delay: 2 },
  },
];

/** Line motion settings. */
export const LINE_MOTION = {
  /** Pulse length in px. */
  pulseLength: 80,
  /** Pulse speed in px per second. */
  pulseSpeed: 420,
  /** Pause after the pulse reaches the phone, before the next one, in ms. */
  restMs: 900,
  /** Total time for the first draw-in of the whole network, in ms. */
  drawInMs: 2600,
} as const;
