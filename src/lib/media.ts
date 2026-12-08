"use client";

/**
 * FR-ING-07 / FR-OFF-04: photo and voice note helpers. Photos are shrunk on the
 * phone to 200 KB or less; voice notes are limited to 60 seconds at a low bitrate.
 */
export const PHOTO_MAX_BYTES = 200_000;
export const VOICE_MAX_S = 60;

export type MediaKind = "photo" | "voice";
export type PendingMedia = {
  id: string;
  kind: MediaKind;
  blob: Blob;
  mime: string;
  bytes: number;
  durationS: number | null;
  state: "waiting" | "sent" | "failed";
  error?: string;
};

/** Resize and re-encode until the JPEG fits in 200 KB. */
export async function compressPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  let side = 1280;
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.72, 0.6, 0.5, 0.4]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
      if (blob && blob.size <= PHOTO_MAX_BYTES) {
        bitmap.close();
        return blob;
      }
    }
    side = Math.round(side * 0.75);
  }
  bitmap.close();
  throw new Error("This photo could not be made small enough. Try another one.");
}

/** The best low-bitrate audio format this browser can record. */
export function voiceMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"]) if (MediaRecorder.isTypeSupported(m)) return m;
  return null;
}
