"use client";

import { Ago } from "@/components/app/ago";
import { useMemo, useState, type ReactNode } from "react";
import { AskNdemi } from "@/components/ai/ndemi-chat";
import { AlertBadge } from "@/components/app/alert-status";
import { Confidence } from "@/components/app/confidence";
import { LabelBadge } from "@/components/app/rumour-label";
import { VerdictList, VerifiedMark } from "@/components/app/verdicts";
import type { FindingEvent, PublicPost } from "@/lib/data/content";
import { agoFrom, intensityWord } from "@/lib/reports";

type Props = { posts: PublicPost[]; findings: FindingEvent[]; quarters: { id: string; name: string }[]; orgFindings?: ReactNode };

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function NewsExplorer({ posts, findings, quarters, orgFindings }: Props) {
  const checks = posts.filter((p) => p.category === "Rumour check");
  const news = posts.filter((p) => p.category !== "Rumour check");
  const [q, setQ] = useState("");
  const [org, setOrg] = useState("all");
  const orgs = useMemo(() => [...new Map(news.map((p) => [p.org.id, p.org])).values()].sort((a, b) => a.shortName.localeCompare(b.shortName)), [news]);

  const shownChecks = q.trim() ? checks.filter((p) => fold(`${p.rumour ?? p.title} ${p.body} ${p.org.shortName}`).includes(fold(q.trim()))) : checks;
  const shownNews = org === "all" ? news : news.filter((p) => p.org.id === org);

  return (
    <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-14">
      {/* FR-PUB-07, -08, -09 */}
      <section id="rumours" aria-labelledby="rumours-heading" className="scroll-mt-28">
        <h2 id="rumours-heading" className="font-display text-[clamp(1.7rem,3.2vw,2.2rem)] leading-tight text-charcoal">
          Heard something? Check it here.
        </h2>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <label htmlFor="rumour-search" className="sr-only">
              Search rumour checks
            </label>
            <div className="field-wrap">
              <svg viewBox="0 0 24 24" className="field-icon" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4 4" />
              </svg>
              <input
                id="rumour-search"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search, for example: eruption, water, evacuate"
                className="field-input !bg-white"
              />
            </div>
            {shownChecks.length === 0 ? (
              <p className="mt-4 rounded-[1.5rem] border border-mist/70 bg-white p-6 text-slate">
                {checks.length ? "No rumour check matches. Send it in below and organisations will check it." : "No rumour checks yet."}
              </p>
            ) : (
              <ul className="mt-4 grid gap-3">
                {shownChecks.map((p) => (
                  <li key={p.id} className="rounded-[1.5rem] border border-mist/70 bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <p className="min-w-0 flex-1 text-[1.06rem] font-semibold leading-snug text-charcoal">&ldquo;{p.rumour ?? p.title}&rdquo;</p>
                      {p.label && <LabelBadge label={p.label} />}
                    </div>
                    <p className="mt-2 text-[0.95rem] leading-relaxed text-charcoal">{p.body}</p>
                    <p className="mt-2 text-[0.82rem] text-slate">
                      Checked by <strong className="text-charcoal">{p.org.shortName}</strong> <VerifiedMark verified={p.org.verified} /> · <Ago iso={p.publishedAt} />
                    </p>
                    <AskNdemi className="mt-3" question="Explain this rumour check simply." context={`Rumour: "${p.rumour ?? p.title}". Verdict: ${p.label ?? "none"}. Checked by ${p.org.shortName}: ${p.body}`} />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <RumourForm quarters={quarters} />
        </div>
      </section>

      {/* FR-PUB-03, -04 */}
      <section aria-labelledby="findings-heading">
        <h2 id="findings-heading" className="font-display text-[clamp(1.7rem,3.2vw,2.2rem)] leading-tight text-charcoal">
          What organisations found
        </h2>
        <p className="mt-1 text-[0.95rem] text-slate">Each organisation&apos;s charts and verdicts, then every verdict on each recent event side by side. The approved alert level is the official one.</p>
        {orgFindings && <div className="mt-4">{orgFindings}</div>}
        <h3 className="mt-8 font-display text-[1.45rem] leading-tight text-charcoal">Verdicts on each event</h3>
        {findings.length === 0 ? (
          <p className="mt-4 rounded-[1.5rem] border border-mist/70 bg-white p-6 text-slate">No events in the last 7 days.</p>
        ) : (
          <div className="mt-4 grid gap-4">
            {findings.map((e) => (
              <article key={e.id} className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                <div className="grid gap-4 md:grid-cols-[1fr_240px] md:items-start">
                  <div className="min-w-0">
                    <h3 className="font-display text-[1.35rem] leading-tight text-charcoal">{e.area ?? "Fako"}</h3>
                    <p className="mt-1 text-[0.9rem] text-slate">
                      <Ago iso={e.tStart} /> · {e.status} · {e.maxMmi != null ? `${intensityWord(e.maxMmi)} shaking` : "not felt"} · {e.reports}{" "}
                      {e.reports === 1 ? "report" : "reports"}
                    </p>
                    {e.official && (
                      <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.9rem] font-semibold text-charcoal">
                        Official level <AlertBadge level={e.official.level} /> <span className="font-normal text-slate">approved by {e.official.org}</span>
                      </p>
                    )}
                  </div>
                  <Confidence value={e.confidence} />
                </div>
                <VerdictList verdicts={e.verdicts} />
                <AskNdemi
                  className="mt-4"
                  question="Explain this event and its confidence score simply."
                  context={`Event near ${e.area ?? "Fako"}, ${agoFrom(e.tStart)}. Status: ${e.status}. Strongest shaking: ${e.maxMmi != null ? `${intensityWord(e.maxMmi)} (MMI ${e.maxMmi})` : "not felt"}. Reports: ${e.reports}. Confidence: ${e.confidence.toFixed(2)}.${e.official ? ` Official level ${e.official.level}, approved by ${e.official.org}.` : ""} Verdicts: ${e.verdicts.map((v) => `${v.org.shortName}: ${v.verdict}. ${v.summary}`).join(" | ") || "none yet"}`}
                />
              </article>
            ))}
          </div>
        )}
      </section>

      {/* FR-PUB-06 */}
      <section aria-labelledby="news-heading">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h2 id="news-heading" className="font-display text-[clamp(1.7rem,3.2vw,2.2rem)] leading-tight text-charcoal">
            News
          </h2>
          {orgs.length > 1 && (
            <div role="radiogroup" aria-label="Filter by organisation" className="segmented overflow-x-auto">
              {[{ id: "all", shortName: "All" }, ...orgs].map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={org === o.id} onClick={() => setOrg(o.id)} className="segmented-item">
                  {o.shortName}
                </button>
              ))}
            </div>
          )}
        </div>
        {shownNews.length === 0 ? (
          <p className="mt-4 rounded-[1.5rem] border border-mist/70 bg-white p-6 text-slate">No news yet.</p>
        ) : (
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {shownNews.map((p) => (
              <li key={p.id} lang={p.lang} className="flex flex-col rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                <p className="text-[0.82rem] text-slate">
                  <strong className="text-charcoal">{p.org.shortName}</strong> <VerifiedMark verified={p.org.verified} /> · {p.category} · <Ago iso={p.publishedAt} />
                </p>
                <h3 className="mt-2 text-[1.12rem] font-bold leading-snug text-charcoal">{p.title}</h3>
                <p className="mt-2 whitespace-pre-line text-[0.95rem] leading-relaxed text-charcoal">{p.body}</p>
                <AskNdemi className="mt-4 self-start" question="Explain this news to me simply. What does it mean for me?" context={`News from ${p.org.shortName} (${p.category}): ${p.title}. ${p.body}`} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function RumourForm({ quarters }: { quarters: { id: string; name: string }[] }) {
  const [state, setState] = useState<{ kind: "idle" | "sending" | "ok" | "error"; text?: string }>({ kind: "idle" });
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (!navigator.onLine) return setState({ kind: "error", text: "You are offline. Send it when you have a connection, or by SMS: RUMOUR then what you heard." });
    setState({ kind: "sending" });
    try {
      const res = await fetch("/api/rumours", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: fd.get("text"), quarterId: fd.get("quarterId") || null }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return setState({ kind: "error", text: j.error ?? "Could not send it. Please try again." });
      form.reset();
      setState({ kind: "ok", text: "Thank you. Organisations will check it, and the answer will appear on this page." });
    } catch {
      setState({ kind: "error", text: "Could not send it. Check your connection and try again." });
    }
  }
  return (
    <form onSubmit={submit} className="h-fit rounded-[1.5rem] bg-charcoal p-5 text-white md:p-6">
      <h3 className="font-display text-[1.35rem] leading-tight">Tell us what you heard</h3>
      <p className="mt-1 text-[0.9rem] text-mist">Organisations check rumours and answer them here. Do not include names or phone numbers.</p>
      <label htmlFor="rumour-text" className="mt-4 block text-[0.85rem] font-semibold">
        What did you hear?
      </label>
      <textarea id="rumour-text" name="text" rows={3} required minLength={8} maxLength={500} className="field-input mt-1.5 !pl-4" />
      <label htmlFor="rumour-quarter" className="mt-3 block text-[0.85rem] font-semibold">
        Where are you? <span className="font-normal text-mist">(optional)</span>
      </label>
      <select id="rumour-quarter" name="quarterId" className="field-input mt-1.5 !pl-4">
        <option value="">Choose a quarter</option>
        {quarters.map((q) => (
          <option key={q.id} value={q.id}>
            {q.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={state.kind === "sending"} className="btn btn-primary mt-4 w-full">
        {state.kind === "sending" ? "Sending…" : "Send to be checked"}
      </button>
      {state.text && (
        <p role={state.kind === "error" ? "alert" : "status"} className={`mt-3 rounded-xl px-4 py-2.5 text-sm ${state.kind === "error" ? "bg-error/15 text-white" : "bg-mint/15 text-mint"}`}>
          {state.text}
        </p>
      )}
      <p className="mt-3 text-[0.8rem] text-mist">By SMS: send RUMOUR then what you heard.</p>
    </form>
  );
}
