#!/usr/bin/env node
/**
 * Make someone an AFKO super admin (FR-SA-01).
 *
 *   node scripts/make-super-admin.mjs person@example.com [--name "Full Name"] [--site https://afko-rouge.vercel.app]
 *
 * - No account yet: sends a Supabase invitation email. The link opens
 *   /portal/set-password on the site, where they choose a password.
 * - Account exists: grants the role; nothing is emailed.
 * The profile joins the AFKO organisation with the organisation admin role, like
 * the other super admins, and the grant is written to the audit log.
 * Never prints keys. The email is not stored in the repository.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--") && a.includes("@"))?.trim().toLowerCase();
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Usage: node scripts/make-super-admin.mjs person@example.com [--name "Full Name"]');
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) if (!env[k]) throw new Error(`${k} is missing in .env.local`);
// invitation links must open the public site, never a local dev address
const site = (opt("site") ?? (env.APP_SITE_URL?.startsWith("https://") ? env.APP_SITE_URL : "https://afko-rouge.vercel.app")).replace(/\/$/, "");
if (!site.startsWith("https://")) throw new Error("--site must be an https address.");
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// find the Auth user, or invite them
let user = null;
for (let page = 1; !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(`Could not list users: ${error.message}`);
  user = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 1000) break;
}
const name = opt("name") ?? user?.user_metadata?.full_name ?? email.split("@")[0];
let invited = false;
if (!user) {
  const redirectTo = `${site}/auth/callback?next=${encodeURIComponent("/portal/set-password")}`;
  const { data, error } = await db.auth.admin.inviteUserByEmail(email, { data: { full_name: name }, redirectTo });
  if (error || !data.user) throw new Error(`Invitation failed: ${error?.message ?? "no user returned"}`);
  user = data.user;
  invited = true;
}

const { data: afko, error: orgError } = await db.from("organisations").select("id").eq("short_name", "AFKO").maybeSingle();
if (orgError || !afko) throw new Error("The AFKO organisation was not found.");

const { data: existing } = await db.from("profiles").select("id,organisation_id,roles,is_super_admin").eq("id", user.id).maybeSingle();
if (existing?.is_super_admin) {
  console.log(`${email} is already a super admin. Nothing changed.`);
  process.exit(0);
}
const roles = [...new Set([...(existing?.roles ?? []), "org_admin"])];
const { error: profileError } = existing
  ? await db.from("profiles").update({ is_super_admin: true, roles, organisation_id: existing.organisation_id ?? afko.id }).eq("id", user.id)
  : await db.from("profiles").insert({ id: user.id, organisation_id: afko.id, full_name: name, roles, is_super_admin: true });
if (profileError) throw new Error(`Could not save the profile: ${profileError.message}`);

await db.from("audit_log").insert({
  actor_id: null,
  actor_label: "make-super-admin script",
  organisation_id: afko.id,
  action: "super_admin.granted",
  target_type: "profile",
  target_id: user.id,
  details: { email, invited },
});

console.log(
  invited
    ? `Invitation sent to ${email}. They are a super admin as soon as they open the link and set a password (${site}/portal/set-password).`
    : `${email} is now a super admin. They can sign in at ${site}/portal/sign-in.`,
);
