"use server";

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { audit, getMember, memberFor } from "@/lib/auth/dal";
import { configFromSettings } from "@/lib/fusion/config";
import { runFusion } from "@/lib/fusion/run";
import { parseCsv, seismoscopeReading, type EvidenceInsert, type SensorRef } from "@/lib/ingest/adapters";
import { checkReport, type ReportPayload } from "@/lib/report-schema";
import { canonicalJson, RELAY_BUNDLE_VERSION, RELAY_MAX_FILE_BYTES, RELAY_MAX_REPORTS } from "@/lib/relay-bundle";
import { reportEvidence } from "@/lib/report-evidence";
import { authCallbackUrl } from "@/lib/auth/redirect-url";
import { finishSignIn } from "@/lib/auth/check-access";
import { authMessage, type AuthError } from "@/lib/auth/messages";
import { getLang } from "@/lib/i18n/server";
import { ROLES, type Member, type Role } from "@/lib/auth/roles";
import { reporterHash, supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";
import { deliverAlert } from "@/lib/sms/deliver";

export type FormState = { error?: string; ok?: string } | undefined;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const rolesFrom = (fd: FormData) => fd.getAll("roles").map(String).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

// ---------------------------------------------------------------- sign in / out

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const lang = await getLang();
  const fail = (code: AuthError) => ({ error: authMessage(code, lang) });
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!EMAIL.test(email) || !password) return fail("missing_credentials");

  const supabase = await supabaseSession();
  let data, error;
  try {
    ({ data, error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch (e) {
    console.error("[auth sign in]", e instanceof Error ? e.message : "Unknown error.");
    return fail("service_unavailable");
  }
  if (error || !data.user) {
    if (error?.code === "email_not_confirmed") return fail("email_not_confirmed");
    if (error?.status === 429) return fail("rate_limited");
    if (!error || error.code === "invalid_credentials" || error.status === 400) return fail("invalid_credentials");
    console.error("[auth sign in]", error.code ?? error.status);
    return fail("service_unavailable");
  }

  const result = await finishSignIn(supabase, data.user, data.session?.access_token, str(fd, "next"));
  if (!result.ok) return fail(result.error);
  redirect(result.to);
}

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };

  let redirectTo: string;
  try {
    redirectTo = authCallbackUrl("/portal/set-password");
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Authentication email redirects are not configured." };
  }

  try {
    const { error } = await (await supabaseSession()).auth.resetPasswordForEmail(email, { redirectTo });
    if (error?.status === 429) return { error: "Too many reset requests. Wait a few minutes and try again." };
    if (error && error.code !== "user_not_found") {
      console.error("[auth password reset]", error.code ?? error.status);
      return { error: "Could not send a reset email. Check the Supabase Auth email settings and try again." };
    }
  } catch (error) {
    console.error("[auth password reset]", error instanceof Error ? error.message : "Unknown service error.");
    return { error: "Could not contact the sign-in service. Check your connection and try again." };
  }

  return { ok: "If an account exists for that address, a password reset link will arrive by email." };
}

export async function signOut() {
  const m = await getMember();
  if (m) await audit(m, "auth.sign_out");
  await (await supabaseSession()).auth.signOut();
  redirect("/portal/sign-in");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor();
  if ("error" in r) return r;
  const pw = String(fd.get("password") ?? "");
  if (pw.length < 12) return { error: "Use at least 12 characters." };
  if (pw !== String(fd.get("confirm") ?? "")) return { error: "The two passwords do not match." };
  const { error } = await (await supabaseSession()).auth.updateUser({ password: pw });
  if (error) return { error: error.message };
  await audit(r.member, "auth.password_changed");
  return { ok: "Password changed." };
}

// ---------------------------------------------------------------- alerts (FR-ALR-02, -05)

