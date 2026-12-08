"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLowPower } from "@/hooks/use-low-power";
import { getCurrentLocation } from "@/lib/location/geolocation";
import type { PendingMedia } from "@/lib/media";
import { nearestQuarter, QUARTER_BY_ID, QUARTERS } from "@/lib/map/quarters";
import { getDeviceId, putItem, syncOutbox } from "@/lib/outbox";
import type { LocationMethod, ReportPayload } from "@/lib/report-schema";
import {
  mmiFromAnswers,
  REPORT_TYPES,
  SHAKING_QUESTIONS,
  SIGN_OPTIONS,
  SOUND_OPTIONS,
  WHEN_OPTIONS,
  type ReportType,
} from "@/lib/reports";
import { MediaPicker } from "./media-picker";
import { Outbox } from "./outbox-list";

const LocationPickerMap = dynamic(() => import("@/components/map/location-picker-map"), {
  ssr: false,
  loading: () => <div className="grid size-full place-items-center bg-paper text-slate">Loading map…</div>,
});

type Loc = { method: LocationMethod; lat: number | null; lon: number | null; accuracyM: number | null; quarterId: string | null };
const NO_LOCATION: Loc = { method: "unknown", lat: null, lon: null, accuracyM: null, quarterId: null };

const TYPE_ICONS: Record<ReportType, ReactNode> = {
  shaking: <path d="M3 12h3l2-5 3 10 3-12 2 7h5" />,
  gas: <path d="M8 18c-2.5 0-4-1.8-4-3.8 0-2 1.6-3.4 3.5-3.4.3-2.6 2.4-4.3 4.8-4.3 2.7 0 4.7 2 4.9 4.5 1.9.2 3.3 1.6 3.3 3.4 0 2-1.6 3.6-3.8 3.6H8Z" />,
  ash: <path d="M4 20h16M6 16l2-5 2 3 2-7 2 5 2-2 2 6M9 5h.01M13 3h.01M16 6h.01" />,
  rockfall: <path d="M3 20h18L13 8l-3 4-2-2-5 10Zm12-14 2-2m1 4 2-1" />,
  other: <path d="M12 17h.01M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" />,
};

