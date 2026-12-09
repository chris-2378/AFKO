import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { runFusion } from "@/lib/fusion/run";
import { ingestPackets } from "@/lib/mesh/ingest";

/**
 * POST /api/mesh   Authorization: Bearer <MESH_GATEWAY_KEY or INGEST_API_KEY>
 * Body: { gateway: "<node code>", packets: [ <drone packet v1>, … ] }   (see src/lib/mesh/packet.ts)
 * A ground device with internet (a gateway) uploads the drone packets the mesh brought it.
 */
function authorised(req: Request) {
  const key = process.env.MESH_GATEWAY_KEY || process.env.INGEST_API_KEY;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!key || !given) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!authorised(req)) return Response.json({ error: "Missing or wrong gateway key." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { gateway?: unknown; packets?: unknown } | null;
  const gateway = typeof body?.gateway === "string" ? body.gateway.slice(0, 40) : "";
  if (!gateway || !Array.isArray(body?.packets)) return Response.json({ error: "Send { gateway, packets: [...] }." }, { status: 400 });
  if (body.packets.length > 500) return Response.json({ error: "At most 500 packets per upload." }, { status: 413 });
  const r = await ingestPackets(body.packets, gateway);
  if (r.window) {
    const w = r.window;
    after(() => runFusion(w.fromMs, w.toMs, "drone readings via mesh").catch((e) => console.error("[mesh fusion]", e)));
  }
  return Response.json({ accepted: r.accepted, duplicates: r.duplicates, rejected: r.rejected, evidence: r.evidence });
}
