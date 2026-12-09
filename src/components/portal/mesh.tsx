"use client";

import { useActionState } from "react";
import { flyDrone } from "@/app/portal/drones/actions";
import type { Flight } from "@/lib/mesh/flight";

type Node = { code: string; name: string; role: "gateway" | "relay"; lat: number; lon: number };
type Link = [string, string];

/** The mesh as a simple diagram: devices, which ones can talk, and the drone's path. */
export function MeshDiagram({ nodes, links, flight }: { nodes: Node[]; links: Link[]; flight?: Flight | null }) {
  const pts = [...nodes.map((n) => [n.lat, n.lon]), ...(flight?.points ?? []).map((p) => [p.lat, p.lon])];
  const lats = pts.map((p) => p[0]);
  const lons = pts.map((p) => p[1]);
  const pad = 0.02;
  const [la0, la1, lo0, lo1] = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lons) - pad, Math.max(...lons) + pad];
  const W = 600;
  const H = Math.max(260, Math.round((W * (la1 - la0)) / (lo1 - lo0)));
  // margins so labels at the edges stay inside the picture
  const x = (lon: number) => 24 + ((lon - lo0) / (lo1 - lo0)) * (W - 130);
  const y = (lat: number) => 24 + (H - 48) - ((lat - la0) / (la1 - la0)) * (H - 48);
  const at = new Map(nodes.map((n) => [n.code, n]));
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto h-auto w-full max-w-[680px] rounded-2xl bg-[#eef1f6]" role="img" aria-label="Mesh diagram: ground devices, radio links and the drone's path">
        {links.map(([a, b]) => (
          <line key={a + b} x1={x(at.get(a)!.lon)} y1={y(at.get(a)!.lat)} x2={x(at.get(b)!.lon)} y2={y(at.get(b)!.lat)} stroke="#bac1cc" strokeWidth={3} />
        ))}
        {flight && (
          <>
            <polyline points={flight.points.map((p) => `${x(p.lon)},${y(p.lat)}`).join(" ")} fill="none" stroke="#fe7e10" strokeWidth={3} strokeDasharray="8 6" />
            {flight.points.map((p, i) => (
              <circle key={i} cx={x(p.lon)} cy={y(p.lat)} r={7} fill={p.stored ? "#fff" : "#fe7e10"} stroke="#fe7e10" strokeWidth={3}>
                <title>{p.stored ? "Out of reach: kept on the drone" : `Sent via ${p.route?.join(" → ")}`}</title>
              </circle>
            ))}
          </>
        )}
        {nodes.map((n) => (
          <g key={n.code}>
            <circle cx={x(n.lon)} cy={y(n.lat)} r={n.role === "gateway" ? 13 : 10} fill={n.role === "gateway" ? "#106111" : "#222a5e"} stroke="#fff" strokeWidth={3} />
            <text x={x(n.lon) + 16} y={y(n.lat) + 7} fontSize={20} fontWeight={700} fill="#1e1e1e" paintOrder="stroke" stroke="#eef1f6" strokeWidth={5}>
              {n.code}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-slate">
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3 rounded-full bg-forest" />Gateway (has internet)</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-indigo" />Ground device (relays)</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-5 bg-mist" />Radio link</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-orange" />Drone reading sent</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full border-2 border-orange bg-white" />Out of reach, kept on board</span>
      </figcaption>
    </figure>
  );
}

export function FlyDrone({ nodes, links }: { nodes: Node[]; links: Link[] }) {
  const [state, action, pending] = useActionState(flyDrone, undefined);
  const f = state?.flight;
  return (
    <div className="grid gap-4">
      <form action={action}>
        <button type="submit" disabled={pending} className="btn btn-dark" data-afko="fly-drone">
          {pending ? "Flying…" : "Simulate a drone flight"}
        </button>
      </form>
      {state?.error && (
        <p role="alert" className="rounded-xl bg-error/8 px-4 py-2.5 font-medium text-error">
          {state.error}
        </p>
      )}
      {f && (
        <div role="status" className="grid gap-3" data-afko="flight-result">
          <ul className="grid grid-cols-2 gap-2 text-[0.88rem] sm:grid-cols-4">
            {[
              [`${f.delivered}/${f.points.length}`, "readings delivered"],
              [String(f.storedAndForwarded), "kept on board, sent later"],
              [String(f.duplicatesDropped), "duplicate copies dropped"],
              [String(f.avgHops), "hops on average"],
            ].map(([v, l]) => (
              <li key={l} className="rounded-2xl bg-paper p-3">
                <span className="block font-display text-[1.5rem] leading-none text-charcoal tabular-nums">{v}</span>
                <span className="mt-1 block text-slate">{l}</span>
              </li>
            ))}
          </ul>
          <MeshDiagram nodes={nodes} links={links} flight={f} />
        </div>
      )}
    </div>
  );
}
