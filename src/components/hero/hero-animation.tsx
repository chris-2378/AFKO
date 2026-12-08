"use client";

import { useEffect, useRef, useState } from "react";
import {
  HERO_IMAGE,
  LINE_MOTION,
  LINE_ORIGINS,
  SCENE_NODES,
  type Side,
} from "./hero-lines.config";

type Pt = { x: number; y: number };
type SegmentKind = "trunk" | "branch" | "tail" | "final";

type Segment = {
  id: string;
  kind: SegmentKind;
  d: string;
  /** Time order: which segments must finish before this one starts. */
  after: string[];
};

type Geometry = { w: number; h: number; origins: Pt[]; segments: Segment[] };

const SIDES: Side[] = ["left", "right"];

/**
 * Draws the data lines: mountain → device → three people → join → phone.
 * Paths are built from the live positions of the DOM nodes in the hero, so
 * they always pass through the devices and heads at any screen size.
 */
export function HeroAnimation() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [geo, setGeo] = useState<Geometry | null>(null);
  const firstDraw = useRef(true);

  // 1. Measure the scene and build the path geometry.
  useEffect(() => {
    const hero = svgRef.current?.closest<HTMLElement>("[data-hero]");
    if (!hero) return;

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = buildGeometry(hero);
        if (next) setGeo(next);
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(hero);
    const text = hero.querySelector("[data-text]");
    if (text) ro.observe(text);
    document.fonts?.ready.then(measure).catch(() => {});

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  // 2. Animate: draw in once, then loop pulses. Paused while off screen.
  useEffect(() => {
    const svg = svgRef.current;
    const hero = svg?.closest<HTMLElement>("[data-hero]");
    if (!svg || !hero || !geo) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bases = new Map<string, SVGPathElement>();
    const pulses = new Map<string, SVGPathElement>();
    svg.querySelectorAll<SVGPathElement>("path[data-seg]").forEach((p) => {
      (p.dataset.role === "pulse" ? pulses : bases).set(p.dataset.seg!, p);
    });

    const lengths = new Map<string, number>();
    bases.forEach((p, id) => lengths.set(id, p.getTotalLength()));

    if (reduce) {
      pulses.forEach((p) => (p.style.opacity = "0"));
      return;
    }

    const animations: Animation[] = [];
    const pulse = LINE_MOTION.pulseLength;

    // Start/end times for each segment when something travels at `speed` px/ms.
    const schedule = (speed: number) => {
      const start = new Map<string, number>();
      const arrive = new Map<string, number>();
      for (const seg of geo.segments) {
        const t0 = Math.max(0, ...seg.after.map((id) => arrive.get(id) ?? 0));
        start.set(seg.id, t0);
        arrive.set(seg.id, t0 + (lengths.get(seg.id) ?? 0) / speed);
      }
      return { start, arrive, end: Math.max(...arrive.values()) };
    };

    const startPulses = () => {
      const speed = LINE_MOTION.pulseSpeed / 1000;
      const { start, end } = schedule(speed);
      const cycle = end + pulse / speed + LINE_MOTION.restMs;
      pulses.forEach((path, id) => {
        const L = lengths.get(id) ?? 0;
        const a = (start.get(id) ?? 0) / cycle;
        const b = Math.min(1, ((start.get(id) ?? 0) + (L + pulse) / speed) / cycle);
        path.style.strokeDasharray = `${pulse} ${L + pulse}`;
        path.style.opacity = "1";
        animations.push(
          path.animate(
            [
              { strokeDashoffset: pulse, offset: 0 },
              { strokeDashoffset: pulse, offset: a },
              { strokeDashoffset: -L, offset: b },
              { strokeDashoffset: -L, offset: 1 },
            ],
            { duration: cycle, iterations: Infinity, easing: "linear" },
          ),
        );
      });
    };

    if (firstDraw.current) {
      firstDraw.current = false;
      const total = schedule(1).end; // in px
      const { start } = schedule(total / LINE_MOTION.drawInMs);
      const speed = total / LINE_MOTION.drawInMs;
      let pending = bases.size;
      bases.forEach((path, id) => {
        const L = lengths.get(id) ?? 0;
        path.style.strokeDasharray = `${L} ${L}`;
        const anim = path.animate(
          [{ strokeDashoffset: L }, { strokeDashoffset: 0 }],
          {
            duration: L / speed,
            delay: start.get(id) ?? 0,
            easing: "linear",
            fill: "both",
          },
        );
        animations.push(anim);
        anim.finished
          .then(() => {
            path.style.strokeDasharray = "none";
            if (--pending === 0) startPulses();
          })
          .catch(() => {});
      });
    } else {
      bases.forEach((p) => (p.style.strokeDasharray = "none"));
      startPulses();
    }

    // Pause everything (lines + head sway via CSS) while the hero is off screen.
    const io = new IntersectionObserver(([entry]) => {
      const visible = entry.isIntersecting;
      hero.toggleAttribute("data-paused", !visible);
      animations.forEach((a) => (visible ? a.play() : a.pause()));
    });
    io.observe(hero);

    return () => {
      io.disconnect();
      animations.forEach((a) => a.cancel());
    };
  }, [geo]);

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className="hero-lines pointer-events-none absolute inset-0 z-[1] h-full w-full overflow-visible"
      viewBox={geo ? `0 0 ${geo.w} ${geo.h}` : undefined}
      preserveAspectRatio="none"
    >
      {geo && (
        <>
          <g className="lines-base" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {geo.segments.map((s) => (
              <path
                key={s.id}
                data-seg={s.id}
                data-role="base"
                d={s.d}
                className={`line-base line-${s.kind}`}
              />
            ))}
          </g>
          <g className="lines-pulse" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {geo.segments.map((s) => (
              <path
                key={s.id}
                data-seg={s.id}
                data-role="pulse"
                d={s.d}
                className={`line-pulse line-${s.kind}`}
                style={{ opacity: 0 }}
              />
            ))}
          </g>
          {geo.origins.map((o, i) => (
            <g key={i} transform={`translate(${o.x} ${o.y})`}>
              <circle r="10" className="origin-ping" />
              <circle r="4" className="origin-dot" />
            </g>
          ))}
        </>
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function buildGeometry(hero: HTMLElement): Geometry | null {
  const heroRect = hero.getBoundingClientRect();
  const bgEl = hero.querySelector<HTMLElement>("[data-hero-bg]");
  const textEl = hero.querySelector<HTMLElement>("[data-text]");
  const phoneEl = hero.querySelector<HTMLElement>("[data-phone]");
  if (!bgEl || !textEl || !phoneEl) return null;

  const rel = (r: DOMRect) => ({
    left: r.left - heroRect.left,
    top: r.top - heroRect.top,
    right: r.right - heroRect.left,
    bottom: r.bottom - heroRect.top,
    cx: r.left - heroRect.left + r.width / 2,
    cy: r.top - heroRect.top + r.height / 2,
    w: r.width,
    h: r.height,
  });

  const W = heroRect.width;
  const H = heroRect.height;
  const bg = rel(bgEl.getBoundingClientRect());
  const text = rel(textEl.getBoundingClientRect());
  const phone = rel(phoneEl.getBoundingClientRect());
  const wide = window.matchMedia("(min-width: 1024px)").matches;

  // Map a fraction of the photo to hero coordinates (object-fit: cover).
  const scale = Math.max(bg.w / HERO_IMAGE.width, bg.h / HERO_IMAGE.height);
  const dw = HERO_IMAGE.width * scale;
  const dh = HERO_IMAGE.height * scale;
  const ox = bg.left + (bg.w - dw) * HERO_IMAGE.objectPosition.x;
  const oy = bg.top + (bg.h - dh) * HERO_IMAGE.objectPosition.y;
  const onPhoto = (f: Pt): Pt => ({
    x: clamp(ox + f.x * dw, 18, W - 18),
    y: oy + f.y * dh,
  });

  const phoneTop: Pt = { x: phone.cx, y: phone.top + 24 }; // ends under the phone frame
  const meet: Pt = {
    x: phone.cx,
    y: Math.max(text.bottom + 18, (text.bottom + phone.top) / 2),
  };

  const segments: Segment[] = [];
  const origins: Pt[] = [];
  const tails: string[] = [];

  for (const side of SIDES) {
    const sign = side === "left" ? -1 : 1;
    const origin = onPhoto(LINE_ORIGINS[side]);
    origins.push(origin);

    const nodes = SCENE_NODES.filter((n) => n.side === side);
    const deviceNode = nodes.find((n) => n.kind === "device");
    const deviceEl = deviceNode && hero.querySelector<HTMLElement>(`[data-node="${deviceNode.id}"]`);
    const deviceRect = deviceEl ? rel(deviceEl.getBoundingClientRect()) : null;
    const device = deviceRect && deviceRect.w > 0 ? deviceRect : null;

    const people = nodes
      .filter((n) => n.kind === "person")
      .map((n) => hero.querySelector<HTMLElement>(`[data-node="${n.id}"]`))
      .filter((el): el is HTMLElement => !!el)
      .map((el) => rel(el.getBoundingClientRect()))
      .sort((a, b) => a.cy - b.cy);
    if (people.length === 0) continue;

    // Trunk: mountain → device → split point just past the device.
    const split: Pt = device
      ? { x: device.cx, y: device.bottom + 14 }
      : { x: origin.x + sign * 6, y: origin.y + 22 };
    const trunkPts = device ? [origin, { x: device.cx, y: device.cy }, split] : [origin, split];
    const trunkId = `${side}-trunk`;
    segments.push({ id: trunkId, kind: "trunk", d: curveThrough(trunkPts), after: [] });

    // Join point: where the three branches gather again.
    const lowest = people[people.length - 1];
    const edgeX = side === "left" ? 10 : W - 10;
    const join: Pt = wide
      ? { x: avg(people.map((p) => p.cx)), y: Math.max(lowest.bottom + 30, text.bottom - 10) }
      : { x: edgeX, y: Math.max(lowest.bottom + 14, text.top - 4) };

    // Branches: split → person → join (passes through each head).
    const branchIds = people.map((p, i) => {
      const id = `${side}-branch-${i}`;
      segments.push({
        id,
        kind: "branch",
        d: curveThrough([split, { x: p.cx, y: p.cy }, join]),
        after: [trunkId],
      });
      return id;
    });

    // Tail: join → meeting point under the text, staying clear of the text.
    const tailId = `${side}-tail`;
    let d: string;
    if (wide) {
      d = `M${f(join)} C${f({ x: join.x, y: meet.y })} ${f({ x: lerp(join.x, meet.x, 0.45), y: meet.y })} ${f(meet)}`;
    } else {
      const down: Pt = { x: join.x, y: text.bottom + 4 };
      d = `M${f(join)} L${f(down)} C${f({ x: join.x, y: meet.y })} ${f({ x: lerp(join.x, meet.x, 0.5), y: meet.y })} ${f(meet)}`;
    }
    segments.push({ id: tailId, kind: "tail", d, after: branchIds });
    tails.push(tailId);
  }

  // Final: one combined line from the meeting point into the phone.
  segments.push({ id: "final", kind: "final", d: `M${f(meet)} L${f(phoneTop)}`, after: tails });

  return { w: W, h: H, origins, segments };
}

/** Smooth curve through points (Catmull-Rom converted to cubic Béziers). */
function curveThrough(pts: Pt[], tension = 0.5): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) {
    const [a, b] = pts;
    const c1 = { x: a.x, y: lerp(a.y, b.y, 0.6) };
    const c2 = { x: b.x, y: lerp(a.y, b.y, 0.4) };
    return `M${f(a)} C${f(c1)} ${f(c2)} ${f(b)}`;
  }
  let d = `M${f(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const k = tension / 3;
    const c1 = { x: p1.x + (p2.x - p0.x) * k, y: p1.y + (p2.y - p0.y) * k };
    const c2 = { x: p2.x - (p3.x - p1.x) * k, y: p2.y - (p3.y - p1.y) * k };
    d += ` C${f(c1)} ${f(c2)} ${f(p2)}`;
  }
  return d;
}

const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
