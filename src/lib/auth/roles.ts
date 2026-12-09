/**
 * Roles and permissions (SRS 2.2, FR-ORG-02, FR-SA-03). Safe to import anywhere.
 */
export const ROLES = ["org_admin", "analyst", "approver", "comms_officer", "custodian", "responder", "field_team"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  org_admin: "Organisation admin",
  analyst: "Analyst",
  approver: "Approver",
  comms_officer: "Communications officer",
  custodian: "Seismoscope custodian",
  responder: "Responder",
  field_team: "Field team",
};

export const ROLE_HELP: Record<Role, string> = {
  org_admin: "Adds and removes members of this organisation",
  analyst: "Sees combined data and reviews events",
  approver: "Approves or holds public alert levels",
  comms_officer: "Publishes news, verdicts and rumour checks",
  custodian: "Enters seismoscope readings for their site",
  responder: "Sees the responder view in the field",
  field_team: "Shares location while on a field task",
};

/** Organisation permissions the super admin sets (FR-SA-03). */
export const ORG_PERMS = [
  { field: "can_view_combined", label: "View combined data" },
  { field: "can_approve_alerts", label: "Approve alerts" },
  { field: "can_publish_news", label: "Publish news" },
  { field: "verified", label: "Verified badge" },
] as const;

export type Member = {
  id: string;
  email: string;
  fullName: string;
  roles: Role[];
  isSuperAdmin: boolean;
  org: {
    id: string;
    name: string;
    shortName: string;
    verified: boolean;
    suspended: boolean;
    canViewCombined: boolean;
    canApproveAlerts: boolean;
    canPublishNews: boolean;
  } | null;
};

export type Ability =
  | "view_map"
  | "view_responder"
  | "decide_alerts"
  | "manage_members"
  | "super_admin"
  | "publish_verdict"
  | "publish_news"
  | "view_sms"
  | "view_sensors"
  | "manage_sensors"
  | "submit_seismoscope_readings"
  | "import_relay"
  | "notify_staff"
  | "run_simulation";

/** What a member may do: their role AND their organisation's permission (both are needed). */
export function can(m: Member, ability: Ability): boolean {
  // the AFKO operator runs the system but never issues public alerts (SRS 2.2, FR-ALR-02)
  // and never speaks for another organisation: verdicts and news need the real role
  if (
    m.isSuperAdmin &&
    ![
      "view_responder",
      "decide_alerts",
      "publish_verdict",
      "publish_news",
      "view_sensors",
      "manage_sensors",
      "submit_seismoscope_readings",
      "import_relay",
    ].includes(ability)
  )
    return true;
  const org = m.org;
  if (!org || org.suspended) return false;
  const has = (r: Role) => m.roles.includes(r);
  switch (ability) {
    case "view_map":
      return org.canViewCombined && (has("analyst") || has("approver") || has("org_admin") || has("responder"));
    case "view_responder":
      return has("responder");
    case "decide_alerts":
      return org.canApproveAlerts && has("approver");
    case "manage_members":
      return has("org_admin");
    case "publish_verdict":
      return org.canViewCombined && (has("analyst") || has("comms_officer"));
    case "publish_news":
      return org.canPublishNews && has("comms_officer");
    case "view_sms":
      return org.canApproveAlerts && (has("approver") || has("org_admin"));
    case "view_sensors":
      return has("org_admin") || has("custodian");
    case "manage_sensors":
      return has("org_admin");
    case "submit_seismoscope_readings":
      return has("custodian");
    case "import_relay":
      return org.canViewCombined && (has("analyst") || has("org_admin"));
    case "notify_staff":
      // AFKO hands warnings to the right people; analysts and admins of organisations that see combined data may too
      return org.canViewCombined && (has("analyst") || has("org_admin"));
    case "run_simulation":
      // a sandbox: Ndemi makes test data and the engine scores it; nothing reaches the public
      return org.canViewCombined && (has("analyst") || has("org_admin") || has("approver"));
    case "super_admin":
      return false;
  }
}