export async function decideAlert(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("decide_alerts");
  if ("error" in r) return r;
  const m = r.member;
  const id = str(fd, "alertId", 40);
  const decision = str(fd, "decision", 10);
  const reason = str(fd, "reason", 500);
  if (decision === "hold" && reason.length < 5) return { error: "Holding needs a reason (at least a few words)." };
  if (!m.org && !m.isSuperAdmin) return { error: "You are not in an organisation." };

  // as the member: row-level security checks role and organisation again
  const db = await supabaseSession();
  const { data: alert, error: loadError } = await db.from("alerts").select("id,level,status,event_id").eq("id", id).maybeSingle();
  if (loadError) return { error: `Could not load alert: ${loadError.message}` };
  if (!alert) return { error: "Alert not found." };

  const now = new Date().toISOString();
  const decided = { decided_by: m.id, decided_by_label: m.fullName, decided_by_org: m.org?.id ?? null, decided_at: now };
  let error;
  if (decision === "approve") {
    if (alert.status !== "proposed") return { error: "Only a proposed alert can be approved." };
    // one public level at a time: the new approval replaces the one in force
    const { error: supersedeError } = await db.from("alerts").update({ status: "superseded" }).eq("status", "approved");
    if (supersedeError) return { error: `Could not replace the current alert: ${supersedeError.message}` };
    ({ error } = await db.from("alerts").update({ status: "approved", hold_reason: null, ...decided }).eq("id", id));
  } else if (decision === "hold") {
    if (alert.status !== "proposed") return { error: "Only a proposed alert can be held." };
    ({ error } = await db.from("alerts").update({ status: "held", hold_reason: reason, ...decided }).eq("id", id));
  } else if (decision === "end") {
    if (alert.status !== "approved") return { error: "Only the alert in force can be ended." };
    ({ error } = await db.from("alerts").update({ status: "superseded", ...decided }).eq("id", id));
  } else return { error: "Unknown decision." };
  if (error) return { error: `Could not save: ${error.message}` };

  await audit(m, `alert.${decision === "approve" ? "approved" : decision === "hold" ? "held" : "ended"}`, { type: "alert", id }, { level: alert.level, reason: reason || undefined, event_id: alert.event_id });
  revalidatePath("/cases");
  revalidatePath("/news");
  // FR-ALR-04: SMS to subscribers and relays, after the approver gets their answer
  if (decision !== "hold") {
    after(() => deliverAlert(id, decision === "approve" ? "alert" : "ended").catch((e) => console.error("[sms alert]", (e as Error).message)));
  }
  // the card moves list (or leaves) after a decision, so confirm at page level
  redirect(`/portal/alerts?done=${decision}`);
}

/**
 * An approver raises an alert directly, once a reliable body has confirmed the danger
 * (for example IRGM's station network or a field team). It is approved at once and goes
 * out like any approved alert: public status, phone notifications to every phone with
 * alerts on, SMS to subscribers and relays. Named and logged like every decision.
 */
export async function raiseAlert(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("decide_alerts");
  if ("error" in r) return r;
  const m = r.member;
  const level = str(fd, "level", 10);
  if (level !== "yellow" && level !== "red") return { error: "Choose Watch or Danger." };
  const { QUARTERS } = await import("@/lib/map/quarters");
  const picked = fd.getAll("areas").map(String);
  const areas = picked.includes("all") ? QUARTERS.map((q) => q.name) : QUARTERS.filter((q) => picked.includes(q.id)).map((q) => q.name);
  if (!areas.length) return { error: "Choose at least one area, or all of Fako." };
  const message = str(fd, "message", 300);
  if (message.length < 10) return { error: "Write the message people will read (at least a few words)." };
  const source = str(fd, "source", 200);
  if (source.length < 3) return { error: "Say who confirmed the danger." };
  if (fd.get("confirm") !== "yes") return { error: "Tick the box to confirm a reliable body verified this." };
  if (!m.org && !m.isSuperAdmin) return { error: "You are not in an organisation." };

  const session = await supabaseSession();
  const { error: supersedeError } = await session.from("alerts").update({ status: "superseded" }).eq("status", "approved");
  if (supersedeError) return { error: `Could not replace the current alert: ${supersedeError.message}` };
  const now = new Date().toISOString();
  const { data: row, error } = await supabaseAdmin()
    .from("alerts")
    .insert({ level, status: "approved", message, areas, proposed_at: now, decided_at: now, decided_by: m.id, decided_by_label: m.fullName, decided_by_org: m.org?.id ?? null })
    .select("id")
    .single();
  if (error || !row) return { error: `Could not save: ${error?.message ?? "no row"}` };
  await audit(m, "alert.raised", { type: "alert", id: row.id }, { level, areas: areas.length, confirmed_by: source });
  revalidatePath("/cases");
  revalidatePath("/news");
  after(() => deliverAlert(row.id, "alert").catch((e) => console.error("[alert raised]", (e as Error).message)));
  redirect("/portal/alerts?done=raised");
}

