import type { ReportPayload } from "./report-schema";

export const RELAY_BUNDLE_VERSION = 1 as const;
export const RELAY_MAX_REPORTS = 100;
export const RELAY_MAX_FILE_BYTES = 900_000;

export type RelayBundleContent = {
  version: typeof RELAY_BUNDLE_VERSION;
  deviceId: string;
  exportedAt: string;
  reports: ReportPayload[];
};

export type RelayBundle = RelayBundleContent & { sha256: string };

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new Error("Relay bundle contains an unsupported value.");
    return encoded;
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

export async function createRelayBundle(
  deviceId: string,
  reports: ReportPayload[],
  exportedAt = new Date().toISOString(),
): Promise<RelayBundle> {
  const content: RelayBundleContent = { version: RELAY_BUNDLE_VERSION, deviceId, exportedAt, reports };
  const bytes = new TextEncoder().encode(canonicalJson(content));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { ...content, sha256 };
}
