"use client";

/**
 * Offline Fako map (FR-OFF-06): one PMTiles file built from OpenStreetMap.
 * The user saves it once while online ("Save map for offline"); it is kept in
 * Cache Storage and opened from there with no network, through the pmtiles
 * protocol for MapLibre.
 */
import { layers, namedFlavor } from "@protomaps/basemaps";
import { addProtocol, type StyleSpecification } from "maplibre-gl";
import { FileSource, PMTiles, Protocol } from "pmtiles";
import { AFKO_OFFLINE_CACHE, AFKO_OFFLINE_MAP_URL } from "./map-config";

let protocol: Protocol | null = null;
function ensureProtocol() {
  if (!protocol) {
    protocol = new Protocol();
    addProtocol("pmtiles", protocol.tile);
  }
  return protocol;
}

export async function hasOfflineMap(): Promise<boolean> {
  if (!("caches" in window)) return false;
  const cache = await caches.open(AFKO_OFFLINE_CACHE);
  return !!(await cache.match(AFKO_OFFLINE_MAP_URL));
}

/** Is the map file available on the server to download? (it is built separately) */
export async function offlineMapAvailable(): Promise<{ ok: boolean; bytes: number }> {
  try {
    const res = await fetch(AFKO_OFFLINE_MAP_URL, { method: "HEAD", cache: "no-store" });
    return { ok: res.ok, bytes: Number(res.headers.get("content-length") ?? 0) };
  } catch {
    return { ok: false, bytes: 0 };
  }
}

export async function saveOfflineMap(onProgress?: (fraction: number) => void): Promise<void> {
  const res = await fetch(AFKO_OFFLINE_MAP_URL, { cache: "no-store" });
  if (!res.ok || !res.body) throw new Error("The offline map file is not available yet.");
  const total = Number(res.headers.get("content-length") ?? 0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total) onProgress?.(received / total);
  }
  const blob = new Blob(chunks as BlobPart[], { type: "application/octet-stream" });
  const cache = await caches.open(AFKO_OFFLINE_CACHE);
  await cache.put(
    AFKO_OFFLINE_MAP_URL,
    new Response(blob, { headers: { "content-type": "application/octet-stream", "x-saved-at": new Date().toISOString() } }),
  );
  onProgress?.(1);
}

export async function removeOfflineMap() {
  if ("caches" in window) await caches.delete(AFKO_OFFLINE_CACHE);
}

/**
 * Builds a MapLibre style that reads only from the saved file.
 * Text labels need font files from the internet, so the offline style keeps
 * roads, buildings, water and land only; AFKO draws its own labels as HTML.
 */
export async function loadOfflineStyle(flavor: "light" | "dark" = "light"): Promise<StyleSpecification | null> {
  if (!("caches" in window)) return null;
  const cache = await caches.open(AFKO_OFFLINE_CACHE);
  const res = await cache.match(AFKO_OFFLINE_MAP_URL);
  if (!res) return null;
  const file = new File([await res.blob()], "fako.pmtiles");
  const archive = new PMTiles(new FileSource(file));
  ensureProtocol().add(archive);

  return {
    version: 8,
    sources: {
      protomaps: {
        type: "vector",
        url: `pmtiles://${archive.source.getKey()}`,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · Protomaps',
      },
    },
    layers: layers("protomaps", namedFlavor(flavor), { lang: "en" }).filter((l) => l.type !== "symbol"),
  };
}