// ---------------------------------------------------------------- members (FR-ORG-11, FR-SA-02)

async function inviteAccount(orgId: string, email: string, fullName: string, roles: Role[]) {
  const admin = supabaseAdmin();
  let redirectTo: string;
  try {
    redirectTo = authCallbackUrl("/portal/set-password");
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Authentication email redirects are not configured." };
  }

  const invited = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  });
  if (invited.error || !invited.data.user) {
    const taken = /already|registered|exists/i.test(invited.error?.message ?? "");
    if (!taken) console.error("[auth invite]", invited.error?.code ?? "No user returned.");
    return { error: taken ? "An account with this email already exists." : "Could not send the invitation. Check Supabase Auth email settings and try again." };
  }

  const { error } = await admin.from("profiles").insert({ id: invited.data.user.id, organisation_id: orgId, full_name: fullName, roles });
  if (error) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(invited.data.user.id);
    console.error("[auth invite profile]", error.code);
    if (cleanupError) console.error("[auth invite cleanup]", cleanupError.code);
    return {
      error: cleanupError
        ? "The invitation profile failed and the new account could not be removed. Contact the platform administrator."
        : "Could not create the member profile. The pending invitation was removed; try again.",
    };
  }
  return { id: invited.data.user.id };
}

export async function createMember(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("manage_members");
  if ("error" in r) return r;
  const m = r.member;
  const email = str(fd, "email").toLowerCase();
  const fullName = str(fd, "fullName", 120);
  const roles = rolesFrom(fd);
  // an org admin adds people to their own organisation only; the super admin may choose
  const orgId = m.isSuperAdmin && str(fd, "orgId", 40) ? str(fd, "orgId", 40) : m.org?.id;
  if (!orgId) return { error: "Choose an organisation." };
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (fullName.length < 2) return { error: "Enter the person's name." };
  if (!roles.length) return { error: "Choose at least one role." };

  const res = await inviteAccount(orgId, email, fullName, roles);
  if ("error" in res) return { error: res.error };
  await audit(m, "member.created", { type: "profile", id: res.id }, { email, roles, organisation_id: orgId });
  revalidatePath("/portal/members");
  revalidatePath("/portal/admin");
  return { ok: `Invitation sent to ${email}. They must confirm their email and set a password before signing in.` };
}

/** The target must be in the actor's organisation (unless super admin) and must not be the actor. */
async function targetMember(m: Member, id: string) {
  if (id === m.id) return { error: "You cannot change your own account here." };
  const { data } = await supabaseAdmin().from("profiles").select("id,organisation_id,is_super_admin,full_name").eq("id", id).maybeSingle();
  if (!data) return { error: "Member not found." };
  if (!m.isSuperAdmin && (data.organisation_id !== m.org?.id || data.is_super_admin)) return { error: "You can only manage members of your own organisation." };
  return { target: data };
}

export async function updateMemberRoles(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("manage_members");
  if ("error" in r) return r;
  const t = await targetMember(r.member, str(fd, "memberId", 40));
  if ("error" in t) return { error: t.error };
  const roles = rolesFrom(fd);
  if (!roles.length) return { error: "Keep at least one role, or remove the member." };
  const { error } = await (await supabaseSession()).from("profiles").update({ roles }).eq("id", t.target.id);
  if (error) return { error: error.message };
  await audit(r.member, "member.roles_changed", { type: "profile", id: t.target.id }, { roles });
  revalidatePath("/portal/members");
  return { ok: "Roles saved." };
}

