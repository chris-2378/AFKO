import { distanceKm } from "@/lib/map/geo";

/**
 * Mesh routing: which ground devices a drone's packet passes through to reach a gateway.
 * Two devices can talk when both are within each other's radio reach. Breadth-first search
 * finds the route with the fewest hops (each hop costs battery and time).
 */
export type MeshNode = { code: string; name: string; role: "gateway" | "relay"; lat: number; lon: number; rangeKm: number };

export function linksOf(nodes: MeshNode[]) {
  const links: [string, string, number][] = [];
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const d = distanceKm(nodes[i].lat, nodes[i].lon, nodes[j].lat, nodes[j].lon);
      if (d <= Math.min(nodes[i].rangeKm, nodes[j].rangeKm)) links.push([nodes[i].code, nodes[j].code, d]);
    }
  return links;
}

/** Fewest-hop route from a drone at (lat, lon) with radio reach `droneRangeKm` to any gateway; null if out of reach. */
export function routeFrom(lat: number, lon: number, nodes: MeshNode[], droneRangeKm = 5): MeshNode[] | null {
  const byCode = new Map(nodes.map((n) => [n.code, n]));
  const neighbours = new Map<string, string[]>(nodes.map((n) => [n.code, []]));
  for (const [a, b] of linksOf(nodes)) {
    neighbours.get(a)!.push(b);
    neighbours.get(b)!.push(a);
  }
  const first = nodes
    .map((n) => ({ n, d: distanceKm(lat, lon, n.lat, n.lon) }))
    .filter((x) => x.d <= droneRangeKm)
    .sort((a, b) => a.d - b.d)
    .map((x) => x.n.code);
  const prev = new Map<string, string | null>(first.map((c) => [c, null]));
  const queue = [...first];
  while (queue.length) {
    const c = queue.shift()!;
    if (byCode.get(c)!.role === "gateway") {
      const path: MeshNode[] = [];
      for (let at: string | null = c; at; at = prev.get(at) ?? null) path.unshift(byCode.get(at)!);
      return path;
    }
    for (const nb of neighbours.get(c) ?? []) if (!prev.has(nb)) {
      prev.set(nb, c);
      queue.push(nb);
    }
  }
  return null;
}
