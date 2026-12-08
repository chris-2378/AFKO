# Supabase authentication setup

AFKO supports email/password sign-in, Google sign-in for existing members, email invitations, and password recovery. Public sign-up is disabled.

## Application URL

Set `APP_SITE_URL` to the canonical app origin:

- Local development: `http://localhost:3000`
- Production: the HTTPS origin assigned by the hosting provider

Do not include a path or trailing route. The app builds its email callback URL from this origin and rejects non-HTTPS production URLs.

## Supabase Dashboard

In **Authentication → Sign In / Providers**:

1. Keep **Email** enabled and require email confirmation.
2. Set the minimum password length to at least 12 characters.
3. Enable Google with the OAuth client from Google Cloud Console. Its authorised redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`.
4. Turn off **Allow new users to sign up**. Invitations still work, and a Google account that was never invited is refused instead of creating an account.

Google sign-in only opens the portal for an account that already has an AFKO profile. Supabase links a Google login to the existing account with the same verified email, so members keep their roles. Anyone else is signed out and sees "no access"; if Google sign-in had just created an account for them, it is deleted.

In **Authentication → URL Configuration**:

1. Set the Site URL to `http://localhost:3000` for local testing.
2. Add `http://localhost:3000/auth/callback` to the redirect URL allow list.
3. When hosting, set `APP_SITE_URL` and the Supabase Site URL to the exact HTTPS host, and add `https://<host>/auth/callback`. Avoid broad production wildcards.

In **Authentication → SMTP Settings**, configure a verified sender and production SMTP provider. The app's `SMTP_HOST`, `SMTP_USER`, and related variables are currently used by the public contact form; they do not configure Supabase Auth email.

## Email templates

The server-rendered app uses Supabase's one-time `token_hash` verification flow. Update the **Invite user** template so its link points to the app callback:

```html
<h2>You have been invited to AFKO</h2>
<p>Confirm your email address and choose a password to activate your portal account.</p>
<p><a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=invite">Accept invitation</a></p>
```

Update the **Reset password** template similarly:

```html
<h2>Reset your AFKO password</h2>
<p>Use this one-time link to choose a new password.</p>
<p><a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=recovery">Reset password</a></p>
<p>If you did not request this, ignore this email.</p>
```

These templates rely on the redirect URL supplied by the app, which already includes the safe `/portal/set-password` destination. Do not replace it with a user-controlled URL or expose Supabase service-role credentials.

## Google button switch

`NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` (default `true`) shows or hides **Continue with Google**. Set it to `false` in Vercel and redeploy to switch Google sign-in off without a code change. The Google client ID and secret live only in Supabase.

## First super-admin account

To make an existing user the super admin, edit the email at the top of `supabase/seed/make_super_admin.sql` and run it in the Supabase SQL Editor. It never creates an Auth user.


The existing super-admin account was provisioned already. Use **Forgot password?** on the sign-in page to receive a reset link, then set a private password. Do not create a public sign-up route or grant super-admin status from the browser.

## Acceptance check

1. Request a reset link for the existing super-admin account.
2. Open it and confirm it returns to AFKO's set-password page.
3. Set a password of at least 12 characters and sign in.
4. As super admin, create a partner organisation with a first-admin email. Confirm that admin receives an invitation, sets a password, and can sign in with only the assigned organisation role.
5. Confirm the new member's pending-email status clears after accepting the invite.

6. Sign in with Google using a member's email and confirm the same roles appear. Sign in with a Google account that was never invited and confirm it is refused.

## Role-based portal acceptance

After invitation delivery is working, invite one confirmed test account per role and verify both allowed and denied actions:

| Role | Should work | Should be denied |
| --- | --- | --- |
| Organisation admin | Manage members and sensors in their own organisation | Approve alerts; publish verdicts or news |
| Analyst | View the analyst map, import relay files, publish their organisation's verdict | Approve alerts; manage members |
| Approver | Review proposals, approve or hold alerts, view SMS status | Publish verdicts or news; manage members |
| Communications officer | Publish news and rumour checks under their own organisation | Approve alerts |
| Seismoscope custodian | View sensors and submit readings | Manage sensors; view the combined analyst map |
| Responder | View the responder page and map when the organisation permits combined data | Approve alerts |

Also verify that an unauthenticated visitor is sent to sign-in, a suspended organisation has no portal access, and an organisation admin cannot view or modify another organisation's members. The role and callback policy checks can be run locally with `npm run test:acceptance`; this does not send email or alter Supabase data.