export function ReportForm() {
  const [type, setType] = useState<ReportType | null>(null);
  const [answers, setAnswers] = useState<{ felt?: number; objects?: number; standing?: number }>({});
  const [when, setWhen] = useState(0);
  const [loc, setLoc] = useState<Loc>(NO_LOCATION);
  const [sounds, setSounds] = useState<string[]>([]);
  const [signs, setSigns] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [media, setMedia] = useState<PendingMedia[]>([]);
  const lowPower = useLowPower();
  const [moreOpen, setMoreOpen] = useState(false);
  const [askPermission, setAskPermission] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const typeRef = useRef<HTMLDivElement>(null);
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  // send anything left from earlier visits, and again when the connection returns;
  // on a low battery, check every 2 minutes instead of every 30 seconds (FR-OFF-08)
  useEffect(() => {
    syncOutbox();
    const retry = () => syncOutbox();
    window.addEventListener("online", retry);
    const t = window.setInterval(retry, lowPower ? 120_000 : 30_000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(t);
    };
  }, [lowPower]);

  const useGps = async () => {
    setAskPermission(false);
    setLocating(true);
    setLocError("");
    try {
      const l = await getCurrentLocation();
      setLoc({ method: "gps", lat: l.latitude, lon: l.longitude, accuracyM: l.accuracyMeters, quarterId: null });
    } catch (e) {
      setLocError(e instanceof Error ? e.message : "Could not get your location.");
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    if (!type) {
      setError("Choose what happened.");
      typeRef.current?.querySelector("button")?.focus();
      return;
    }
    setError("");
    const payload: ReportPayload = {
      id: crypto.randomUUID(),
      deviceId: getDeviceId(),
      createdAt: new Date().toISOString(),
      type,
      answers: type === "shaking" ? answers : {},
      mmi: type === "shaking" ? Math.round(mmiFromAnswers(answers) * 10) / 10 : null,
      minutesAgo: when,
      sounds,
      signs,
      note: note.trim(),
      location: loc,
    };
    await putItem({ payload, state: "saved", attempts: 0, updatedAt: payload.createdAt, media: media.length ? media : undefined });
    setSubmitted(payload.id);
    // reset for the next report
    setType(null);
    setAnswers({});
    setWhen(0);
    setLoc(NO_LOCATION);
    setSounds([]);
    setSigns([]);
    setNote("");
    setMedia([]);
    setMoreOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    syncOutbox();
  };

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const locSummary =
    loc.method === "gps"
      ? `Your location (±${Math.round(loc.accuracyM ?? 0)} m), near ${nearestQuarter(loc.lat!, loc.lon!).name}`
      : loc.method === "pin"
        ? `Place on the map, near ${nearestQuarter(loc.lat!, loc.lon!).name}`
        : loc.method === "quarter" && loc.quarterId
          ? `${QUARTER_BY_ID[loc.quarterId].name}, ${QUARTER_BY_ID[loc.quarterId].town}`
          : "Not set: the report is sent as “location unknown”.";

  return (
    <>
      {submitted && (
        <div role="status" className="mb-5 flex items-start gap-3 rounded-[1.5rem] bg-mint p-5 text-charcoal">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-charcoal text-mint">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 12 5 5 9-10" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">Thank you. Your report is saved.</p>
            <p className="text-[0.93rem] text-charcoal/80">It sends automatically, even if the network is slow. You can follow it below.</p>
          </div>
          <button type="button" onClick={() => setSubmitted(null)} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-charcoal/10">
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="rounded-[1.75rem] border border-mist/70 bg-white p-5 md:p-8"
      >
        {/* 1. What happened */}
        <Step n={1} title="What happened?">
          <div ref={typeRef} role="radiogroup" aria-label="What happened" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {REPORT_TYPES.map((t) => {
              const active = type === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setType(t.id);
                    setError("");
                  }}
                  className={`flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 text-center text-[0.88rem] font-semibold transition-colors ${
                    active ? "border-charcoal bg-charcoal text-white" : "border-mist bg-white text-charcoal hover:border-slate"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className={`size-6 ${active ? "text-mint" : "text-slate"}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {TYPE_ICONS[t.id]}
                  </svg>
                  {t.label}
                </button>
              );
            })}
          </div>
          {error && <p className="mt-2 text-sm font-medium text-error">{error}</p>}
        </Step>

        {/* 2. Shaking questions */}
        {type === "shaking" && (
          <Step n={2} title="About the shaking">
            <div className="grid gap-4">
              {SHAKING_QUESTIONS.map((q) => (
                <div key={q.id}>
                  <p className="mb-2 text-[0.95rem] font-semibold text-charcoal">{q.question}</p>
                  <div role="radiogroup" aria-label={q.question} className="segmented !w-full">
                    {q.options.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={answers[q.id] === o.value}
                        onClick={() => setAnswers((a) => ({ ...a, [q.id]: o.value }))}
                        className="segmented-item !flex-1"
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Step>
        )}

        {/* When */}
        <Step n={type === "shaking" ? 3 : 2} title="When?">
          <div role="radiogroup" aria-label="When" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {WHEN_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={when === o.value}
                onClick={() => setWhen(o.value)}
                className={`chip !min-h-11 justify-center ${when === o.value ? "chip-active" : ""}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </Step>

        {/* Where */}
        <Step n={type === "shaking" ? 4 : 3} title="Where?">
          <p className={`rounded-2xl px-4 py-3 text-[0.93rem] ${loc.method === "unknown" ? "bg-paper text-slate" : "bg-indigo/8 font-semibold text-indigo"}`}>
            {locSummary}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <button type="button" onClick={() => setAskPermission(true)} disabled={locating} className="loc-btn">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" />
              </svg>
              {locating ? "Finding you…" : "Use my location"}
            </button>
            <button type="button" onClick={() => setPicking(true)} className="loc-btn">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
              </svg>
              Pick on the map
            </button>
            <label className="loc-btn relative cursor-pointer">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h10" />
              </svg>
              <span>{loc.method === "quarter" ? "Change quarter" : "Choose my quarter"}</span>
              <select
                aria-label="Choose my quarter"
                value={loc.method === "quarter" ? loc.quarterId ?? "" : ""}
                onChange={(e) =>
                  setLoc(e.target.value ? { method: "quarter", lat: null, lon: null, accuracyM: null, quarterId: e.target.value } : NO_LOCATION)
                }
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                <option value="">Choose my quarter</option>
                {QUARTERS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name} ({q.town})
                  </option>
                ))}
              </select>
            </label>
          </div>
          {loc.method !== "unknown" && (
            <button type="button" onClick={() => setLoc(NO_LOCATION)} className="mt-2 text-sm font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
              Send without location
            </button>
          )}
          {locError && <p className="mt-2 text-sm font-medium text-error">{locError}</p>}
        </Step>

        {/* More details (optional) */}
        <div className="border-t border-mist/60 pt-5">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-[1rem] font-bold text-charcoal"
          >
            <span>
              Add details <span className="font-medium text-slate">(optional)</span>
            </span>
            <svg viewBox="0 0 20 20" className={`ml-auto size-5 text-slate transition-transform ${moreOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </button>
          {moreOpen && (
            <div className="mt-4 grid gap-4">
              <ChipGroup label="Did you hear anything?" options={SOUND_OPTIONS} value={sounds} onToggle={(v) => toggle(sounds, setSounds, v)} />
              <ChipGroup label="Did you see anything?" options={SIGN_OPTIONS} value={signs} onToggle={(v) => toggle(signs, setSigns, v)} />
              <div>
                <label htmlFor="report-note" className="mb-2 block text-[0.95rem] font-semibold text-charcoal">
                  Anything else?
                </label>
                <textarea
                  id="report-note"
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="For example: cracks in a wall, people outside, animals restless."
                  className="field-input resize-none !px-4"
                />
              </div>
              <MediaPicker value={media} onChange={setMedia} />
            </div>
          )}
        </div>

        <div className="sticky bottom-3 z-10 mt-6 md:static">
          <button type="submit" disabled={!hydrated} className="btn btn-dark w-full !min-h-14 text-[1.02rem] shadow-[0_12px_28px_-14px_rgb(30_30_30/0.7)] md:shadow-none">
            Send report
            <svg viewBox="0 0 20 20" className="btn-arrow size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 10h12m-5-5 5 5-5 5" />
            </svg>
          </button>
        </div>
        <p className="mt-2 text-center text-[0.82rem] text-slate">No account needed. Your name is never asked for or shown.</p>
        {lowPower && <p className="mt-1 text-center text-[0.82rem] font-semibold text-slate">Battery saver: reports are checked every 2 minutes.</p>}
      </form>

      <Outbox highlightId={submitted} />

      {/* AFKO's own permission prompt, shown before the browser asks */}
      {askPermission && (
        <Dialog onClose={() => setAskPermission(false)} labelledBy="perm-title">
          <span className="grid size-12 place-items-center rounded-full bg-indigo text-mint">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
            </svg>
          </span>
          <h2 id="perm-title" className="mt-4 font-display text-[1.6rem] leading-tight text-charcoal">
            Share your location?
          </h2>
          <p className="mt-2 text-[0.98rem] leading-relaxed text-slate">
            AFKO uses your location only to place this report on the monitoring map and improve local hazard awareness.
          </p>
          <ul className="mt-3 grid gap-1 text-[0.9rem] text-slate">
            <li>· The public map shows neighbourhood totals only.</li>
            <li>· Your exact location is seen only by approved organisations.</li>
            <li>· It is read once, not tracked.</li>
          </ul>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => setAskPermission(false)} className="btn border border-mist text-charcoal hover:border-slate">
              Not now
            </button>
            <button type="button" onClick={useGps} className="btn btn-dark">
              Allow location
            </button>
          </div>
        </Dialog>
      )}

      {picking && (
        <div role="dialog" aria-modal="true" aria-label="Pick the place on the map" className="fixed inset-0 z-[70] bg-paper">
          <LocationPickerMap
            start={loc.lat != null && loc.lon != null ? { lat: loc.lat, lon: loc.lon } : null}
            onCancel={() => setPicking(false)}
            onPick={(lat, lon) => {
              setLoc({ method: "pin", lat, lon, accuracyM: null, quarterId: null });
              setPicking(false);
            }}
          />
        </div>
      )}
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <fieldset className="mb-6">
      <legend className="mb-3 flex items-center gap-2.5 text-[1.05rem] font-bold text-charcoal">
        <span className="grid size-7 place-items-center rounded-full bg-paper text-[0.8rem] tabular-nums text-slate">{n}</span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

function ChipGroup({ label, options, value, onToggle }: { label: string; options: readonly string[]; value: string[]; onToggle: (v: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-[0.95rem] font-semibold text-charcoal">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value.includes(o)} onClick={() => onToggle(o)} className={`chip ${value.includes(o) ? "chip-active" : ""}`}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function Dialog({ children, onClose, labelledBy }: { children: ReactNode; onClose: () => void; labelledBy: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-end bg-charcoal/60 p-3 backdrop-blur-sm sm:place-items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="w-full max-w-md rounded-[1.75rem] bg-white p-6 md:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
