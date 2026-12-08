import type { Lang } from "@/lib/i18n/lang";

/** Sign-in problems, shared by the sign-in form, the auth callback (?error=) and the sign-in page. */
export const AUTH_ERRORS = {
  invalid_credentials: {
    en: "Email or password is not correct.",
    fr: "L’adresse e-mail ou le mot de passe est incorrect.",
  },
  missing_credentials: {
    en: "Enter your email and password.",
    fr: "Saisissez votre adresse e-mail et votre mot de passe.",
  },
  email_not_confirmed: {
    en: "This email address is not confirmed yet. Open the invitation email and accept it, or use “Forgot password?” to get a new link.",
    fr: "Cette adresse e-mail n’est pas encore confirmée. Ouvrez l’e-mail d’invitation et acceptez-la, ou utilisez « Mot de passe oublié ? » pour recevoir un nouveau lien.",
  },
  not_authorised: {
    en: "This account has no access to the AFKO portal. Use the email your organisation admin invited, or ask them for an invitation.",
    fr: "Ce compte n’a pas accès au portail AFKO. Utilisez l’adresse e-mail invitée par l’administrateur de votre organisation, ou demandez-lui une invitation.",
  },
  no_organisation: {
    en: "Your account is not linked to an organisation yet. Ask the AFKO super admin to add you to one.",
    fr: "Votre compte n’est encore lié à aucune organisation. Demandez au super administrateur AFKO de vous y ajouter.",
  },
  org_suspended: {
    en: "Your organisation is suspended, so its members cannot sign in. Contact the AFKO super admin.",
    fr: "Votre organisation est suspendue : ses membres ne peuvent pas se connecter. Contactez le super administrateur AFKO.",
  },
  oauth_failed: {
    en: "Google sign-in did not complete. Try again, or sign in with your email and password.",
    fr: "La connexion avec Google n’a pas abouti. Réessayez, ou connectez-vous avec votre adresse e-mail et votre mot de passe.",
  },
  oauth_cancelled: {
    en: "Google sign-in was cancelled.",
    fr: "La connexion avec Google a été annulée.",
  },
  email_link: {
    en: "That email link is expired, already used or invalid. Request a new link and try again.",
    fr: "Ce lien est expiré, déjà utilisé ou invalide. Demandez un nouveau lien et réessayez.",
  },
  rate_limited: {
    en: "Too many sign-in attempts from this connection. Wait a few minutes, then try again.",
    fr: "Trop de tentatives de connexion depuis cette connexion. Patientez quelques minutes, puis réessayez.",
  },
  service_unavailable: {
    en: "Could not reach the sign-in service. Check your connection and try again.",
    fr: "Impossible de joindre le service de connexion. Vérifiez votre connexion et réessayez.",
  },
} as const satisfies Record<string, Record<Lang, string>>;

export type AuthError = keyof typeof AUTH_ERRORS;

export const isAuthError = (v: unknown): v is AuthError => typeof v === "string" && Object.hasOwn(AUTH_ERRORS, v);

export function authMessage(code: AuthError, lang: Lang): string {
  return AUTH_ERRORS[code][lang];
}

/** Codes from older links, so a bookmarked error URL still explains itself. */
export function normaliseAuthError(v: string | undefined): AuthError | null {
  if (!v) return null;
  if (v === "email-link") return "email_link";
  if (v === "google" || v === "no-access") return v === "google" ? "oauth_failed" : "not_authorised";
  return isAuthError(v) ? v : null;
}