export async function removeMember(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("manage_members");
  if ("error" in r) return r;
  const t = await targetMember(r.member, str(fd, "memberId", 40));
  if ("error" in t) return { error: t.error };
  const { error } = await supabaseAdmin().auth.admin.deleteUser(t.target.id); // profile goes with it
  if (error) return { error: error.message };
  await audit(r.member, "member.removed", { type: "profile", id: t.target.id }, { name: t.target.full_name });
  revalidatePath("/portal/admin");
  // their row disappears, so confirm at page level
  redirect("/portal/members?done=removed");
}

// ---------------------------------------------------------------- sensors and seismoscope readings (FR-ING-04/05, FR-ORG-12)

const SENSOR_CODE = /^[A-Z0-9-]{2,12}$/;
const LOCAL_DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const MAX_CSV_BYTES = 256 * 1024;
const MAX_CSV_ROWS = 200;

/** Datetime-local inputs are explicitly Cameroon time (WAT, UTC+1). */
function cameroonTime(value: string) {
  const match = LOCAL_DATETIME.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const wallTime = Date.UTC(y, mo - 1, d, h, mi);
  const check = new Date(wallTime);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || check.getUTCHours() !== h || check.getUTCMinutes() !== mi) {
    return null;
  }
  return new Date(wallTime - 60 * 60_000).toISOString();
}

function asSensorRef(row: { id: string; code: string; kind: string; lat: number; lon: number; elevation_m: number | null }): SensorRef {
  return { id: row.id, code: row.code, kind: row.kind as SensorRef["kind"], lat: row.lat, lon: row.lon, elevation_m: row.elevation_m };
}

async function saveSeismoscopeRows(
  member: Member,
  rows: EvidenceInsert[],
  action: string,
  successMessage: string,
): Promise<FormState> {
  const session = await supabaseSession();
  const { error: saveError } = await session.from("evidence").insert(rows);
  if (saveError) return { error: `Could not save the seismoscope reading: ${saveError.message}` };

  const issues: string[] = [];
  const latestBySensor = new Map<string, number>();
  for (const row of rows) {
    const code = String(row.source_ref ?? "");
    const latest = Date.parse(row.t_latest);
    latestBySensor.set(code, Math.max(latestBySensor.get(code) ?? 0, latest));
  }
  const admin = supabaseAdmin();
  for (const [code, latest] of latestBySensor) {
    const at = new Date(Math.min(latest, Date.now())).toISOString();
    const { error } = await admin
      .from("sensors")
      .update({ last_data_at: at })
      .eq("code", code)
      .eq("organisation_id", member.org!.id)
      .neq("status", "maintenance")
      .or(`last_data_at.is.null,last_data_at.lt.${at}`);
    if (error) issues.push(`sensor heartbeat was not updated (${code})`);
  }

  const times = rows.flatMap((row) => [Date.parse(row.t_earliest), Date.parse(row.t_latest)]);
  try {
    await runFusion(Math.min(...times), Math.max(...times), action);
  } catch (error) {
    issues.push(`event scoring failed (${error instanceof Error ? error.message : "unknown error"})`);
  }
  try {
    await audit(
      member,
      action,
      rows.length === 1 ? { type: "evidence", id: rows[0].id } : { type: "sensor", id: String(rows[0].sensor_id ?? "") },
      { count: rows.length, sensor_codes: [...latestBySensor.keys()] },
    );
  } catch (error) {
    issues.push(`audit logging failed (${error instanceof Error ? error.message : "unknown error"})`);
  }

  revalidatePath("/portal/sensors");
  revalidatePath("/portal/map");
  revalidatePath("/cases");
  if (issues.length) return { error: `Reading was saved, but ${issues.join("; ")}. Please contact an analyst.` };
  return { ok: successMessage };
}

