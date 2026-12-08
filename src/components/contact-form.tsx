"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { sendContactMessage } from "@/app/actions";
import { checkContact, type ContactErrors, type ContactPayload } from "@/lib/contact";
import { CONTACT_SUBJECTS } from "@/lib/constants";

const EMPTY: ContactPayload = { name: "", email: "", phone: "", subject: "", message: "" };
const MAX_MESSAGE = 4000;

const ICONS = {
  name: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />,
  email: <path d="M4 6h16v12H4zM4 7l8 6 8-6" />,
};

/** Short form: four inputs, one screen, no scrolling to reach "Send". */
export function ContactForm() {
  const [values, setValues] = useState<ContactPayload>(EMPTY);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<"idle" | "sent" | "failed">("idle");
  const [serverError, setServerError] = useState("");
  const [pending, startTransition] = useTransition();

  const update = (field: keyof ContactPayload, value: string) => {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    if (status === "failed") setStatus("idle");
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const found = checkContact(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(first === "subject" ? "contact-subject-0" : `contact-${first}`)?.focus();
      return;
    }
    startTransition(async () => {
      const result = await sendContactMessage(values);
      if (result.ok) {
        setStatus("sent");
        setValues(EMPTY);
      } else {
        setStatus("failed");
        setServerError(result.error);
      }
    });
  };

  if (status === "sent") {
    return (
      <div role="status" className="flex items-center gap-4 rounded-[1.5rem] border border-mist/70 bg-white p-6 md:p-7">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-mint text-charcoal">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m5 12 5 5 9-10" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[1.45rem] leading-tight text-charcoal">Message sent.</p>
          <p className="text-[0.95rem] text-slate">We will reply to your email as soon as we can.</p>
        </div>
        <button type="button" className="text-sm font-semibold text-indigo underline underline-offset-2" onClick={() => setStatus("idle")}>
          New message
        </button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-7">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="name" label="Your name" error={errors.name} icon={ICONS.name}>
          <input id="contact-name" name="name" autoComplete="name" placeholder="Your name" value={values.name} onChange={(e) => update("name", e.target.value)} className="field-input" aria-invalid={!!errors.name} aria-describedby={errors.name ? "contact-name-error" : undefined} />
        </Field>
        <Field id="email" label="Your email" error={errors.email} icon={ICONS.email}>
          <input id="contact-email" name="email" type="email" inputMode="email" autoComplete="email" placeholder="Your email" value={values.email} onChange={(e) => update("email", e.target.value)} className="field-input" aria-invalid={!!errors.email} aria-describedby={errors.email ? "contact-email-error" : undefined} />
        </Field>
      </div>

      <fieldset className="mt-4" aria-describedby={errors.subject ? "contact-subject-error" : undefined}>
        <legend className="sr-only">Subject</legend>
        <div className="flex flex-wrap gap-2">
          {CONTACT_SUBJECTS.map((s, i) => {
            const active = values.subject === s;
            return (
              <label key={s} className={`chip ${active ? "chip-active" : ""}`}>
                <input id={`contact-subject-${i}`} type="radio" name="subject" value={s} checked={active} onChange={() => update("subject", s)} className="sr-only" />
                {s}
              </label>
            );
          })}
        </div>
        {errors.subject && (
          <p id="contact-subject-error" className="mt-1.5 text-sm font-medium text-error">
            {errors.subject}
          </p>
        )}
      </fieldset>

      <div className="relative mt-4">
        <label htmlFor="contact-message" className="sr-only">
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={3}
          maxLength={MAX_MESSAGE}
          placeholder="What is happening, and where?"
          value={values.message}
          onChange={(e) => update("message", e.target.value)}
          className="field-input min-h-[104px] resize-none !px-4 !pb-7 !pt-3.5"
          aria-invalid={!!errors.message}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
        />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 right-4 text-xs tabular-nums text-slate/70">
          {values.message.length}/{MAX_MESSAGE}
        </span>
        {errors.message && (
          <p id="contact-message-error" className="mt-1.5 text-sm font-medium text-error">
            {errors.message}
          </p>
        )}
      </div>

      {status === "failed" && (
        <p role="alert" className="mt-3 rounded-xl bg-error/8 px-4 py-2.5 text-sm font-medium text-error">
          {serverError}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn btn-dark mt-4 w-full">
        {pending ? "Sending…" : "Send message"}
        {!pending && (
          <svg viewBox="0 0 20 20" className="btn-arrow size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 10h12m-5-5 5 5-5 5" />
          </svg>
        )}
      </button>
    </form>
  );
}

function Field({ id, label, error, icon, children }: { id: string; label: string; error?: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={`contact-${id}`} className="sr-only">
        {label}
      </label>
      <div className="field-wrap">
        <svg viewBox="0 0 24 24" className="field-icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {icon}
        </svg>
        {children}
      </div>
      {error && (
        <p id={`contact-${id}-error`} className="mt-1.5 text-sm font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}
