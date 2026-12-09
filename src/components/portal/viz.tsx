import type { ReactNode } from "react";

/**
 * Portal data visuals: ring gauges, histograms, a segmented status bar, stat tiles
 * and panels. Plain SVG, rendered on the server, no client JavaScript.
 * Single-measure marks use one hue (indigo on light, mint on the dark "glow"
 * panel). The status palette (green / indigo / orange) passed the colour-blind
 * checks in this order and always comes with a text legend.
 */

export const STATUS_COLORS = { confirmed: "#2f8f5b", review: "#4a56b8", hidden: "#d9650b" } as const;

type Tone = "light" | "dark";

/** Ring gauge: how much of a whole (stations online, alerts confirmed…). */
export function Ring({
  value,
  max,
  center,
  label,
  caption,
  size = 112,
  tone = "light",
}: {
  value: number;
  max: number;
  /** text in the middle; defaults to the percentage */
  center?: string;
  label: string;
  caption?: string;
  size?: number;
  tone?: Tone;
}) {
  const stroke = Math.round(size / 11);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const pct = Math.round(share * 100);
  const dark = tone === "dark";
  return (
    <figure className="flex min-w-0 flex-col items-center text-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-auto w-full" style={{ maxWidth: size }} role="img" aria-label={`${label}: ${center ?? `${pct}%`}${max > 0 ? ` (${value} of ${max})` : ""}`}>
        <title>{`${label}: ${value} of ${max}`}</title>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke={dark ? "rgb(255 255 255 / 0.12)" : "#e6e8f0"} />
        {share > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            stroke={dark ? "#a0ff9f" : "#4a56b8"}
            strokeDasharray={`${Math.max(0.001, share * c - (share < 1 ? stroke * 0.2 : 0))} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={dark ? { filter: "drop-shadow(0 0 6px rgb(160 255 159 / 0.55))" } : undefined}
          />
        )}
        <text
          x="50%"
          y="50%"
          dominantBaseline="central"
          textAnchor="middle"
          className={`font-display ${dark ? "fill-white" : "fill-charcoal"}`}
          style={{ fontSize: size * (center && center.length > 4 ? 0.2 : 0.26) }}
        >
          {center ?? `${pct}%`}
        </text>
      </svg>
      <figcaption className="mt-2 max-w-[11rem]">
        <span className={`block text-[0.85rem] font-semibold leading-tight ${dark ? "text-white" : "text-charcoal"}`}>{label}</span>
        {caption && <span className={`mt-0.5 block text-[0.76rem] leading-snug ${dark ? "text-mist" : "text-slate"}`}>{caption}</span>}
      </figcaption>
    </figure>
  );
}

/** Histogram of counts over time: 4 px rounded tops, 2 px gaps, a baseline, first / middle / last labels, a tooltip per bar. */
export function Histogram({
  series,
  unit,
  tone = "light",
  height = 84,
  label,
}: {
  series: { label: string; value: number }[];
  unit: string;
  tone?: Tone;
  height?: number;
  label: string;
}) {
  const W = 320;
  const H = height;
  const max = Math.max(1, ...series.map((s) => s.value));
  // few bars: wider gaps so each day reads as its own bar; many bars: the 2 px spacer
  const gap = series.length <= 10 ? 10 : 2;
  const bw = (W - gap * (series.length - 1)) / Math.max(1, series.length);
  const dark = tone === "dark";
  const peak = series.reduce((best, s, i) => (s.value > (series[best]?.value ?? -1) ? i : best), 0);
  const mid = Math.floor((series.length - 1) / 2);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" role="img" aria-label={`${label}. ${series.map((s) => `${s.label}: ${s.value}`).join(", ")}`}>
        {[0.5, 1].map((f) => (
          <line key={f} x1="0" x2={W} y1={H - f * (H - 6)} y2={H - f * (H - 6)} stroke={dark ? "rgb(255 255 255 / 0.08)" : "#eceef3"} strokeDasharray="3 4" />
        ))}
        <line x1="0" x2={W} y1={H + 0.5} y2={H + 0.5} stroke={dark ? "rgb(255 255 255 / 0.25)" : "#bac1cc"} />
        {series.map((s, i) => {
          const h = s.value ? Math.max(3, (s.value / max) * (H - 6)) : 0;
          const x = i * (bw + gap);
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={i}>
              <title>{`${s.label}: ${s.value} ${unit}`}</title>
              <rect x={x} y={0} width={bw + gap} height={H} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${H} v${-(h - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${h - r} z`}
                  fill={dark ? "#a0ff9f" : "#222a5e"}
                  fillOpacity={dark ? (i === peak ? 1 : 0.72) : i === peak ? 1 : 0.85}
                />
              )}
            </g>
          );
        })}
        {series.length > 0 && (
          <>
            <text x="0" y={H + 13} className={dark ? "fill-mist text-[10px]" : "fill-slate text-[10px]"}>
              {series[0].label}
            </text>
            {series.length > 4 && (
              <text x={mid * (bw + gap) + bw / 2} y={H + 13} textAnchor="middle" className={dark ? "fill-mist text-[10px]" : "fill-slate text-[10px]"}>
                {series[mid].label}
              </text>
            )}
            <text x={W} y={H + 13} textAnchor="end" className={dark ? "fill-mist text-[10px]" : "fill-slate text-[10px]"}>
              {series.at(-1)!.label}
            </text>
          </>
        )}
      </svg>
      <table className="sr-only">
        <caption>{label}</caption>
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