export async function registerSensor(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("manage_sensors");
  if ("error" in r) return r;
  const member = r.member;
  if (!member.org) return { error: "Your account is not linked to an organisation." };

  const code = str(fd, "code", 12).toUpperCase();
  const kind = str(fd, "kind", 20);
  const name = str(fd, "name", 120);
  const lat = Number(str(fd, "lat", 32));
  const lon = Number(str(fd, "lon", 32));
  const elevationRaw = str(fd, "elevationM", 32);
  const elevation = elevationRaw ? Number(elevationRaw) : null;
  const custodianId = str(fd, "custodianId", 40) || null;
  if (!SENSOR_CODE.test(code)) return { error: "Use a 2–12 character code with letters, numbers or hyphens." };
  if (kind !== "station" && kind !== "seismoscope") return { error: "Choose a station or seismoscope." };
  if (name.length < 2) return { error: "Enter the instrument name." };
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { error: "Enter valid latitude and longitude." };
  if (elevation !== null && !Number.isFinite(elevation)) return { error: "Elevation must be a number." };

  const admin = supabaseAdmin();
  const { data: settingRows, error: settingsError } = await admin.from("settings").select("key,value").eq("key", "map_area");
  if (settingsError) return { error: `Could not load the monitored area: ${settingsError.message}` };
  const area = configFromSettings(settingRows ?? []).mapArea;
  if (lat < area.min_lat || lat > area.max_lat || lon < area.min_lon || lon > area.max_lon) {
    return { error: "The sensor location must be inside the configured Fako monitoring area." };
  }

  if (custodianId) {
    const { data: custodian, error } = await admin
      .from("profiles")
      .select("id,roles")
      .eq("id", custodianId)
      .eq("organisation_id", member.org.id)
      .maybeSingle();
    if (error) return { error: `Could not verify the custodian: ${error.message}` };
    if (!custodian || !custodian.roles?.includes("custodian")) return { error: "Choose a custodian from this organisation." };
    if (kind !== "seismoscope") return { error: "Only seismoscopes can be assigned a custodian." };
  }

  const { data, error } = await (await supabaseSession())
    .from("sensors")
    .insert({
      code,
      kind,
      name,
      lat,
      lon,
      elevation_m: elevation,
      organisation_id: member.org.id,
      custodian_id: custodianId,
    })
    .select("id")
    .single();
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "A sensor with this code is already registered." : `Could not register the sensor: ${error.message}` };

  try {
    await audit(member, "sensor.registered", { type: "sensor", id: data.id }, { code, kind, custodian_id: custodianId });
  } catch (auditError) {
    return { error: `Sensor registered, but the audit log failed: ${auditError instanceof Error ? auditError.message : "unknown error"}` };
  }
  revalidatePath("/portal/sensors");
  revalidatePath("/portal/map");
  return { ok: `${code} registered.` };
}

export async function assignSensorCustodian(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("manage_sensors");
  if ("error" in r) return r;
  const member = r.member;
  if (!member.org) return { error: "Your account is not linked to an organisation." };

  const sensorId = str(fd, "sensorId", 40);
  const custodianId = str(fd, "custodianId", 40) || null;
  const admin = supabaseAdmin();
  const { data: sensor, error: sensorError } = await admin
    .from("sensors")
    .select("id,code,kind")
    .eq("id", sensorId)
    .eq("organisation_id", member.org.id)
    .maybeSingle();
  if (sensorError) return { error: `Could not load the sensor: ${sensorError.message}` };
  if (!sensor) return { error: "Sensor not found in your organisation." };
  if (custodianId && sensor.kind !== "seismoscope") return { error: "Only seismoscopes can be assigned a custodian." };
  if (custodianId) {
    const { data: custodian, error } = await admin
      .from("profiles")
      .select("id,roles")
      .eq("id", custodianId)
      .eq("organisation_id", member.org.id)
      .maybeSingle();
    if (error) return { error: `Could not verify the custodian: ${error.message}` };
    if (!custodian || !custodian.roles?.includes("custodian")) return { error: "Choose a custodian from this organisation." };
  }

  const { error } = await (await supabaseSession())
    .from("sensors")
    .update({ custodian_id: custodianId })
    .eq("id", sensor.id)
    .eq("organisation_id", member.org.id);
  if (error) return { error: `Could not assign the custodian: ${error.message}` };
  try {
    await audit(member, "sensor.custodian_assigned", { type: "sensor", id: sensor.id }, { custodian_id: custodianId });
  } catch (auditError) {
    return { error: `Assignment saved, but the audit log failed: ${auditError instanceof Error ? auditError.message : "unknown error"}` };
  }
  revalidatePath("/portal/sensors");
  return { ok: `Custodian assignment saved for ${sensor.code}.` };
}

