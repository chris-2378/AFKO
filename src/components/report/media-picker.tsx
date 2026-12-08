"use client";

import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n/client";
import { compressPhoto, PHOTO_MAX_BYTES, VOICE_MAX_S, voiceMime, type PendingMedia } from "@/lib/media";

/** FR-ING-07: up to 2 photos (≤200 KB each after shrinking) and one voice note (≤60 s). */
export function MediaPicker({ value, onChange }: { value: PendingMedia[]; onChange: (m: PendingMedia[]) => void }) {
  const fr = useLang().lang === "fr";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const photos = value.filter((m) => m.kind === "photo");
  const voice = value.find((m) => m.kind === "voice");
  const canRecord = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && !!voiceMime();

  // stop the microphone if the form goes away mid-recording
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [recording]);
  useEffect(() => {
    if (recording && seconds >= VOICE_MAX_S) recorder.current?.stop();
  }, [recording, seconds]);

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const blob = await compressPhoto(file);
      onChange([...value, { id: crypto.randomUUID(), kind: "photo", blob, mime: "image/jpeg", bytes: blob.size, durationS: null, state: "waiting" }]);
    } catch (e) {
      setError(fr ? "Impossible de lire cette photo." : e instanceof Error ? e.message : "Could not read this photo.");
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function startVoice() {
    setError("");
    const mime = voiceMime();
    if (!mime) return setError(fr ? "Les notes vocales ne sont pas prises en charge sur ce téléphone." : "Voice notes are not supported on this phone.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 24_000 });
      const chunks: Blob[] = [];
      const started = Date.now();
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: mime.split(";")[0] });
        const durationS = Math.min(VOICE_MAX_S, Math.max(1, Math.round((Date.now() - started) / 1000)));
        if (blob.size) onChange([...value.filter((m) => m.kind !== "voice"), { id: crypto.randomUUID(), kind: "voice", blob, mime: blob.type, bytes: blob.size, durationS, state: "waiting" }]);
      };
      recorder.current = rec;
      setSeconds(0);
      setRecording(true);
      rec.start(1000);
    } catch {
      setError(fr ? "Micro indisponible. Autorisez-le dans les réglages du navigateur, ou écrivez une note." : "Microphone not available. Allow it in your browser settings, or write a note instead.");
    }
  }

  return (
    <div>
      <p className="mb-2 text-[0.95rem] font-semibold text-charcoal">{fr ? "Photo ou note vocale" : "Photo or voice note"}</p>
      <div className="flex flex-wrap gap-2">
        {photos.length < 2 && (
          <label className={`chip cursor-pointer ${busy ? "opacity-60" : ""}`}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
            </svg>
            {busy ? (fr ? "Réduction de la photo…" : "Shrinking photo…") : photos.length ? (fr ? "Ajouter une autre photo" : "Add another photo") : fr ? "Ajouter une photo" : "Add a photo"}
            <input ref={fileInput} type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => addPhoto(e.target.files?.[0])} />
          </label>
        )}
        {canRecord && !voice && (
          <button type="button" onClick={recording ? () => recorder.current?.stop() : startVoice} className={`chip ${recording ? "chip-active" : ""}`} aria-pressed={recording}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {recording ? <path d="M7 7h10v10H7z" /> : <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm6-3a6 6 0 0 1-12 0m6 6v3" />}
            </svg>
            {recording ? `${fr ? "Arrêter" : "Stop"} · ${seconds}s / ${VOICE_MAX_S}s` : fr ? "Enregistrer une note vocale" : "Record a voice note"}
          </button>
        )}
      </div>
      {value.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {value.map((m) => (
            <MediaRow key={m.id} media={m} fr={fr} onRemove={() => onChange(value.filter((x) => x.id !== m.id))} />
          ))}
        </ul>
      )}
      <p className="mt-2 text-[0.8rem] text-slate">
        {fr
          ? `Envoyées après votre signalement, quand le réseau le permet. Les photos sont réduites à ${Math.round(PHOTO_MAX_BYTES / 1000)} Ko ; notes vocales jusqu’à ${VOICE_MAX_S} secondes. Seules les organisations autorisées les voient.`
          : `Sent after your report, when the network allows. Photos are shrunk to ${Math.round(PHOTO_MAX_BYTES / 1000)} KB; voice notes up to ${VOICE_MAX_S} seconds. Only approved organisations see them.`}
      </p>
      {error && <p className="mt-2 text-sm font-medium text-error">{error}</p>}
    </div>
  );
}

function MediaRow({ media, fr, onRemove }: { media: PendingMedia; fr: boolean; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  // a data URL (files are small) needs no revoking and survives a re-mount
  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => setUrl(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(media.blob);
    return () => reader.abort();
  }, [media.blob]);
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-mist/70 p-2 pr-3">
      {media.kind === "photo" ? (
        url && (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not a page image
          <img src={url} alt={fr ? "Votre photo" : "Your photo"} className="size-14 rounded-xl object-cover" />
        )
      ) : (
        url && <audio src={url} controls className="h-10 min-w-0 flex-1" />
      )}
      <span className="flex-1 text-[0.85rem] text-slate">
        {media.kind === "photo" ? "Photo" : `${fr ? "Note vocale" : "Voice note"} · ${media.durationS}s`} · {Math.round(media.bytes / 1000)} {fr ? "Ko" : "KB"}
      </span>
      <button type="button" onClick={onRemove} className="text-sm font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
        {fr ? "Retirer" : "Remove"}
      </button>
    </li>
  );
}