/** One horizontal bar split into parts (e.g. event statuses), with a labelled legend. */
export function StackBar({ parts, tone = "light" }: { parts: { label: string; value: number; color: string }[]; tone?: Tone }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  const dark = tone === "dark";
  return (
    <div>
      <div className={`flex h-3.5 w-full gap-[2px] overflow-hidden rounded-full ${dark ? "bg-white/10" : "bg-[#e6e8f0]"}`} role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(", ")}>
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => <span key={p.label} title={`${p.label}: ${p.value}`} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <ul className="mt-3 grid gap-1.5 text-[0.84rem]">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
            <span className={`flex-1 ${dark ? "text-mist" : "text-slate"}`}>{p.label}</span>
            <span className={`font-semibold tabular-nums ${dark ? "text-white" : "text-charcoal"}`}>{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars for a short ranked list (members per role, actions…). */
export function RankBars({ rows, unit }: { rows: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_2rem] items-center gap-3 text-[0.84rem]" title={`${r.label}: ${r.value} ${unit}`}>
          <span className="truncate text-slate">{r.label}</span>
          <span className="h-2.5 rounded-full bg-[#e6e8f0]">
            <span className="block h-full rounded-full bg-indigo" style={{ width: `${Math.max(r.value ? 4 : 0, (r.value / max) * 100)}%` }} />
          </span>
          <span className="text-right font-semibold tabular-nums text-charcoal">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

const ACCENT = {
  indigo: "bg-indigo text-mint",
  mint: "bg-mint text-forest",
  orange: "bg-orange/15 text-[#a84a00]",
  watch: "bg-watch/30 text-[#7a5a00]",
  forest: "bg-forest/12 text-forest",
} as const;

/** Big number with a coloured icon chip. */
export function Stat({ value, label, hint, icon, accent = "indigo" }: { value: ReactNode; label: string; hint?: string; icon: ReactNode; accent?: keyof typeof ACCENT }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-2.5 rounded-[1.25rem] border border-mist/60 bg-white p-4 sm:flex-row sm:gap-3.5 shadow-[0_10px_30px_-22px_rgb(34_42_94/0.55)]">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${ACCENT[accent]}`} aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block font-display text-[1.65rem] leading-none text-charcoal tabular-nums">{value}</span>
        <span className="mt-1 block text-[0.84rem] font-semibold leading-tight text-charcoal">{label}</span>
        {hint && <span className="mt-0.5 block text-[0.76rem] leading-snug text-slate">{hint}</span>}
      </span>
    </div>
  );
}

/** Dark indigo panel with a soft mint glow and grid: the "live system" look. */
export function GlowPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`glow-panel relative min-w-0 overflow-hidden rounded-[1.5rem] p-5 text-white md:p-6 ${className}`}>{children}</div>;
}

/** White card with a kicker, a title and an accent stripe. */
export function Panel({ kicker, title, aside, children, className = "", accent = "indigo" }: { kicker?: string; title?: string; aside?: ReactNode; children: ReactNode; className?: string; accent?: "indigo" | "mint" | "orange" | "watch" | "forest" }) {
  const stripe = { indigo: "bg-indigo", mint: "bg-mint", orange: "bg-orange", watch: "bg-watch", forest: "bg-forest" }[accent];
  return (
    <section className={`relative min-w-0 overflow-hidden rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6 ${className}`}>
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${stripe}`} />
      {(kicker || title || aside) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {kicker && <p className="text-[0.72rem] font-bold uppercase tracking-[0.1em] text-slate">{kicker}</p>}
            {title && <h2 className="mt-0.5 font-display text-[1.35rem] leading-tight text-charcoal">{title}</h2>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

/** Small line icons for stat chips. */
export const Icon = {
  pulse: <path d="M3 12h4l2-6 4 12 2-6h6" />,
  people: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .8 3 2.9 3 6" />,
  bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4" />,
  antenna: <path d="M12 12v9M8.5 8.5a5 5 0 0 1 7 0M5.6 5.6a9 9 0 0 1 12.8 0M12 12a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />,
  message: <path d="M4 5h16v11H8l-4 4V5Z" />,
  shield: <path d="M12 3 4 6v6c0 4.5 3.4 8.2 8 9 4.6-.8 8-4.5 8-9V6l-8-3Zm-3 9 2 2 4-4" />,
  building: <path d="M4 21V5l8-2v18M12 8h8v13M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01M3 21h18" />,
  log: <path d="M6 3h9l4 4v14H6V3Zm9 0v4h4M9 12h7M9 16h7" />,
  check: <path d="m5 12 4 4 10-10" />,
};

export function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** A section that starts folded, so pages stay short and clear for a newcomer. */
export function Fold({ title, count, hint, open, children }: { title: string; count?: number; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 md:px-6">
        <span className="min-w-0">
          <span className="font-display text-[1.3rem] text-charcoal">
            {title}
            {count != null && <span className="ml-2 align-middle font-sans text-[0.85rem] font-semibold text-slate">{count}</span>}
          </span>
          {hint && <span className="block text-[0.86rem] text-slate">{hint}</span>}
        </span>
        <span aria-hidden="true" className="text-2xl text-slate transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="border-t border-mist/60 px-5 pb-5 pt-4 md:px-6">{children}</div>
    </details>
  );
}
