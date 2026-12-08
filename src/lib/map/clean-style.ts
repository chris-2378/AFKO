import type { StyleSpecification } from "maplibre-gl";

/**
 * Some OpenFreeMap styles name sprite images they do not ship ("wood-pattern"
 * in Dark). MapLibre then warns on every tile, and a missing-image resolver
 * cannot always catch it while styles are switching. So: load the style once,
 * read its sprite index, and drop pattern references to images that do not exist.
 */
const cache = new Map<string, Promise<StyleSpecification>>();

const PATTERN_PROPS = ["fill-pattern", "line-pattern", "fill-extrusion-pattern", "background-pattern"] as const;

export function loadCleanStyle(url: string): Promise<StyleSpecification> {
  let job = cache.get(url);
  if (!job) {
    job = (async () => {
      const style = (await (await fetch(url)).json()) as StyleSpecification;
      const sprites = typeof style.sprite === "string" ? [{ id: "default", url: style.sprite }] : (style.sprite ?? []);
      if (!sprites.length) return style;
      const ids = new Set<string>();
      for (const s of sprites) {
        const index = (await (await fetch(`${s.url}.json`)).json()) as Record<string, unknown>;
        for (const k of Object.keys(index)) ids.add(s.id === "default" ? k : `${s.id}:${k}`);
      }
      for (const layer of style.layers) {
        const paint = (layer as { paint?: Record<string, unknown> }).paint;
        if (!paint) continue;
        for (const prop of PATTERN_PROPS) {
          const v = paint[prop];
          if (typeof v === "string" && !ids.has(v)) delete paint[prop]; // keeps the layer's colour fill
        }
      }
      return style;
    })();
    job.catch(() => cache.delete(url)); // try again next time
    cache.set(url, job);
  }
  return job;
}
