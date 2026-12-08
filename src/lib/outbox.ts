"use client";

/**
 * Report outbox in IndexedDB (FR-OFF-02, FR-OFF-03, NFR-RES-01).
 * Every report is saved on the phone first; it stays until the server
 * confirms it, and resending is safe because the server de-duplicates by ID.
 */
import type { ReportPayload } from "./report-schema";

export type OutboxState = "saved" | "waiting" | "sending" | "sent" | "failed" | "duplicate";

export const STATE_LABEL: Record<OutboxState, string> = {
  saved: "Saved on phone",
  waiting: "Waiting to send",
  sending: "Sending…",
  sent: "Sent",
  failed: "Could not send",
  duplicate: "Already received",
};

export type OutboxItem = { payload: ReportPayload; state: OutboxState; attempts: number; updatedAt: string; error?: string };

const DB = "afko";
const STORE = "outbox";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "payload.id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req.result);
    t.onerror = () => reject(t.error);
  });
}

export async function listOutbox(): Promise<OutboxItem[]> {
  const all = await tx<OutboxItem[]>("readonly", (s) => s.getAll() as IDBRequest<OutboxItem[]>);
  return all.sort((a, b) => b.payload.createdAt.localeCompare(a.payload.createdAt));
}

export async function putItem(item: OutboxItem) {
  await tx("readwrite", (s) => s.put(item));
  notify();
}

export async function removeItem(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  notify();
}

/** Anonymous device ID, kept on the phone only (FR-FIL-01/02). */
export function getDeviceId() {
  let id = localStorage.getItem("afko-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("afko-device-id", id);
  }
  return id;
}

const listeners = new Set<() => void>();
export function onOutboxChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function notify() {
  listeners.forEach((fn) => fn());
}

let syncing = false;

/** Sends every unsent report. Safe to call often (on submit, on "online", on load). */
export async function syncOutbox() {
  if (syncing) return;
  syncing = true;
  try {
    const items = await listOutbox();
    for (const item of items) {
      if (item.state === "sent" || item.state === "duplicate") continue;
      if (!navigator.onLine) {
        if (item.state !== "waiting") await putItem({ ...item, state: "waiting", updatedAt: new Date().toISOString() });
        continue;
      }
      await putItem({ ...item, state: "sending", updatedAt: new Date().toISOString() });
      try {
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(item.payload),
        });
        const body = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
        if (res.ok) {
          await putItem({ ...item, state: body.status === "already_received" ? "duplicate" : "sent", attempts: item.attempts + 1, updatedAt: new Date().toISOString(), error: undefined });
        } else {
          await putItem({ ...item, state: "failed", attempts: item.attempts + 1, updatedAt: new Date().toISOString(), error: body.error ?? `Server error ${res.status}` });
        }
      } catch {
        // network dropped mid-send: keep it, try again later
        await putItem({ ...item, state: "waiting", attempts: item.attempts + 1, updatedAt: new Date().toISOString() });
      }
    }
  } finally {
    syncing = false;
  }
}
