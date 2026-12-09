"use client";

import { useActionState, useState } from "react";
import { raiseAlert } from "@/app/portal/actions";

const DEFAULT_MSG = {
  yellow: "Watch: stay alert, follow official guidance and be ready to move to safety.",
  red: "Danger: move to safety now and follow instructions from Civil Protection.",
};

/** Approvers: raise an alert at once after a reliable body confirms the danger. */
export function RaiseAlertForm({ quarters }: { quarters: { id: string; name: string; town: string }[] }) {
  const [state, action, pending] = useActionState(raiseAlert, undefined);
  const [level, setLevel] = useState<"yellow" | "red">("yellow");
  const [message, setMessage] = useState(DEFAULT_MSG.yellow);
  const [all, setAll] = useState(true);
  return (
    <form action={action} className="grid gap-4" data-afko="raise-alert">
      <fieldset>
        <legend className="text-[0.9rem] font-semibold text-charcoal">Level</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(["yellow", "red"] as const).map((l) => (
            <label
              key={l}
              className={`flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-3 font-semibold ${level === l ? (l === "red" ? "border-error bg-error/8 text-error" : "border-watch-strong bg-watch/20 text-charcoal") : "border-mist text-slate"}`}
            >
              <input
                type="radio"
                name="level"
                value={l}
                checked={level === l}
                onChange={() => {
                  setLevel(l);
                  if (message === DEFAULT_MSG.yellow || message === DEFAULT_MSG.red) setMessage(DEFAULT_MSG[l]);
                }}
                className="accent-current"
              />
              {l === "red" ? "Danger" : "Watch"}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-[0.9rem] font-semibold text-charcoal">Areas</legend>
        <label className="mt-2 flex items-center gap-2 text-[0.93rem] text-charcoal">
          <input type="checkbox" name="areas" value="all" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4" />
          All of Fako
        </label>
        {!all && (
          <div className="mt-2 grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-2xl border border-mist/70 p-3 sm:grid-cols-2">
            {quarters.map((q) => (
              <label key={q.id} className="flex items-center gap-2 text-[0.9rem] text-charcoal">
                <input type="checkbox" name="areas" value={q.id} className="size-4" />
                {q.name}, <span className="text-slate">{q.town}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <label className="grid gap-1.5">
        <span className="text-[0.9rem] font-semibold text-charcoal">Message people will read</span>
        <textarea name="message" rows={3} maxLength={300} required value={message} onChange={(e) => setMessage(e.target.value)} className="field-input min-h-[90px] resize-none !pl-4" />
      </label>
      <label className="grid gap-1.5">
        <span className="text-[0.9rem] font-semibold text-charcoal">Confirmed by</span>
        <input name="source" required maxLength={200} placeholder="e.g. IRGM station network, Civil Protection field team" className="field-input !pl-4" />
      </label>
      <label className="flex items-start gap-2 text-[0.9rem] text-charcoal">
        <input type="checkbox" name="confirm" value="yes" required className="mt-0.5 size-4" />
        A reliable body has verified this danger. Send it to the public now.
      </label>
      {state?.error && (
        <p role="alert" className="rounded-xl bg-error/8 px-4 py-2.5 text-[0.9rem] font-medium text-error">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`btn w-full sm:w-auto ${level === "red" ? "bg-error text-white hover:brightness-110" : "btn-dark"}`}>
        {pending ? "Sending…" : "Send alert to everyone"}
      </button>
      <p className="text-[0.82rem] text-slate">Goes to the public status, as a notification to every phone with AFKO alerts on, and by SMS to subscribers and relays.</p>
    </form>
  );
}
