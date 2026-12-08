"use client";

import { useActionState, useEffect, useState } from "react";
import { saveStaffPhone, sendSelfTest, sendStaffAlert } from "@/app/portal/staff-actions";
import { Field, Message } from "./forms";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function keyBytes(base64: string) {
  const s = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac/i.test(ua) ? "Mac" : "Device";
  const app = window.matchMedia("(display-mode: standalone)").matches ? "AFKO app" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "browser";
  return `${os} · ${app}`;
}

type DeviceState = { kind: "checking" } | { kind: "unsupported"; why: string } | { kind: "off" } | { kind: "working" } | { kind: "on" } | { kind: "error"; message: string };

/** Turns staff alerts on for this phone or computer (works with the app closed). */
export function StaffDevice({ registered }: { registered: string[] }) {
  const [state, setState] = useState<DeviceState>({ kind: "checking" });
  const [test, testAction, testing] = useActionState(sendSelfTest, undefined);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        const ios = /iPhone|iPad/i.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;
        return (
          !cancelled &&
          setState({
            kind: "unsupported",
            why: ios
              ? "On iPhone, install AFKO first (Share, then Add to Home Screen), open it from the home screen, and turn alerts on there."
              : "This browser cannot show AFKO notifications. Add a backup phone below to get alerts by SMS.",
          })
        );
      }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (!cancelled) setState(sub && registered.includes(sub.endpoint) && Notification.permission === "granted" ? { kind: "on" } : { kind: "off" });
    })().catch(() => !cancelled && setState({ kind: "off" }));
    return () => {
      cancelled = true;
    };
  }, [registered]);

  const turnOn = async () => {
    setState({ kind: "working" });
    try {
      if ((await Notification.requestPermission()) !== "granted")
        return setState({ kind: "error", message: "Notifications are blocked for this site. Allow them in the browser or phone settings, then try again." });
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) }));
      const res = await fetch("/api/staff-push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON(), label: deviceLabel() }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not turn alerts on.");
      setState({ kind: "on" });
    } catch (e) {
      setState({ kind: "error", message: (e as Error).message || "Could not turn alerts on. Check your connection." });
    }
  };

  const turnOff = async () => {
    setState({ kind: "working" });
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    // only this member's link to the device is removed; public quarter alerts on the same phone keep working
    if (sub) await fetch("/api/staff-push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON() }) }).catch(() => {});
    setState({ kind: "off" });
  };

  return (
    <div>
      {state.kind === "on" ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 rounded-full bg-mint px-3 py-1.5 text-[0.85rem] font-bold text-forest">
            <span aria-hidden="true" className="size-2 rounded-full bg-forest" />
            On for this device
          </span>
          <form action={testAction}>
            <button type="submit" disabled={testing} className="btn btn-dark !min-h-10 !px-4 text-sm">
              {testing ? "Sending…" : "Send me a test"}
            </button>
          </form>
          <button type="button" onClick={turnOff} className="text-sm font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
            Turn off
          </button>
        </div>
      ) : state.kind === "unsupported" ? (
        <p className="text-[0.9rem] text-slate">{state.why}</p>
      ) : (
        <button type="button" onClick={turnOn} disabled={state.kind === "working" || state.kind === "checking"} className="btn btn-primary !min-h-11">
          {state.kind === "working" ? "Turning on…" : "Turn on alerts on this device"}
        </button>
      )}
      {state.kind === "error" && (
        <p role="alert" className="mt-3 rounded-xl bg-error/8 px-4 py-2.5 text-sm font-medium text-error">
          {state.message}
        </p>
      )}
      <Message state={test} />
    </div>
  );
}

