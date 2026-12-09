"use client";

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  changePassword,
  createMember,
  createOrganisation,
  decideAlert,
  requestPasswordReset,
  removeMember,
  signIn,
  updateMemberRoles,
  updateOrganisation,
  type FormState,
} from "@/app/portal/actions";
import { ORG_PERMS, ROLE_HELP, ROLE_LABEL, ROLES, type Role } from "@/lib/auth/roles";
import { authMessage } from "@/lib/auth/messages";
import { useCopy, useLang } from "@/lib/i18n/client";
import { supabaseBrowser } from "@/lib/supabase/browser";

// ---------------------------------------------------------------- shared bits

export function Message({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error)
    return (
      <p role="alert" className="mt-3 rounded-xl bg-error/8 px-4 py-2.5 text-sm font-medium text-error">
        {state.error}
      </p>
    );
  return (
    <div role="status" className="mt-3 rounded-xl bg-forest/8 px-4 py-2.5 text-sm text-forest">
      <p className="font-semibold">{state.ok}</p>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[0.85rem] font-semibold text-charcoal">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.78rem] text-slate">{hint}</span>}
    </label>
  );
}

function RolePicker({ selected = [], name = "roles" }: { selected?: Role[]; name?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[0.85rem] font-semibold text-charcoal">Roles</legend>
      <div className="flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <label key={r} className="chip chip-check" title={ROLE_HELP[r]}>
            <input type="checkbox" name={name} value={r} defaultChecked={selected.includes(r)} className="sr-only" />
            {ROLE_LABEL[r]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// ---------------------------------------------------------------- sign in

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, undefined);
  const [changedSinceSubmit, setChangedSinceSubmit] = useState(false);
  return (
    <form
      action={action}
      onSubmit={() => setChangedSinceSubmit(false)}
      className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-7"
    >
      <input type="hidden" name="next" value={next} />
      <div className="grid gap-3">
        <div className="field-wrap">
          <label htmlFor="signin-email" className="sr-only">
            Email
          </label>
          <svg viewBox="0 0 24 24" className="field-icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 6h16v12H4zM4 7l8 6 8-6" />
          </svg>
          <input
            id="signin-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            placeholder="Work email"
            required
            onChange={() => setChangedSinceSubmit(true)}
            className="field-input"
          />
        </div>
        <div className="field-wrap">
          <label htmlFor="signin-password" className="sr-only">
            Password
          </label>
          <svg viewBox="0 0 24 24" className="field-icon" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <input
            id="signin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            required
            onChange={() => setChangedSinceSubmit(true)}
            className="field-input"
          />
        </div>
      </div>
      <Message state={pending || changedSinceSubmit ? undefined : state} />
      <button type="submit" disabled={pending} className="btn btn-dark mt-4 w-full">
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <div className="mt-3 text-center">
        <Link href="/portal/forgot-password" className="text-sm font-semibold text-indigo underline underline-offset-2">
          Forgot password?
        </Link>
      </div>
      <GoogleSignIn next={next} />
    </form>
  );
}

/** On unless NEXT_PUBLIC_GOOGLE_AUTH_ENABLED is "false", so it can be switched off without a code change. */
const GOOGLE_AUTH_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "false";

function GoogleSignIn({ next }: { next: string }) {
  const { lang } = useLang();
  const t = useCopy({
    en: { go: "Continue with Google", going: "Opening Google…", note: "For existing members only: choose the Google account with your AFKO email." },
    fr: { go: "Continuer avec Google", going: "Ouverture de Google…", note: "Réservé aux membres existants : choisissez le compte Google de votre adresse e-mail AFKO." },
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!GOOGLE_AUTH_ENABLED) return null;

  async function start() {
    setBusy(true);
    setError(null);
    const callback = new URL("/auth/callback", window.location.origin);
    callback.searchParams.set("next", next);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString(), queryParams: { prompt: "select_account" } },
    });
    // on success the browser is already leaving for Google
    if (error) {
      setBusy(false);
      setError(authMessage("oauth_failed", lang));
    }
  }

  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs text-slate" aria-hidden="true">
        <span className="h-px flex-1 bg-mist" />
        <span>{lang === "fr" ? "OU" : "OR"}</span>
        <span className="h-px flex-1 bg-mist" />
      </div>
      <button type="button" onClick={start} disabled={busy} aria-busy={busy} className="btn w-full border border-mist bg-white text-charcoal hover:bg-paper">
        <svg viewBox="0 0 24 24" className="mr-2 h-4 w-4" aria-hidden="true">
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
          <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
          <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
        </svg>
        {busy ? t.going : t.go}
      </button>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-error/8 px-4 py-2.5 text-sm font-medium text-error">
          {error}
        </p>
      )}
      <p className="mt-2 text-center text-xs text-slate">{t.note}</p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <form action={action} className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-7">
      <Field label="Email address">
        <input name="email" type="email" autoComplete="email" required className="field-input !pl-4" />
      </Field>
      <p className="mt-3 text-sm text-slate">If an account exists for this address, we’ll email a password reset link.</p>
      <Message state={state} />
      <button type="submit" disabled={pending} className="btn btn-dark mt-4 w-full">
        {pending ? "Requesting link…" : "Email me a reset link"}
      </button>
      <Link href="/portal/sign-in" className="mt-4 block text-center text-sm font-semibold text-indigo underline underline-offset-2">
        Back to sign in
      </Link>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="New password" hint="At least 12 characters.">
        <input name="password" type="password" autoComplete="new-password" required minLength={12} className="field-input !pl-4" />
      </Field>
      <Field label="Repeat it">
        <input name="confirm" type="password" autoComplete="new-password" required minLength={12} className="field-input !pl-4" />
      </Field>
      <Message state={state} />
      {state?.ok && (
        <Link href="/portal" className="text-sm font-semibold text-indigo underline underline-offset-2">
          Continue to the portal
        </Link>
      )}
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------- alerts