export async function submitSeismoscopeReading(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("submit_seismoscope_readings");
  if ("error" in r) return r;
  const member = r.member;
  if (!member.org) return { error: "Your account is not linked to an organisation." };

  const instrument = str(fd, "instrument", 12).toUpperCase();
  const readAt = cameroonTime(str(fd, "readAt", 32));
  const previousReadAt = cameroonTime(str(fd, "previousReadAt", 32));
  const peakMm = str(fd, "peakMm", 32);
  const directionDeg = str(fd, "directionDeg", 32);
  if (!readAt || !previousReadAt) return { error: "Enter both reading times in Cameroon local time." };
  const session = await supabaseSession();
  const { data: sensor, error } = await session
    .from("sensors")
    .select("id,code,kind,lat,lon,elevation_m")
    .eq("code", instrument)
    .eq("kind", "seismoscope")
    .eq("organisation_id", member.org.id)
    .eq("custodian_id", member.id)
    .maybeSingle();
  if (error) return { error: `Could not load your assigned seismoscope: ${error.message}` };
  if (!sensor) return { error: "That seismoscope is not assigned to your account." };
  const result = seismoscopeReading(
    {
      id: randomUUID(),
      instrument,
      read_at: readAt,
      previous_read_at: previousReadAt,
      peak_mm: peakMm,
      direction_deg: directionDeg,
      clock_source: "manual",
      channel: "portal",
    },
    new Map([[sensor.code, asSensorRef(sensor)]]),
  );
  if (!result.ok) return { error: result.error };
  return saveSeismoscopeRows(member, [result.row], "seismoscope.reading_submitted", "Reading saved and event scoring refreshed.");
}

export async function importSeismoscopeCsv(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("submit_seismoscope_readings");
  if ("error" in r) return r;
  const member = r.member;
  if (!member.org) return { error: "Your account is not linked to an organisation." };

  const file = fd.get("csv");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a CSV file." };
  if (!file.name.toLowerCase().endsWith(".csv") || file.size > MAX_CSV_BYTES) return { error: "Choose a .csv file no larger than 256 KB." };
  const items = parseCsv(await file.text());
  if (!items.length) return { error: "The CSV needs a header row and at least one reading." };
  if (items.length > MAX_CSV_ROWS) return { error: `Import at most ${MAX_CSV_ROWS} readings at a time.` };

  const session = await supabaseSession();
  const { data: sensors, error: sensorsError } = await session
    .from("sensors")
    .select("id,code,kind,lat,lon,elevation_m")
    .eq("kind", "seismoscope")
    .eq("organisation_id", member.org.id)
    .eq("custodian_id", member.id);
  if (sensorsError) return { error: `Could not load your assigned seismoscopes: ${sensorsError.message}` };
  const sensorMap = new Map((sensors ?? []).map((s) => [s.code, asSensorRef(s)]));
  const rows: EvidenceInsert[] = [];
  const rejected: string[] = [];
  items.forEach((item, index) => {
    const result = seismoscopeReading({ ...item, channel: "portal" }, sensorMap);
    if (result.ok) rows.push(result.row);
    else rejected.push(`row ${index + 2}: ${result.error}`);
  });
  if (rejected.length) return { error: `No rows were imported. ${rejected.slice(0, 5).join("; ")}${rejected.length > 5 ? `; and ${rejected.length - 5} more errors` : ""}` };

  const uniqueRows = [...new Map(rows.map((row) => [row.id, row])).values()];
  const { data: existing, error: existingError } = await supabaseAdmin().from("evidence").select("id").in("id", uniqueRows.map((row) => row.id));
  if (existingError) return { error: `Could not check for duplicate readings: ${existingError.message}` };
  const existingIds = new Set((existing ?? []).map((row) => row.id));
  const newRows = uniqueRows.filter((row) => !existingIds.has(row.id));
  if (!newRows.length) return { ok: "No new readings; these CSV rows were already received." };
  return saveSeismoscopeRows(member, newRows, "seismoscope.csv_imported", `${newRows.length} reading${newRows.length === 1 ? "" : "s"} imported and event scoring refreshed.`);
}

