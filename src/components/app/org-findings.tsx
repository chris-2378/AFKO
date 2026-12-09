import { VerifiedMark } from "@/components/app/verdicts";
import { Ago } from "./ago";
import { PUBLIC_CHARTS, type ChartData, type OrgCard, type PublicChartId } from "@/lib/data/content";
import { intensityWord } from "@/lib/reports";

/**
 * FR-PUB-03: one findings card per organisation (name, logo, verified badge, the
 * charts it chose to publish, and its verdicts). Charts show aggregates only.
 * Single-series bars in one ink; each bar has a hover title and each chart a table for screen readers.
 */
export function OrgFindings({ orgs, charts, lang = "en" }: { orgs: OrgCard[]; charts: ChartData; lang?: "en" | "fr" }) {
  const fr = lang === "fr";
  if (!orgs.length) return <p className="rounded-[1.5rem] border border-mist/70 bg-white p-6 text-slate">{fr ? "Aucune organisation n’a encore publié." : "No organisation has published findings yet."}</p>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
      {orgs.map((o) => (
        <article key={o.id} className="flex min-w-0 flex-col rounded-[1.5rem] border border-mist/70 bg-white p-5">
          <header className="flex items-center gap-3">
            <OrgLogo name={o.shortName} url={o.logoUrl} />
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-charcoal">{o.name}</h3>
              <VerifiedMark verified={o.verified} />
            </div>
          </header>

          {o.charts.length > 0 && (
            <div className="mt-4 grid gap-4">
              {o.charts.map((id) => (
                <ChartBlock key={id} id={id} data={charts} lang={lang} />
              ))}
            </div>
          )}

          <div className="mt-4 border-t border-mist/60 pt-3">
            <h4 className="text-[0.78rem] font-bold uppercase tracking-[0.08em] text-slate">{fr ? "Verdicts récents" : "Recent verdicts"}</h4>
            {o.verdicts.length === 0 ? (
              <p className="mt-1.5 text-[0.88rem] text-slate">{fr ? "Pas de verdict ces 14 derniers jours." : "No verdict in the last 14 days."}</p>
            ) : (
              <ul className="mt-2 grid gap-2">
                {o.verdicts.map((v) => (
                  <li key={v.eventId} className="text-[0.88rem]">
                    <span className="font-semibold text-charcoal">{v.verdict}</span>
                    <span className="text-slate"> · {v.area ?? "Fako"} · <Ago iso={v.tStart} lang={lang} /></span>
                    {v.summary && <p className="text-[0.84rem] leading-relaxed text-charcoal/80">{v.summary}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

export function OrgLogo({ name, url, size = 44 }: { name: string; url: string | null; size?: number }) {
  if (url)
    // eslint-disable-next-line @next/next/no-img-element -- small partner logos from /public or an organisation's own URL
    return <img src={url} alt={`${name} logo`} width={size} height={size} className="shrink-0 rounded-xl border border-mist/60 bg-white object-contain p-1" style={{ width: size, height: size }} />;
  const initials = name.replace(/\(.*\)/, "").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-xl bg-indigo text-[0.8rem] font-bold text-mint" style={{ width: size, height: size }}>
      {initials}
    </span>
  );
}

function ChartBlock({ id, data, lang }: { id: PublicChartId; data: ChartData; lang: "en" | "fr" }) {
  const meta = PUBLIC_CHARTS.find((c) => c.id === id)!;
  const title = lang === "fr" ? meta.labelFr : meta.label;
  if (id === "intensity_by_area" || id === "intensity_by_elevation") {
    const rows = data[id];
    return (
      <figure>
        <figcaption className="text-[0.85rem] font-semibold text-charcoal">{title}</figcaption>
        {rows.length === 0 ? (
          <p className="mt-1 text-[0.82rem] text-slate">{lang === "fr" ? "Pas encore de données." : "No data yet."}</p>
        ) : (
          <HBars rows={rows} lang={lang} />
        )}
      </figure>
    );
  }
  const series = data[id];
  const total = series.reduce((a, x) => a + x.value, 0);
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between text-[0.85rem]">
        <span className="font-semibold text-charcoal">{title}</span>
        <span className="tabular-nums text-slate">
          {lang === "fr" ? "Total" : "Total"} {total}
        </span>
      </figcaption>
      <Bars series={series} unit={id === "events_week" ? (lang === "fr" ? "événements" : "events") : lang === "fr" ? "signalements" : "reports"} />
    </figure>
  );
}

/** Vertical bars for counts over time: 4 px rounded tops, 2 px gaps, a baseline, first/last labels. */
function Bars({ series, unit }: { series: { label: string; value: number }[]; unit: string }) {
  const W = 300;
  const H = 72;
  const max = Math.max(1, ...series.map((s) => s.value));
  const gap = 2;
  const bw = (W - gap * (series.length - 1)) / series.length;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H + 16}`} className="mt-2 w-full" role="img" aria-label={`${series.map((s) => `${s.label}: ${s.value}`).join(", ")}`}>
        <line x1="0" x2={W} y1={H + 0.5} y2={H + 0.5} className="stroke-mist" strokeWidth="1" />
        {series.map((s, i) => {
          const h = s.value ? Math.max(3, (s.value / max) * (H - 4)) : 0;
          const x = i * (bw + gap);
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={i}>
              <title>{`${s.label}: ${s.value} ${unit}`}</title>
              {/* hit target taller than the bar */}
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              {h > 0 && <path d={`M${x},${H} v${-(h - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${h - r} z`} className="fill-indigo" />}
            </g>
          );
        })}
        <text x="0" y={H + 13} className="fill-slate text-[10px]">
          {series[0]?.label}
        </text>
        <text x={W} y={H + 13} textAnchor="end" className="fill-slate text-[10px]">
          {series.at(-1)?.label}
        </text>
      </svg>
      <table className="sr-only">
        <tbody>
          {series.map((s, i) => (
            <tr key={i}>
              <th>{s.label}</th>
              <td>{s.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

/** Horizontal bars of average felt intensity (MMI 1–8 scale) with a direct label per row. */
function HBars({ rows, lang }: { rows: { label: string; value: number; count: number }[]; lang: "en" | "fr" }) {
  return (
    <ul className="mt-2 grid gap-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2 text-[0.82rem]" title={`${r.label}: MMI ${r.value} average from ${r.count} reports`}>
          <span className="truncate text-charcoal">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-paper" aria-hidden="true">
            <span className="block h-full rounded-full bg-indigo" style={{ width: `${Math.min(100, (r.value / 8) * 100)}%` }} />
          </span>
          <span className="tabular-nums text-slate">
            {intensityWord(r.value, lang)} · {r.count}
          </span>
        </li>
      ))}
    </ul>
  );
}
