"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addRelay,
  answerRumour,
  deletePost,
  dismissRumour,
  publishPost,
  publishVerdict,
  removeRelay,
  testSms,
  testUssd,
} from "@/app/portal/content-actions";
import { Field, Message } from "./forms";

const VERDICT_HELP: Record<string, string> = {
  Confirmed: "A real event, felt by people",
  "Under review": "Still checking the evidence",
  "Not confirmed": "Not enough evidence of an event",
  "False alarm": "No event happened",
};

// ---------------------------------------------------------------- verdict (FR-ORG-07)

export function VerdictForm({ eventId, current, orgName }: { eventId: string; current?: { verdict: string; summary: string } | null; orgName: string }) {
  const [state, action, pending] = useActionState(publishVerdict, undefined);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="eventId" value={eventId} />
      <fieldset>
        <legend className="mb-1.5 text-[0.85rem] font-semibold text-charcoal">{orgName}&apos;s verdict</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(VERDICT_HELP).map(([v, help]) => (
            <label key={v} className="chip chip-check" title={help}>
              <input type="radio" name="verdict" value={v} defaultChecked={current?.verdict === v} required className="sr-only" />
              {v}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="For the public" hint="Plain words. Shown on the public findings card with your organisation's name.">
        <textarea name="summary" rows={3} required minLength={10} maxLength={600} defaultValue={current?.summary ?? ""} className="field-input !pl-4" />
      </Field>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Publishing…" : current ? "Update verdict" : "Publish verdict"}
      </button>
      <Message state={state} />
    </form>
  );
}

// ---------------------------------------------------------------- news post (FR-ORG-08)

export function PostForm({ orgName }: { orgName: string }) {
  const [state, action, pending] = useActionState(publishPost, undefined);
  const [key, setKey] = useState(0);
  return (
    <div>
      <form key={key} action={action} className="grid gap-4">
        <fieldset>
          <legend className="mb-1.5 text-[0.85rem] font-semibold text-charcoal">Category</legend>
          <div className="flex flex-wrap gap-2">
            {["Update", "Advisory", "Event"].map((c, i) => (
              <label key={c} className="chip chip-check">
                <input type="radio" name="category" value={c} defaultChecked={i === 0} className="sr-only" />
                {c}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Title">
          <input name="title" required minLength={5} maxLength={140} className="field-input !pl-4" />
        </Field>
        <Field label="Post">
          <textarea name="body" rows={4} required minLength={10} maxLength={3000} className="field-input !pl-4" />
        </Field>
        <Field label="Language">
          <select name="lang" className="field-input !pl-4">
            <option value="en">English</option>
            <option value="fr">French</option>
          </select>
        </Field>
        <p className="text-[0.82rem] text-slate">Published under {orgName}. Posting for another organisation is not possible.</p>
        <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
          {pending ? "Publishing…" : "Publish post"}
        </button>
      </form>
      <Message state={state} />
      {state?.ok && (
        <button type="button" onClick={() => setKey((k) => k + 1)} className="mt-2 text-sm font-semibold text-indigo underline underline-offset-2">
          Write another
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- rumour check (FR-ORG-08, -09, FR-PUB-07)

const LABEL_HELP: Record<string, string> = {
  False: "It is not true",
  Misleading: "Partly true, but gives the wrong idea",
  True: "It is true",
  "Under review": "Still checking; tell people what is known",
};

export function RumourCheckForm({ ids, rumour }: { ids: string[]; rumour: string }) {
  const [state, action, pending] = useActionState(answerRumour, undefined);
  const [dState, dismiss, dPending] = useActionState(dismissRumour, undefined);
  return (
    <div className="grid gap-3">
      <form action={action} className="grid gap-3">
        {ids.map((id) => (
          <input key={id} type="hidden" name="submissionId" value={id} />
        ))}
        <Field label="The rumour, in plain words" hint="Shown to the public exactly as written here.">
          <input name="rumour" required minLength={5} maxLength={300} defaultValue={rumour} className="field-input !pl-4" />
        </Field>
        <fieldset>
          <legend className="mb-1.5 text-[0.85rem] font-semibold text-charcoal">Verdict</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(LABEL_HELP).map(([l, help]) => (
              <label key={l} className="chip chip-check" title={help}>
                <input type="radio" name="label" value={l} required className="sr-only" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Explanation">
          <textarea name="body" rows={3} required minLength={10} maxLength={2000} className="field-input !pl-4" />
        </Field>
        <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
          {pending ? "Publishing…" : "Publish rumour check"}
        </button>
        <Message state={state} />
      </form>
      {ids.length > 0 && (
        <form action={dismiss}>
          {ids.map((id) => (
            <input key={id} type="hidden" name="submissionId" value={id} />
          ))}
          <button type="submit" disabled={dPending} className="text-sm font-semibold text-slate underline underline-offset-2 hover:text-charcoal">
            Not a rumour worth answering: dismiss
          </button>
          <Message state={dState} />
        </form>
      )}
    </div>
  );
}

export function DeletePost({ postId }: { postId: string }) {
  const [state, action, pending] = useActionState(deletePost, undefined);
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <button type="button" onClick={() => setConfirm(true)} className="text-sm font-semibold text-error underline underline-offset-2">
        Delete
      </button>
    );
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="postId" value={postId} />
      <span className="text-sm text-charcoal">Remove it from the public news page?</span>
      <button type="submit" disabled={pending} className="text-sm font-semibold text-error underline underline-offset-2">
        {pending ? "Deleting…" : "Yes, delete"}
      </button>
      <button type="button" onClick={() => setConfirm(false)} className="text-sm font-semibold text-slate underline underline-offset-2">
        Keep it
      </button>
      <Message state={state} />
    </form>
  );
}

// ---------------------------------------------------------------- SMS (FR-ALR-04, FR-SMS-07)

export function TestPhone() {
  const [state, action, pending] = useActionState(testSms, undefined);
  const examples = ["AFKO SHAKING MOLYKO STRONG RUMBLE", "JOIN BUEA", "STATUS BUEA", "OK", "RUMOUR the mountain will erupt tonight", "AFKO SECOUSSE MUEA FORTE"];
  const [text, setText] = useState("");
  const [from, setFrom] = useState("+237600000001"); // kept after each send (React resets uncontrolled fields)
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
        <Field label="From number">
          <input id="test-phone-from" name="phone" inputMode="tel" value={from} onChange={(e) => setFrom(e.target.value)} required className="field-input !pl-4" />
        </Field>
        <Field label="Message">
          <input id="test-phone-text" name="text" value={text} onChange={(e) => setText(e.target.value)} required maxLength={480} className="field-input !pl-4" />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        {examples.map((e) => (
          <button key={e} type="button" onClick={() => setText(e)} className="chip !min-h-9 !text-[0.8rem]">
            {e}
          </button>
        ))}
      </div>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending…" : "Send as SMS"}
      </button>
      {state?.ok ? (
        <div role="status" className="rounded-2xl bg-charcoal p-4 text-white">
          <p className="text-[0.78rem] font-semibold text-mist">AFKO replied</p>
          <p className="mt-1 text-[0.95rem] leading-relaxed">{state.ok}</p>
        </div>
      ) : (
        <Message state={state} />
      )}
    </form>
  );
}

export function AddRelayForm({ quarters }: { quarters: { id: string; name: string; town: string }[] }) {
  const [state, action, pending] = useActionState(addRelay, undefined);
  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Who">
          <input name="label" required placeholder="Chief of Great Soppo" className="field-input !pl-4" />
        </Field>
        <Field label="Phone">
          <input name="phone" inputMode="tel" required placeholder="+237 6XX XXX XXX" className="field-input !pl-4" />
        </Field>
        <Field label="Quarter">
          <select name="quarterId" required className="field-input !pl-4">
            {quarters.map((q) => (
              <option key={q.id} value={q.id}>
                {q.name}, {q.town}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Language">
          <select name="lang" className="field-input !pl-4">
            <option value="en">English</option>
            <option value="fr">French</option>
          </select>
        </Field>
      </div>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Adding…" : "Add relay"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function RemoveRelay({ relayId }: { relayId: string }) {
  const [state, action, pending] = useActionState(removeRelay, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="relayId" value={relayId} />
      <button type="submit" disabled={pending} className="text-sm font-semibold text-slate underline underline-offset-2 hover:text-error">
        {pending ? "Removing…" : "Remove"}
      </button>
      {state?.error && <Message state={state} />}
    </form>
  );
}

/** A phone screen for the USSD menu: dial, then answer with numbers. */
export function UssdPhone() {
  const [phone, setPhone] = useState("+237600000002");
  const [session, setSession] = useState<{ id: string; inputs: string[] } | null>(null);
  const [screen, setScreen] = useState<{ text: string; end: boolean } | null>(null);
  const [error, setError] = useState("");
  const [key, setKey] = useState("");
  const [pending, start] = useTransition();

  const step = (id: string, inputs: string[]) =>
    start(async () => {
      setError("");
      const r = await testUssd(id, phone, inputs.join("*"));
      if (r.error || !r.response) return setError(r.error ?? "No answer.");
      setSession({ id, inputs });
      setScreen({ text: r.response.slice(4), end: r.response.startsWith("END") });
      setKey("");
    });

  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_280px] sm:items-start">
      <div className="grid gap-3">
        <Field label="Phone number">
          <input id="ussd-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className="field-input !pl-4" />
        </Field>
        <button type="button" disabled={pending} onClick={() => step(crypto.randomUUID(), [])} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
          {session && !screen?.end ? "Hang up and dial again" : "Dial the AFKO code"}
        </button>
        {error && <Message state={{ error }} />}
      </div>
      <div className="rounded-[1.75rem] bg-charcoal p-4 text-white" aria-live="polite">
        <pre id="ussd-screen" className="min-h-40 whitespace-pre-wrap rounded-xl bg-white/8 p-3 font-sans text-[0.92rem] leading-snug">
          {pending ? "…" : (screen?.text ?? "Dial to start a session.")}
        </pre>
        {screen && !screen.end && session && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (key.trim()) step(session.id, [...session.inputs, key.trim()]);
            }}
            className="mt-3 flex gap-2"
          >
            <label htmlFor="ussd-key" className="sr-only">
              Your answer
            </label>
            <input id="ussd-key" value={key} onChange={(e) => setKey(e.target.value)} inputMode="numeric" autoComplete="off" className="field-input !min-h-11 !py-2 !pl-4" />
            <button type="submit" disabled={pending} className="btn btn-primary !min-h-11 !px-5">
              Send
            </button>
          </form>
        )}
        {screen?.end && <p className="mt-3 text-[0.8rem] text-mist">Session ended.</p>}
      </div>
    </div>
  );
}
