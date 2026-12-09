"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { simulate } from "@/app/portal/simulation/actions";
import { AskNdemi } from "@/components/ai/ndemi-chat";
import { NdemiLogo } from "@/components/ai/ndemi-logo";
import type { SimRun } from "@/lib/sim/run";

const KIND: Record<string, string> = {
  felt_earthquake: "Felt earthquake",
  small_quake_not_felt: "Small earthquake, not felt",
  felt_without_instruments: "People feel shaking, instruments quiet",
  prank_burst: "Burst of false reports",
  instrument_noise: "One instrument glitch",
};
const CHANNEL: Record<string, string> = { web: "Web app", sms: "SMS", ussd: "USSD", relay: "Community relays", shake: "Phone shake sensors", "field team": "Field team" };
const LEVEL: Record<string, { word: string; cls: string }> = {
  green: { word: "Normal", cls: "bg-mint text-forest" },
  yellow: { word: "Watch", cls: "bg-watch text-charcoal" },
  red: { word: "Danger", cls: "bg-error text-white" },
};
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Plain-words explanation of each part of C = 0.5 S + 0.2 K + 0.3 P. */
function ScoreSteps({ r }: { r: SimRun["result"] }) {
  const rows = [
    { key: "S", w: 0.5, v: r.S, name: "Stations", why: r.stationsTriggered >= 2 ? `${r.stationsTriggered} of ${r.stationsWorking} working stations recorded it` : `${r.stationsTriggered} station${r.stationsTriggered === 1 ? "" : "s"} recorded it; at least 2 are needed, so S = 0` },
    { key: "K", w: 0.2, v: r.K, name: "Seismoscopes", why: r.seismoscopesWithReading ? `${r.seismoscopesAgree} of ${r.seismoscopesWithReading} seismoscopes agree (moved, along the line to the source)` : "no seismoscope reading" },
    { key: "P", w: 0.3, v: r.P, name: "People", why: r.reportsCounted ? `${r.reportsCounted} reports counted from ${r.quarters} quarter${r.quarters === 1 ? "" : "s"}, weighted by trust, spread and how well they fit the distance` : "no reports counted" },
  ];
  return (
    <div className="rounded-2xl bg-paper p-4">
      <p className="text-[0.82rem] font-bold uppercase tracking-[0.08em] text-slate">How the score was calculated</p>
      <p className="mt-2 text-[1.02rem] font-bold text-charcoal">Confidence = 0.5 × S + 0.2 × K + 0.3 × P</p>
      <ul className="mt-3 grid gap-3">
        {rows.map((x) => (
          <li key={x.key} className="grid grid-cols-[2.2rem_minmax(0,1fr)] items-start gap-3 text-[0.9rem]">
            <span className="grid size-9 place-items-center rounded-xl bg-indigo font-bold text-mint">{x.key}</span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-semibold text-charcoal">
                  {x.name}: {x.v.toFixed(2)}
                </span>
                <span className="tabular-nums text-charcoal">
                  {x.w} × {x.v.toFixed(2)} = <strong>{(x.w * x.v).toFixed(2)}</strong>
                </span>
              </span>
              <span className="block text-slate">{x.why}</span>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-mist/40" aria-hidden="true">
                <span className="block h-full rounded-full bg-indigo" style={{ width: pct(x.v) }} />
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-mist/60 pt-3 text-[0.95rem] text-charcoal">
        {(0.5 * r.S).toFixed(2)} + {(0.2 * r.K).toFixed(2)} + {(0.3 * r.P).toFixed(2)} = <strong className="text-[1.1rem]">{r.confidence.toFixed(2)}</strong> ·{" "}
        <strong>{r.band}</strong> <span className="text-slate">(High from 0.75, Medium from 0.45)</span>
      </p>
    </div>
  );
}

export function RunCard({ run, open = true }: { run: SimRun; open?: boolean }) {
  const r = run.result;
  const sources = [
    { label: "Station readings", n: run.summary.stations.picked },
    { label: "Seismoscope readings", n: run.summary.seismoscopes },
    ...Object.entries(run.summary.reportsByChannel).map(([k, n]) => ({ label: CHANNEL[k] ?? k, n })),
  ].filter((x) => x.n > 0);
  const context = `Simulation (test data, not real) for this organisation. Scenario: ${run.plan.title}. ${run.plan.story}
Kind: ${KIND[run.plan.kind]}. Size M${run.plan.magnitude}, depth ${run.plan.depth_km} km, near ${run.plan.near_quarter}. Stations taken offline: ${run.plan.stations_offline.join(", ") || "none"}.
Data: ${sources.map((s) => `${s.n} ${s.label}`).join(", ")}. Field observations: ${run.plan.org_observations.map((o) => `${o.quarter_id}: ${o.text} (MMI ${o.mmi})`).join("; ") || "none"}.
Engine result: ${r.outcome}; public status ${r.publicStatus}; confidence ${r.confidence} (${r.band}); S=${r.S} (${r.stationsTriggered}/${r.stationsWorking} stations), K=${r.K} (${r.seismoscopesAgree}/${r.seismoscopesWithReading} seismoscopes agree), P=${r.P} (${r.reportsCounted} reports from ${r.quarters} quarters); low-quality items ${r.lowQuality}; proposed alert ${r.proposedLevel ?? "none"}; magnitude ${r.magnitude ?? "n/a"}; strongest shaking MMI ${r.maxMmi ?? "n/a"}; area ${r.area}. Other groups: ${r.others.map((o) => `${o.status} (${o.items} items, ${o.confidence})`).join("; ") || "none"}.
Expected by the scenario: ${run.plan.expected_outcome || "not stated"}.`;
  return (
    <details open={open} className="group rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)]" data-afko="sim-run">
      <summary className="flex cursor-pointer list-none flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:gap-3 sm:px-5 md:px-6">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-charcoal">{run.plan.title}</span>
          <span className="block text-[0.82rem] text-slate">
            {new Date(run.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {run.by ?? "?"} · {run.generator === "ndemi" ? "data by Ndemi" : "built-in data"}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-indigo/10 px-3 py-1 text-[0.82rem] font-bold text-indigo tabular-nums">{r.confidence.toFixed(2)}</span>
          <span className="rounded-full bg-paper px-3 py-1 text-[0.82rem] font-semibold text-charcoal">{r.outcome}</span>
        </span>
      </summary>
      <div className="grid gap-5 border-t border-mist/60 px-4 pb-6 pt-5 sm:px-5 md:px-6">
        <div className="flex gap-3">
          <NdemiLogo size={34} />
          <div className="min-w-0">
            <p className="text-[0.78rem] font-bold uppercase tracking-[0.08em] text-slate">
              {run.generator === "ndemi" ? "Scenario made by Ndemi" : "Scenario from the built-in generator"} · {KIND[run.plan.kind]}
            </p>
            <p className="mt-1 text-[0.95rem] leading-relaxed text-charcoal">{run.plan.story || run.plan.title}</p>
            {run.note && <p className="mt-2 rounded-xl bg-watch/20 px-3 py-2 text-[0.85rem] text-charcoal">{run.note}</p>}
          </div>
        </div>

        <div>
          <p className="text-[0.82rem] font-bold uppercase tracking-[0.08em] text-slate">Simulated data, from {sources.length} sources</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {sources.map((s) => (
              <li key={s.label} className="rounded-full border border-mist/70 bg-white px-3 py-1.5 text-[0.86rem] text-charcoal">
                <strong className="tabular-nums">{s.n}</strong> {s.label}
              </li>
            ))}
          </ul>
          {run.plan.org_observations.length > 0 && (
            <ul className="mt-3 grid gap-1.5 text-[0.88rem] text-charcoal">
              {run.plan.org_observations.map((o, i) => (
                <li key={i} className="rounded-xl bg-paper px-3 py-2">
                  <span className="font-semibold">Field note, {o.quarter_id}:</span> {o.text}
                </li>
              ))}
            </ul>
          )}
          {run.summary.stations.takenOffline.length > 0 && <p className="mt-2 text-[0.85rem] text-slate">Stations down in this scenario: {run.summary.stations.takenOffline.join(", ")}</p>}
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="grid content-start gap-3 rounded-2xl bg-gradient-to-br from-indigo to-navy p-5 text-white">
            <p className="text-[0.75rem] font-bold uppercase tracking-[0.12em] text-mint">Outcome</p>
            <p className="font-display text-[1.45rem] leading-tight">{r.outcome}</p>
            <p className="text-[0.9rem] text-mist">
              Public sees: <strong className="text-white">{r.publicStatus}</strong> · {r.area}
            </p>
            <p className="text-[0.9rem] text-mist">
              {r.magnitude != null ? `Magnitude ${r.magnitude} (indicative) · ` : ""}
              {r.maxMmi != null ? `strongest shaking MMI ${r.maxMmi}` : "not felt"}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-[0.9rem]">
              Proposed alert:{" "}
              {r.proposedLevel ? <span className={`rounded-full px-2.5 py-0.5 text-[0.8rem] font-bold ${LEVEL[r.proposedLevel].cls}`}>{LEVEL[r.proposedLevel].word}</span> : <span className="text-mist">none</span>}
            </p>
            {r.lowQuality > 0 && <p className="text-[0.85rem] text-mist">{r.lowQuality} item{r.lowQuality === 1 ? "" : "s"} set aside as low quality</p>}
            {r.others.length > 0 && (
              <p className="text-[0.82rem] text-mist">
                Also found: {r.others.map((o) => `${o.status} (${o.items} item${o.items === 1 ? "" : "s"})`).join("; ")}
              </p>
            )}
            {run.plan.expected_outcome && <p className="border-t border-white/15 pt-3 text-[0.85rem] text-mist">Ndemi expected: {run.plan.expected_outcome}</p>}
          </div>
          <ScoreSteps r={r} />
        </div>
        <div className="flex flex-wrap gap-2">
          <AskNdemi question="Break down how this confidence score was calculated, step by step, in simple words. Was the outcome right?" context={context} label="Ndemi: explain how this was calculated" />
          <AskNdemi question="What should my organisation do if this happened for real?" context={context} label="Ndemi: what should we do?" />
        </div>
      </div>
    </details>
  );
}

export function SimulationRunner({ orgs, initial }: { orgs: { id: string; short_name: string; kind: string }[]; initial: string }) {
  const [state, action, pending] = useActionState(simulate, undefined);
  const [org, setOrg] = useState(initial);
  const router = useRouter();
  return (
    <div className="grid gap-5">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid min-w-0 flex-1 gap-1.5">
          <span className="text-[0.88rem] font-semibold text-charcoal">Organisation</span>
          <select name="orgId" value={org} onChange={(e) => {
              setOrg(e.target.value);
              router.replace(`/portal/simulation?org=${e.target.value}`, { scroll: false }); // shows that organisation's earlier runs
            }} className="field-input !pl-4" disabled={orgs.length < 2}>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.short_name}
              </option>
            ))}
          </select>
          {orgs.length < 2 && <input type="hidden" name="orgId" value={org} />}
        </label>
        <button type="submit" disabled={pending} className="btn btn-dark sm:w-auto" data-afko="sim-run-button">
          <NdemiLogo size={22} />
          {pending ? "Simulating…" : "Run simulation"}
        </button>
      </form>
      {pending && (
        <p role="status" className="rounded-2xl bg-indigo/8 px-4 py-3 text-[0.92rem] text-indigo">
          Making test data for {orgs.find((o) => o.id === org)?.short_name} and scoring it with AFKO&apos;s engine…
        </p>
      )}
      {state?.error && (
        <p role="alert" className="rounded-2xl bg-error/8 px-4 py-3 font-medium text-error">
          {state.error}
        </p>
      )}
      {state?.run && <RunCard run={state.run} />}
    </div>
  );
}