export function StaffPhoneForm({ masked }: { masked: string | null }) {
  const [state, action, pending] = useActionState(saveStaffPhone, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="Backup phone for SMS" hint={masked ? `Saved: ${masked}. Leave empty and save to remove it.` : "Used only when none of your devices can be reached. Stored encrypted."}>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+237 6XX XXX XXX" className="field-input !pl-4" />
      </Field>
      <div>
        <button type="submit" disabled={pending} className="btn btn-dark !min-h-11">
          {pending ? "Saving…" : "Save phone"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export type StaffPerson = { id: string; name: string; roles: string; devices: number; phone: boolean };
export type StaffGroup = { org: string; people: StaffPerson[] };

export function SendStaffAlertForm({
  groups,
  events,
  defaults,
}: {
  groups: StaffGroup[];
  events: { id: string; label: string }[];
  defaults: { kind: string; eventId: string; body: string };
}) {
  const [state, action, pending] = useActionState(sendStaffAlert, undefined);
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <form action={action} className="grid gap-5">
      <fieldset>
        <legend className="mb-2 text-[0.85rem] font-semibold text-charcoal">Send to</legend>
        <div className="grid gap-4">
          {groups.map((g) => (
            <div key={g.org} className="rounded-2xl border border-mist/60 p-3">
              <div className="mb-2 flex items-center justify-between gap-2 px-1">
                <span className="text-[0.8rem] font-bold uppercase tracking-[0.08em] text-slate">{g.org}</span>
                <button
                  type="button"
                  onClick={() => {
                    const ids = g.people.map((x) => x.id);
                    const all = ids.every((id) => picked.includes(id));
                    setPicked((p) => (all ? p.filter((x) => !ids.includes(x)) : [...new Set([...p, ...ids])]));
                  }}
                  className="text-[0.8rem] font-semibold text-indigo underline underline-offset-2"
                >
                  {g.people.every((x) => picked.includes(x.id)) ? "Clear" : "Select all"}
                </button>
              </div>
              <ul className="grid gap-1.5">
                {g.people.map((x) => (
                  <li key={x.id}>
                    <label className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${picked.includes(x.id) ? "bg-indigo text-white" : "bg-paper hover:bg-mist/30"}`}>
                      <input type="checkbox" name="recipient" value={x.id} checked={picked.includes(x.id)} onChange={() => toggle(x.id)} className="size-4 accent-[#a0ff9f]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.92rem] font-semibold">{x.name}</span>
                        <span className={`block truncate text-[0.78rem] ${picked.includes(x.id) ? "text-mist" : "text-slate"}`}>{x.roles}</span>
                      </span>
                      <span className="flex shrink-0 gap-1.5 text-[0.72rem] font-semibold">
                        <span className={`rounded-full px-2 py-0.5 ${x.devices ? "bg-mint text-forest" : "bg-white/70 text-slate"}`} title="Devices with staff alerts on">
                          {x.devices ? `${x.devices} device${x.devices === 1 ? "" : "s"}` : "no device"}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 ${x.phone ? "bg-orange/20 text-[#93410a]" : "bg-white/70 text-slate"}`} title="Backup phone for SMS">
                          {x.phone ? "SMS" : "no SMS"}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What is it about?">
          <select name="kind" defaultValue={defaults.kind} className="field-input !pl-4">
            <option value="situation">Situation noticed</option>
            <option value="drone">Drone survey request</option>
            <option value="alert">Alert follow-up</option>
            <option value="test">Test message</option>
          </select>
        </Field>
        <Field label="Related event (optional)">
          <select name="eventId" defaultValue={defaults.eventId} className="field-input !pl-4">
            <option value="">None</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Why are you sending this?" hint="Shown in the notification. Be specific: what, where, what you ask them to do.">
        <textarea name="body" required minLength={5} maxLength={400} rows={3} defaultValue={defaults.body} className="field-input min-h-[96px] resize-y !pl-4" />
      </Field>
      <label className="flex items-center gap-2.5 text-[0.9rem] text-charcoal">
        <input type="checkbox" name="alsoSms" className="size-4 accent-[#222a5e]" />
        Also send by SMS to their backup phone (always used when no device can be reached)
      </label>
      <div>
        <button type="submit" disabled={pending || !picked.length} className="btn btn-dark !min-h-12">
          {pending ? "Sending…" : picked.length ? `Send to ${picked.length} ${picked.length === 1 ? "person" : "people"}` : "Choose who to alert"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}
