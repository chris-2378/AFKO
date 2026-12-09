#!/usr/bin/env node
/**
 * Demo organisations and portal accounts, one per role (SRS 2.2).
 *
 *   npm run seed:accounts            create what is missing (existing passwords kept)
 *   npm run seed:accounts -- --reset give every demo account a new password
 *
 * Passwords are random and written only to demo-accounts.local.md (gitignored).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomInt } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const root = new URL("..", import.meta.url);
const env = Object.fromEntries(
  readFileSync(new URL(".env.local", root), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const reset = process.argv.includes("--reset");

const ORGS = [
  { key: "afko", name: "AFKO Operations", short_name: "AFKO", kind: "other", verified: true, can_view_combined: true, can_approve_alerts: false, can_publish_news: true },
  { key: "minat", name: "Ministry of Territorial Administration, Civil Protection (demo account)", short_name: "MINAT (demo)", kind: "ministry", verified: true, can_view_combined: true, can_approve_alerts: true, can_publish_news: true },
  { key: "regional", name: "Regional Delegation of Scientific Research and Innovation, South West (demo account)", short_name: "SW Delegation (demo)", kind: "research", verified: true, can_view_combined: true, can_approve_alerts: false, can_publish_news: true },
  { key: "irgm", name: "Institute for Geological and Mining Research (demo account)", short_name: "IRGM (demo)", kind: "research", verified: true, can_view_combined: true, can_approve_alerts: false, can_publish_news: true },
  { key: "ub", name: "University of Buea (demo account)", short_name: "UB (demo)", kind: "university", verified: false, can_view_combined: true, can_approve_alerts: false, can_publish_news: true },
];

const USERS = [
  { email: "super@afko.test", name: "AFKO Operator", org: "afko", roles: ["org_admin"], superAdmin: true, does: "Organisations, permissions, audit log, all members" },
  { email: "minat.admin@afko.test", name: "MINAT Admin", org: "minat", roles: ["org_admin"], does: "Adds and removes MINAT members" },
  { email: "approver@afko.test", name: "Civil Protection Approver", org: "minat", roles: ["approver"], does: "Approves or holds public alerts; analyst map" },
  { email: "responder@afko.test", name: "MINAT Responder", org: "minat", roles: ["responder"], does: "Analyst map (responder view comes later)" },
  { email: "analyst@afko.test", name: "IRGM Analyst", org: "irgm", roles: ["analyst"], does: "Analyst map, alerts (read only)" },
  { email: "ub.comms@afko.test", name: "UB Communications", org: "ub", roles: ["comms_officer", "analyst"], does: "News and verdicts (coming next); analyst map" },
  { email: "custodian@afko.test", name: "UB Seismoscope Custodian", org: "ub", roles: ["custodian"], does: "Seismoscope readings (coming next); no map access" },
];

function password() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const pick = () => Array.from({ length: 4 }, () => abc[randomInt(abc.length)]).join("");
  return `${pick()}-${pick()}-${pick()}`;
}

// ---- organisations
const orgId = {};
for (const { key, ...o } of ORGS) {
  const { data: found } = await db.from("organisations").select("id").eq("short_name", o.short_name).maybeSingle();
  if (found) {
    await db.from("organisations").update(o).eq("id", found.id);
    orgId[key] = found.id;
  } else {
    const { data, error } = await db.from("organisations").insert(o).select("id").single();
    if (error) throw new Error(`${o.short_name}: ${error.message}`);
    orgId[key] = data.id;
  }
}
console.log(`Organisations ready: ${ORGS.map((o) => o.short_name).join(", ")}`);

// ---- accounts
const file = new URL("demo-accounts.local.md", root);
const saved = existsSync(file) ? Object.fromEntries([...readFileSync(file, "utf8").matchAll(/\| (\S+@\S+) \| `([^`]+)` \|/g)].map((m) => [m[1], m[2]])) : {};
const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
const existing = new Map(list.users.map((u) => [u.email, u.id]));
const rows = [];
for (const u of USERS) {
  let id = existing.get(u.email);
  let pw = saved[u.email];
  if (!id) {
    pw = password();
    const { data, error } = await db.auth.admin.createUser({ email: u.email, password: pw, email_confirm: true, user_metadata: { full_name: u.name } });
    if (error) throw new Error(`${u.email}: ${error.message}`);
    id = data.user.id;
  } else if (reset || !pw) {
    pw = password();
    const { error } = await db.auth.admin.updateUserById(id, { password: pw });
    if (error) throw new Error(`${u.email}: ${error.message}`);
  }
  const { error } = await db
    .from("profiles")
    .upsert({ id, organisation_id: orgId[u.org], full_name: u.name, roles: u.roles, is_super_admin: Boolean(u.superAdmin) });
  if (error) throw new Error(`${u.email} profile: ${error.message}`);
  rows.push(`| ${u.email} | \`${pw}\` | ${ORGS.find((o) => o.key === u.org).short_name} | ${u.superAdmin ? "Super admin, " : ""}${u.roles.join(", ")} | ${u.does} |`);
}

writeFileSync(
  file,
  `# AFKO demo accounts (local only, never commit)

Sign in at /portal/sign-in. Regenerate passwords with \`npm run seed:accounts -- --reset\`.

| Email | Password | Organisation | Roles | Can do |
| --- | --- | --- | --- | --- |
${rows.join("\n")}
`,
);
console.log(`Accounts ready: ${USERS.length}. Passwords are in demo-accounts.local.md`);