export function AlertDecision({ alertId, mode }: { alertId: string; mode: "proposed" | "approved" }) {
  const [state, action, pending] = useActionState(decideAlert, undefined);
  const [holding, setHolding] = useState(false);
  return (
    <form action={action} className="mt-4">
      <input type="hidden" name="alertId" value={alertId} />
      {mode === "approved" ? (
        <button type="submit" name="decision" value="end" disabled={pending} className="btn w-full bg-mint text-charcoal hover:bg-white sm:w-auto">
          {pending ? "Saving…" : "End this alert"}
        </button>
      ) : holding ? (
        <div className="grid gap-3">
          <Field label="Why hold it?" hint="Required. Recorded in the audit log.">
            <textarea name="reason" rows={2} required minLength={5} maxLength={500} className="field-input min-h-[80px] resize-none !pl-4" autoFocus />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="decision" value="hold" disabled={pending} className="btn btn-dark">
              {pending ? "Saving…" : "Hold alert"}
            </button>
            <button type="button" onClick={() => setHolding(false)} className="btn border border-mist text-charcoal hover:border-slate">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="submit" name="decision" value="approve" disabled={pending} className="btn btn-dark">
            {pending ? "Sending…" : "Approve and send"}
          </button>
          <button type="button" onClick={() => setHolding(true)} className="btn border border-mist text-charcoal hover:border-slate">
            Hold
          </button>
        </div>
      )}
      <Message state={state} />
    </form>
  );
}

// ---------------------------------------------------------------- members

