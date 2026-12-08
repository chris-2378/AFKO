"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLowPower } from "@/hooks/use-low-power";
import { useLang } from "@/lib/i18n/client";
import { QUARTERS } from "@/lib/map/quarters";
import { getDeviceId } from "@/lib/outbox";
import { flushShakes as flush, readQueue, writeQueue, type Summary } from "@/lib/shake-queue";

/**
 * FR-ING-09: while this page is open and the phone lies still, the motion sensor
 * watches for ground shaking. A shake is kept only if the phone was calm before it
 * and it lasted at least a second, so a knock or a pick-up is ignored. Only a short
 * summary is sent (time, approximate place, peak, duration, confidence): never raw data.
 */
type Phase = "off" | "settling" | "listening" | "unsupported" | "denied" | "paused";

const TRIGGER = 0.15; // m/s², about intensity IV
const CALM_STD = 0.04;
const END_QUIET_MS = 2000;
const COOLDOWN_MS = 60_000;

export function ShakeSensor() {
  const [phase, setPhase] = useState<Phase>("off");
  const [quarter, setQuarter] = useState("");
  const [last, setLast] = useState<{ at: string; peak: number; duration: number; sent: boolean } | null>(null);
  const [level, setLevel] = useState(0);
  const lowPower = useLowPower();
  const fr = useLang().lang === "fr";
  const state = useRef({ window: [] as { t: number; m: number }[], calmSince: 0, episode: null as null | { start: number; last: number; peak: number; samples: number; calmBefore: boolean }, cooldownUntil: 0, prev: null as null | { x: number; y: number; z: number }, shownAt: 0 });
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    const send = () => flush().catch(() => {});
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, []);

  const record = useCallback(
    (ep: { start: number; last: number; peak: number; samples: number; calmBefore: boolean }) => {
      const duration = (ep.last - ep.start) / 1000;
      // a knock is short; a picked-up or dropped phone is short and very strong
      if (duration < 1 || ep.samples < 5 || (ep.peak > 6 && duration < 1.5)) return;
      const confidence = Math.min(0.95, (ep.calmBefore ? 0.45 : 0.15) + 0.3 * Math.min(1, duration / 5) + 0.2 * Math.min(1, ep.peak / 1));
      const s: Summary = {
        id: crypto.randomUUID(),
        device: getDeviceId(),
        at: new Date(ep.start).toISOString(),
        peak_ms2: Math.round(ep.peak * 1000) / 1000,
        duration_s: Math.round(duration * 10) / 10,
        confidence: Math.round(confidence * 100) / 100,
        quarter_id: quarter,
      };
      writeQueue([...readQueue(), s]);
      setLast({ at: s.at, peak: s.peak_ms2, duration: s.duration_s, sent: false });
      flush().then((n) => n && setLast((l) => (l ? { ...l, sent: true } : l)));
      if ("vibrate" in navigator) navigator.vibrate?.(200);
    },
    [quarter],
  );

  const onMotion = useCallback(
    (e: DeviceMotionEvent) => {
      const st = state.current;
      const now = performance.now() + performance.timeOrigin;
      let m: number;
      if (e.acceleration?.x != null) {
        m = Math.hypot(e.acceleration.x ?? 0, e.acceleration.y ?? 0, e.acceleration.z ?? 0);
      } else if (e.accelerationIncludingGravity?.x != null) {
        // no gravity-free reading: use the change between samples
        const g = e.accelerationIncludingGravity;
        const cur = { x: g.x ?? 0, y: g.y ?? 0, z: g.z ?? 0 };
        m = st.prev ? Math.hypot(cur.x - st.prev.x, cur.y - st.prev.y, cur.z - st.prev.z) : 0;
        st.prev = cur;
      } else return;

      st.window = [...st.window.filter((s) => now - s.t < 3000), { t: now, m }];
      const ms = st.window.map((s) => s.m);
      const mean = ms.reduce((a, x) => a + x, 0) / ms.length;
      const std = Math.sqrt(ms.reduce((a, x) => a + (x - mean) ** 2, 0) / ms.length);
      const calm = st.window.length > 20 && std < CALM_STD && mean < 0.1;
      if (calm && !st.calmSince) st.calmSince = now;
      if (!calm && !st.episode) st.calmSince = 0;
      const armed = st.calmSince && now - st.calmSince > 3000;
      setPhase((p) => (p === "settling" && armed ? "listening" : p));
      if (now - st.shownAt > 200) {
        st.shownAt = now;
        setLevel(m);
      }

      if (now < st.cooldownUntil) return;
      if (m >= TRIGGER) {
        if (!st.episode) st.episode = { start: now, last: now, peak: m, samples: 1, calmBefore: !!armed };
        else Object.assign(st.episode, { last: now, peak: Math.max(st.episode.peak, m), samples: st.episode.samples + 1 });
      } else if (st.episode && now - st.episode.last > END_QUIET_MS) {
        const ep = st.episode;
        st.episode = null;
        st.cooldownUntil = now + COOLDOWN_MS;
        record(ep);
      }
    },
    [record],
  );

  const stop = useCallback((next: Phase = "off") => {
    window.removeEventListener("devicemotion", onMotion);
    wake.current?.release().catch(() => {});
    wake.current = null;
    setPhase(next);
  }, [onMotion]);

  async function start() {
    if (typeof DeviceMotionEvent === "undefined") return setPhase("unsupported");
    const D = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (D.requestPermission) {
      const answer = await D.requestPermission().catch(() => "denied");
      if (answer !== "granted") return setPhase("denied");
    }
    state.current = { window: [], calmSince: 0, episode: null, cooldownUntil: 0, prev: null, shownAt: 0 };
    window.addEventListener("devicemotion", onMotion);
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    wake.current = (await nav.wakeLock?.request("screen").catch(() => null)) ?? null;
    setPhase("settling");
    // a desktop browser has the API but never sends readings
    window.setTimeout(() => {
      if (!state.current.window.length) stop("unsupported");
    }, 4000);
  }

  // FR-OFF-08: never drain a low battery
  useEffect(() => {
    if (!lowPower || (phase !== "settling" && phase !== "listening")) return;
    const t = window.setTimeout(() => stop("paused"), 0);
    return () => window.clearTimeout(t);
  }, [lowPower, phase, stop]);
  useEffect(() => () => window.removeEventListener("devicemotion", onMotion), [onMotion]);

  const on = phase === "settling" || phase === "listening";
  return (
    <section aria-labelledby="shake-title" className="mt-5 rounded-[1.75rem] border border-mist/70 bg-white p-5 md:p-7">
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${on ? "bg-charcoal text-mint" : "bg-paper text-slate"}`}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 3h8v18H8zM4 8v8M20 8v8M12 18h.01" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="shake-title" className="text-[1.05rem] font-bold text-charcoal">
            {fr ? "Capteur de secousses" : "Shaking sensor"} <span className="font-medium text-slate">{fr ? "(facultatif)" : "(optional)"}</span>
          </h2>
          <p className="mt-1 text-[0.9rem] leading-relaxed text-slate">
            {fr
              ? "Laissez cette page ouverte, téléphone posé à plat. Si le sol tremble, le téléphone envoie un court résumé (quand, à peu près où, quelle force, combien de temps) pour aider à confirmer. Aucun son, aucune vidéo ni position exacte n’est enregistré. Sans réseau, le résumé est gardé et part plus tard."
              : "Leave this page open with the phone lying flat. If the ground shakes, your phone sends a short summary (when, roughly where, how strong, how long) to help confirm it. No sound, video or exact position is recorded. With no network, the summary is kept and sent later."}
          </p>
        </div>
      </div>

      {!on && (
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]">
          <select aria-label={fr ? "Où est ce téléphone ?" : "Where is this phone?"} value={quarter} onChange={(e) => setQuarter(e.target.value)} className="field-input !pl-4">
            <option value="">{fr ? "Où est ce téléphone ? Choisissez un quartier" : "Where is this phone? Choose a quarter"}</option>
            {QUARTERS.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name} ({q.town})
              </option>
            ))}
          </select>
          <button type="button" onClick={start} disabled={!quarter || lowPower} className="btn btn-dark">
            {fr ? "Démarrer le capteur" : "Start the sensor"}
          </button>
        </div>
      )}
      {on && (
        <div className="mt-4 rounded-2xl bg-paper p-4" role="status" aria-live="polite">
          <p className="font-semibold text-charcoal">{phase === "settling" ? (fr ? "Posez le téléphone et ne le bougez plus…" : "Put the phone down and keep it still…") : fr ? "À l’écoute des secousses" : "Listening for shaking"}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-mist/60" aria-hidden="true">
            <div className="h-full rounded-full bg-charcoal transition-[width]" style={{ width: `${Math.min(100, (level / (TRIGGER * 3)) * 100)}%` }} />
          </div>
          <button type="button" onClick={() => stop()} className="mt-3 text-sm font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
            {fr ? "Arrêter le capteur" : "Stop the sensor"}
          </button>
        </div>
      )}
      {phase === "unsupported" && <p className="mt-3 text-sm text-slate">{fr ? "Cet appareil n’a pas de capteur de mouvement lisible par le navigateur. Utilisez plutôt le formulaire ci-dessus." : "This device has no motion sensor the browser can read. Use the report form above instead."}</p>}
      {phase === "denied" && <p className="mt-3 text-sm text-error">{fr ? "L’accès au mouvement a été refusé. Vous pouvez toujours signaler ce que vous avez ressenti ci-dessus." : "Motion access was not allowed. You can still report what you felt above."}</p>}
      {(phase === "paused" || (lowPower && !on)) && <p className="mt-3 text-sm font-semibold text-slate">{fr ? "Batterie sous 20 % : le capteur est coupé pour économiser l’énergie." : "Battery below 20%: the sensor is off to save power."}</p>}
      {last && (
        <p className="mt-3 text-sm text-charcoal">
          {fr
            ? `Secousse enregistrée à ${new Date(last.at).toLocaleTimeString("fr-FR", { timeStyle: "short" })} : pic ${last.peak} m/s² pendant ${last.duration} s · ${last.sent ? "envoyée" : "en attente d’envoi"}`
            : `Shaking recorded at ${new Date(last.at).toLocaleTimeString([], { timeStyle: "short" })}: peak ${last.peak} m/s² for ${last.duration} s · ${last.sent ? "sent" : "waiting to send"}`}
        </p>
      )}
    </section>
  );
}
