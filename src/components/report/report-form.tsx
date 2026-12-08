"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLowPower } from "@/hooks/use-low-power";
import { getCurrentLocation } from "@/lib/location/geolocation";
import type { PendingMedia } from "@/lib/media";
import { nearestQuarter, QUARTER_BY_ID, QUARTERS } from "@/lib/map/quarters";
import { getDeviceId, putItem, syncOutbox } from "@/lib/outbox";
import { warmForOffline } from "@/lib/offline-warm";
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
import { reportTypeWord, SHAKING_COPY, signWord, soundWord, whenWord } from "@/lib/i18n/words";
import { useCopy, useLang } from "@/lib/i18n/client";
import { MediaPicker } from "./media-picker";
import { Outbox } from "./outbox-list";

const loadPicker = () => import("@/components/map/location-picker-map");
const LocationPickerMap = dynamic(loadPicker, {
  ssr: false,
  loading: () => <MapLoading />,
});

function MapLoading() {
  return <div className="grid size-full place-items-center bg-paper text-slate">{useCopy({ en: "Loading map…", fr: "Chargement de la carte…" })}</div>;
}

const COPY = {
  en: {
    noLocation: "Could not get your location.",
    chooseType: "Choose what happened.",
    yourLocation: (acc: number, near: string) => `Your location (±${acc} m), near ${near}`,
    pinPlace: (near: string) => `Place on the map, near ${near}`,
    unknown: "Not set: the report is sent as “location unknown”.",
    thanks: "Thank you. Your report is saved.",
    thanksSub: "It sends automatically, even if the network is slow. You can follow it below.",
    close: "Close",
    whatHappened: "What happened?",
    whatHappenedGroup: "What happened",
    aboutShaking: "About the shaking",
    when: "When?",
    whenGroup: "When",
    where: "Where?",
    finding: "Finding you…",
    useLocation: "Use my location",
    pickMap: "Pick on the map",
    changeQuarter: "Change quarter",
    chooseQuarter: "Choose my quarter",
    noLoc: "Send without location",
    addDetails: "Add details",
    optional: "(optional)",
    heard: "Did you hear anything?",
    saw: "Did you see anything?",
    anything: "Anything else?",
    notePlaceholder: "For example: cracks in a wall, people outside, animals restless.",
    send: "Send report",
    noAccount: "No account needed. Your name is never asked for or shown.",
    battery: "Battery saver: reports are checked every 2 minutes.",
    shareTitle: "Share your location?",
    shareBody: "AFKO uses your location only to place this report on the monitoring map and improve local hazard awareness.",
    share1: "The public map shows neighbourhood totals only.",
    share2: "Your exact location is seen only by approved organisations.",
    share3: "It is read once, not tracked.",
    notNow: "Not now",
    allow: "Allow location",
    pickDialog: "Pick the place on the map",
  },
  fr: {
    noLocation: "Impossible d’obtenir votre position.",
    chooseType: "Choisissez ce qui s’est passé.",
    yourLocation: (acc: number, near: string) => `Votre position (±${acc} m), près de ${near}`,
    pinPlace: (near: string) => `Point sur la carte, près de ${near}`,
    unknown: "Non indiqué : le signalement part comme « lieu inconnu ».",
    thanks: "Merci. Votre signalement est enregistré.",
    thanksSub: "Il part tout seul, même si le réseau est lent. Vous pouvez le suivre ci-dessous.",
    close: "Fermer",
    whatHappened: "Que s’est-il passé ?",
    whatHappenedGroup: "Que s’est-il passé",
    aboutShaking: "À propos de la secousse",
    when: "Quand ?",
    whenGroup: "Quand",
    where: "Où ?",
    finding: "Recherche de votre position…",
    useLocation: "Utiliser ma position",
    pickMap: "Choisir sur la carte",
    changeQuarter: "Changer de quartier",
    chooseQuarter: "Choisir mon quartier",
    noLoc: "Envoyer sans lieu",
    addDetails: "Ajouter des détails",
    optional: "(facultatif)",
    heard: "Avez-vous entendu quelque chose ?",
    saw: "Avez-vous vu quelque chose ?",
    anything: "Autre chose ?",
    notePlaceholder: "Par exemple : fissures dans un mur, gens dehors, animaux agités.",
    send: "Envoyer le signalement",
    noAccount: "Aucun compte nécessaire. Votre nom n’est jamais demandé ni affiché.",
    battery: "Économie de batterie : les signalements sont vérifiés toutes les 2 minutes.",
    shareTitle: "Partager votre position ?",
    shareBody: "AFKO utilise votre position uniquement pour placer ce signalement sur la carte de surveillance et mieux connaître les risques locaux.",
    share1: "La carte publique ne montre que les totaux par quartier.",
    share2: "Votre position exacte n’est vue que par les organisations autorisées.",
    share3: "Elle est lue une fois, sans suivi.",
    notNow: "Plus tard",
    allow: "Autoriser",
    pickDialog: "Choisir le lieu sur la carte",
  },
};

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
  const { lang } = useLang();
  const t = COPY[lang];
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

  // the map picker opens on a tap: load it now so it also opens with no connection
  useEffect(() => warmForOffline(loadPicker), []);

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
      setLocError(e instanceof Error ? locationMessage(e.message, lang) : t.noLocation);
    } finally {
      setLocating(false);
    }
  };

  const submit = async () => {
    if (!type) {
      setError(t.chooseType);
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
      ? t.yourLocation(Math.round(loc.accuracyM ?? 0), nearestQuarter(loc.lat!, loc.lon!).name)
      : loc.method === "pin"
        ? t.pinPlace(nearestQuarter(loc.lat!, loc.lon!).name)
        : loc.method === "quarter" && loc.quarterId
          ? `${QUARTER_BY_ID[loc.quarterId].name}, ${QUARTER_BY_ID[loc.quarterId].town}`
          : t.unknown;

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
            <p className="font-bold">{t.thanks}</p>
            <p className="text-[0.93rem] text-charcoal/80">{t.thanksSub}</p>
          </div>
          <button type="button" onClick={() => setSubmitted(null)} aria-label={t.close} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-charcoal/10">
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
        <Step n={1} title={t.whatHappened}>
          <div ref={typeRef} role="radiogroup" aria-label={t.whatHappenedGroup} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {REPORT_TYPES.map((rt) => {
              const active = type === rt.id;
              return (
                <button
                  key={rt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setType(rt.id);
                    setError("");
                  }}
                  className={`flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 text-center text-[0.88rem] font-semibold transition-colors ${
                    active ? "border-charcoal bg-charcoal text-white" : "border-mist bg-white text-charcoal hover:border-slate"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className={`size-6 ${active ? "text-mint" : "text-slate"}`} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {TYPE_ICONS[rt.id]}
                  </svg>
                  {reportTypeWord(rt.id, lang)}
                </button>
              );
            })}
          </div>
          {error && <p className="mt-2 text-sm font-medium text-error">{error}</p>}
        </Step>

        {/* 2. Shaking questions */}
        {type === "shaking" && (
          <Step n={2} title={t.aboutShaking}>
            <div className="grid gap-4">
              {SHAKING_QUESTIONS.map((q, qi) => (
                <div key={q.id}>
                  <p className="mb-2 text-[0.95rem] font-semibold text-charcoal">{SHAKING_COPY[lang][qi].question}</p>
                  <div role="radiogroup" aria-label={SHAKING_COPY[lang][qi].question} className="segmented !w-full">
                    {q.options.map((o, oi) => (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={answers[q.id] === o.value}
                        onClick={() => setAnswers((a) => ({ ...a, [q.id]: o.value }))}
                        className="segmented-item !flex-1"
                      >
                        {SHAKING_COPY[lang][qi].options[oi] ?? o.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Step>
        )}

        {/* When */}
        <Step n={type === "shaking" ? 3 : 2} title={t.when}>
          <div role="radiogroup" aria-label={t.whenGroup} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {WHEN_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={when === o.value}
                onClick={() => setWhen(o.value)}
                className={`chip !min-h-11 justify-center ${when === o.value ? "chip-active" : ""}`}
              >
                {whenWord(o.value, lang)}
              </button>
            ))}
          </div>
        </Step>

        {/* Where */}
        <Step n={type === "shaking" ? 4 : 3} title={t.where}>
          <p className={`rounded-2xl px-4 py-3 text-[0.93rem] ${loc.method === "unknown" ? "bg-paper text-slate" : "bg-indigo/8 font-semibold text-indigo"}`}>
            {locSummary}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <button type="button" onClick={() => setAskPermission(true)} disabled={locating} className="loc-btn">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" />
              </svg>
              {locating ? t.finding : t.useLocation}
            </button>
            <button type="button" onClick={() => setPicking(true)} className="loc-btn">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />
              </svg>
              {t.pickMap}
            </button>
            <label className="loc-btn relative cursor-pointer">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h10" />
              </svg>
              <span>{loc.method === "quarter" ? t.changeQuarter : t.chooseQuarter}</span>
              <select
                aria-label={t.chooseQuarter}
                value={loc.method === "quarter" ? loc.quarterId ?? "" : ""}
                onChange={(e) =>
                  setLoc(e.target.value ? { method: "quarter", lat: null, lon: null, accuracyM: null, quarterId: e.target.value } : NO_LOCATION)
                }
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                <option value="">{t.chooseQuarter}</option>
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
              {t.noLoc}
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
              {t.addDetails} <span className="font-medium text-slate">{t.optional}</span>
            </span>
            <svg viewBox="0 0 20 20" className={`ml-auto size-5 text-slate transition-transform ${moreOpen ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 8 5 5 5-5" />
            </svg>
          </button>
          {moreOpen && (
            <div className="mt-4 grid gap-4">
              <ChipGroup label={t.heard} options={SOUND_OPTIONS} word={(o) => soundWord(o, lang)} value={sounds} onToggle={(v) => toggle(sounds, setSounds, v)} />
              <ChipGroup label={t.saw} options={SIGN_OPTIONS} word={(o) => signWord(o, lang)} value={signs} onToggle={(v) => toggle(signs, setSigns, v)} />
              <div>
                <label htmlFor="report-note" className="mb-2 block text-[0.95rem] font-semibold text-charcoal">
                  {t.anything}
                </label>
                <textarea
                  id="report-note"
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t.notePlaceholder}
                  className="field-input resize-none !px-4"
                />
              </div>
              <MediaPicker value={media} onChange={setMedia} />
            </div>
          )}
        </div>

        <div className="sticky bottom-3 z-10 mt-6 md:static">
          <button type="submit" disabled={!hydrated} className="btn btn-dark w-full !min-h-14 text-[1.02rem] shadow-[0_12px_28px_-14px_rgb(30_30_30/0.7)] md:shadow-none">
            {t.send}
            <svg viewBox="0 0 20 20" className="btn-arrow size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 10h12m-5-5 5 5-5 5" />
            </svg>
          </button>
        </div>
        <p className="mt-2 text-center text-[0.82rem] text-slate">{t.noAccount}</p>
        {lowPower && <p className="mt-1 text-center text-[0.82rem] font-semibold text-slate">{t.battery}</p>}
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
            {t.shareTitle}
          </h2>
          <p className="mt-2 text-[0.98rem] leading-relaxed text-slate">{t.shareBody}</p>
          <ul className="mt-3 grid gap-1 text-[0.9rem] text-slate">
            <li>· {t.share1}</li>
            <li>· {t.share2}</li>
            <li>· {t.share3}</li>
          </ul>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => setAskPermission(false)} className="btn border border-mist text-charcoal hover:border-slate">
              {t.notNow}
            </button>
            <button type="button" onClick={useGps} className="btn btn-dark">
              {t.allow}
            </button>
          </div>
        </Dialog>
      )}

      {picking && (
        <div role="dialog" aria-modal="true" aria-label={t.pickDialog} className="fixed inset-0 z-[70] bg-paper">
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

function ChipGroup({ label, options, word, value, onToggle }: { label: string; options: readonly string[]; word: (o: string) => string; value: string[]; onToggle: (v: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-[0.95rem] font-semibold text-charcoal">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value.includes(o)} onClick={() => onToggle(o)} className={`chip ${value.includes(o) ? "chip-active" : ""}`}>
            {word(o)}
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

/** Location errors (lib/location/geolocation) in the visitor's language. */
function locationMessage(message: string, lang: "en" | "fr") {
  if (lang === "en") return message;
  if (/refused/.test(message)) return "Accès à la position refusé. Vous pouvez choisir le lieu sur la carte ou votre quartier.";
  if (/could not find/.test(message)) return "Votre téléphone n’a pas trouvé votre position. Réessayez dehors, ou choisissez votre quartier.";
  if (/too long/.test(message)) return "La recherche de position a pris trop de temps. Réessayez dehors, ciel dégagé, ou placez le point sur la carte, ou choisissez votre quartier.";
  if (/not supported/.test(message)) return "La localisation n’est pas disponible sur cet appareil.";
  return message;
}