export function AddMemberForm({ orgs }: { orgs?: { id: string; shortName: string }[] }) {
  const [state, action, pending] = useActionState(createMember, undefined);
  const [key, setKey] = useState(0);
  return (
    <div>
      <form key={key} action={action} className="grid gap-4">
        {orgs && (
          <Field label="Organisation">
            <select name="orgId" required className="field-input !pl-4">
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.shortName}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name">
            <input name="fullName" autoComplete="off" required className="field-input !pl-4" />
          </Field>
          <Field label="Email">
            <input name="email" type="email" inputMode="email" autoComplete="off" required className="field-input !pl-4" />
          </Field>
        </div>
        <RolePicker />
        <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
          {pending ? "Sending invitation…" : "Send invitation"}
        </button>
      </form>
      <Message state={state} />
      {state?.ok && (
        <button type="button" onClick={() => setKey((k) => k + 1)} className="mt-2 text-sm font-semibold text-indigo underline underline-offset-2">
          Add another
        </button>
      )}
    </div>
  );
}

export function MemberRoles({ memberId, roles }: { memberId: string; roles: Role[] }) {
  const [state, action, pending] = useActionState(updateMemberRoles, undefined);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="memberId" value={memberId} />
      <RolePicker selected={roles} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn btn-dark !min-h-10 !px-5 text-sm">
          {pending ? "Saving…" : "Save roles"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function RemoveMember({ memberId, name }: { memberId: string; name: string }) {
  const [state, action, pending] = useActionState(removeMember, undefined);
  const [confirm, setConfirm] = useState(false);
  return (
    <form action={action}>
      <input type="hidden" name="memberId" value={memberId} />
      {confirm ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-charcoal">Remove {name}? They can no longer sign in.</span>
          <button type="submit" disabled={pending} className="btn !min-h-10 !px-5 bg-error text-sm text-white hover:bg-error/90">
            {pending ? "Removing…" : "Remove"}
          </button>
          <button type="button" onClick={() => setConfirm(false)} className="text-sm font-semibold text-slate underline underline-offset-2">
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="text-sm font-semibold text-error underline underline-offset-2">
          Remove member
        </button>
      )}
      <Message state={state} />
    </form>
  );
}

// ---------------------------------------------------------------- organisations

export function CreateOrganisationForm() {
  const [state, action, pending] = useActionState(createOrganisation, undefined);
  return (
    <div>
      <form action={action} className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
          <Field label="Full name">
            <input name="name" required className="field-input !pl-4" />
          </Field>
          <Field label="Short name">
            <input name="shortName" required maxLength={24} className="field-input !pl-4" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
          <Field label="Type">
            <select name="kind" defaultValue="other" className="field-input !pl-4">
              <option value="ministry">Ministry or civil protection</option>
              <option value="research">Research institute</option>
              <option value="university">University</option>
              <option value="hospital">Hospital or health</option>
              <option value="school">School</option>
              <option value="ngo">NGO or Red Cross</option>
              <option value="council">Council</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="What they do (optional)" hint="One line. Helps Ndemi make simulation data that fits them.">
            <input name="about" maxLength={300} className="field-input !pl-4" />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[0.85rem] font-semibold text-charcoal">Allowed to</legend>
          <div className="flex flex-wrap gap-2">
            {ORG_PERMS.map((p) => (
              <label key={p.field} className="chip chip-check">
                <input type="checkbox" name={p.field} className="sr-only" />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First admin's name" hint="Required when an admin email is provided.">
            <input name="adminName" autoComplete="off" className="field-input !pl-4" />
          </Field>
          <Field label="First admin's email">
            <input name="adminEmail" type="email" autoComplete="off" className="field-input !pl-4" />
          </Field>
        </div>
        <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
          {pending ? "Creating…" : "Create organisation"}
        </button>
      </form>
      <Message state={state} />
    </div>
  );
}

/** One on/off setting of an organisation; saves on tap. */
export function OrgSwitch({ orgId, field, label, value, danger }: { orgId: string; field: string; label: string; value: boolean; danger?: boolean }) {
  const [state, action, pending] = useActionState(updateOrganisation, undefined);
  return (
    <form action={action} className="contents">
      <input type="hidden" name="orgId" value={orgId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={String(!value)} />
      <button
        type="submit"
        role="switch"
        aria-checked={value}
        disabled={pending}
        title={state?.error}
        className={`chip !min-h-9 gap-1.5 ${value ? (danger ? "!border-error !bg-error !text-white" : "!border-indigo !bg-indigo !text-mint") : ""} ${state?.error ? "!border-error" : ""}`}
      >
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          {value ? <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" /> : <circle cx="8" cy="8" r="5" />}
        </svg>
        {label}
      </button>
    </form>
  );
}