export async function importRelayBundle(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("import_relay");
  if ("error" in r) return r;
  const member = r.member;
  if (!member.org) return { error: "Your account is not linked to an organisation." };

  const file = fd.get("relayFile");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an AFKO relay file." };
  if (!file.name.toLowerCase().endsWith(".json") || file.size > RELAY_MAX_FILE_BYTES) {
    return { error: "Choose a .json relay file no larger than 900 KB." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    return { error: "The relay file is not valid JSON." };
  }
  if (!isRecord(parsed)) return { error: "The relay file has an invalid format." };
  if (
    parsed.version !== RELAY_BUNDLE_VERSION ||
    typeof parsed.deviceId !== "string" ||
    !UUID.test(parsed.deviceId) ||
    typeof parsed.exportedAt !== "string" ||
    !Number.isFinite(Date.parse(parsed.exportedAt)) ||
    !Array.isArray(parsed.reports) ||
    parsed.reports.length === 0 ||
    parsed.reports.length > RELAY_MAX_REPORTS ||
    typeof parsed.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/i.test(parsed.sha256)
  ) {
    return { error: "The relay file is missing required fields or exceeds the 100-report limit." };
  }

  const reports: ReportPayload[] = [];
  const reportIds = new Set<string>();
  for (const [index, candidate] of parsed.reports.entries()) {
    const problem = checkReport(candidate);
    if (problem) return { error: `Report ${index + 1}: ${problem}` };
    const report = candidate as ReportPayload;
    if (report.deviceId !== parsed.deviceId) return { error: `Report ${index + 1} does not match the relay device ID.` };
    if (reportIds.has(report.id)) return { error: "The relay file contains a repeated report ID." };
    reportIds.add(report.id);
    reports.push(report);
  }

  const content = {
    version: RELAY_BUNDLE_VERSION,
    deviceId: parsed.deviceId,
    exportedAt: parsed.exportedAt,
    reports,
  };
  const expectedHash = createHash("sha256").update(canonicalJson(content)).digest();
  const actualHash = Buffer.from(parsed.sha256, "hex");
  if (actualHash.length !== expectedHash.length || !timingSafeEqual(actualHash, expectedHash)) {
    return { error: "The relay file failed its integrity check. Do not import it." };
  }

  const db = supabaseAdmin();
  const { data: existing, error: existingError } = await db.from("evidence").select("id").in("id", reports.map((report) => report.id));
  if (existingError) return { error: `Could not check for duplicate reports: ${existingError.message}` };
  const existingIds = new Set((existing ?? []).map((row) => row.id));
  const newReports = reports.filter((report) => !existingIds.has(report.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const reporterHashes = [...new Set(newReports.map((report) => reporterHash(report.deviceId)))];
  const previousByReporter = new Map<string, string>();

  if (reporterHashes.length) {
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const { data: recent, error: recentError } = await db
      .from("evidence")
      .select("id,reporter_hash,received_at")
      .eq("source", "report")
      .in("reporter_hash", reporterHashes)
      .gte("received_at", since)
      .order("received_at", { ascending: false });
    if (recentError) return { error: `Could not check recent reports: ${recentError.message}` };
    for (const row of recent ?? []) {
      if (row.reporter_hash && !previousByReporter.has(row.reporter_hash)) previousByReporter.set(row.reporter_hash, row.id);
    }
  }

  const rows = newReports.map((report) => {
    const hash = reporterHash(report.deviceId);
    const row = reportEvidence(report, hash, previousByReporter.get(hash) ?? null, "relay");
    previousByReporter.set(hash, report.id);
    return row;
  });

  let insertedIds = new Set<string>();
  if (rows.length) {
    const { data: inserted, error } = await db.from("evidence").upsert(rows, { onConflict: "id", ignoreDuplicates: true }).select("id");
    if (error) return { error: `Could not import relay reports: ${error.message}` };
    insertedIds = new Set((inserted ?? []).map((row) => row.id));
  }

  const importedRows = rows.filter((row) => insertedIds.has(row.id));
  const duplicates = reports.length - importedRows.length;
  const issues: string[] = [];

  if (importedRows.length) {
    const times = importedRows.flatMap((row) => [Date.parse(row.t_earliest), Date.parse(row.t_latest)]);
    try {
      await runFusion(Math.min(...times), Math.max(...times), "relay file import");
    } catch (error) {
      issues.push(`event scoring failed (${error instanceof Error ? error.message : "unknown error"})`);
    }
  }

  try {
    await audit(member, "relay.file_imported", undefined, { imported: importedRows.length, duplicates, version: RELAY_BUNDLE_VERSION });
  } catch (error) {
    issues.push(`audit logging failed (${error instanceof Error ? error.message : "unknown error"})`);
  }

  revalidatePath("/portal/map");
  revalidatePath("/portal/relay");
  revalidatePath("/cases");
  const message = importedRows.length
    ? `${importedRows.length} report${importedRows.length === 1 ? "" : "s"} imported; ${duplicates} already received.`
    : "No new reports; all reports in this file were already received.";
  if (issues.length) return { error: `${message} However, ${issues.join("; ")}. Please contact an analyst.` };
  return { ok: `${message} Event scoring refreshed.` };
}

// ---------------------------------------------------------------- organisations (FR-SA-01..03)

const PERMS = ["verified", "suspended", "can_view_combined", "can_approve_alerts", "can_publish_news"] as const;

export async function createOrganisation(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("super_admin");
  if ("error" in r) return r;
  const name = str(fd, "name", 120);
  const shortName = str(fd, "shortName", 24);
  if (name.length < 3 || shortName.length < 2) return { error: "Enter the full name and a short name." };
  const adminEmail = str(fd, "adminEmail").toLowerCase();
  const adminName = str(fd, "adminName", 120);
  if (adminEmail && !EMAIL.test(adminEmail)) return { error: "The first admin's email is not valid." };
  if (adminEmail && adminName.length < 2) return { error: "Enter the first admin's name." };

  const row = Object.fromEntries(PERMS.filter((p) => p !== "suspended").map((p) => [p, fd.get(p) === "on"]));
  const KINDS = ["ministry", "research", "university", "hospital", "school", "ngo", "council", "other"];
  const kind = KINDS.includes(str(fd, "kind", 20)) ? str(fd, "kind", 20) : "other";
  const about = str(fd, "about", 300) || null;
  const { data, error } = await (await supabaseSession())
    .from("organisations")
    .insert({ name, short_name: shortName, kind, about, ...row })
    .select("id")
    .single();
  if (error) return { error: /duplicate|unique/i.test(error.message) ? "An organisation with this name already exists." : error.message };
  await audit(r.member, "organisation.created", { type: "organisation", id: data.id }, { name, kind, ...row });

  if (adminEmail) {
    const res = await inviteAccount(data.id, adminEmail, adminName, ["org_admin"]);
    if ("error" in res) return { error: `Organisation created, but the first admin was not: ${res.error}` };
    await audit(r.member, "member.created", { type: "profile", id: res.id }, { email: adminEmail, roles: ["org_admin"], organisation_id: data.id });
  }
  revalidatePath("/portal/admin");
  return { ok: adminEmail ? `${shortName} created. An invitation was sent to ${adminEmail}.` : `${shortName} created.` };
}

export async function updateOrganisation(_: FormState, fd: FormData): Promise<FormState> {
  const r = await memberFor("super_admin");
  if ("error" in r) return r;
  const id = str(fd, "orgId", 40);
  const field = str(fd, "field", 30) as (typeof PERMS)[number];
  if (!PERMS.includes(field)) return { error: "Unknown setting." };
  if (field === "suspended" && id === r.member.org?.id) return { error: "You cannot suspend your own organisation." };
  const value = fd.get("value") === "true";
  const { error } = await (await supabaseSession()).from("organisations").update({ [field]: value }).eq("id", id);
  if (error) return { error: error.message };
  await audit(r.member, "organisation.updated", { type: "organisation", id }, { [field]: value });
  revalidatePath("/portal/admin");
  return { ok: "Saved." };
}
