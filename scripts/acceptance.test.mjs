import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

async function loadTypeScript(path) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText, diagnostics } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
  });
  const errors = diagnostics.filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error);
  if (errors.length) throw new Error(ts.formatDiagnostics(errors, {
    getCanonicalFileName: (fileName) => fileName,
    getCurrentDirectory: () => process.cwd(),
    getNewLine: () => "\n",
  }));
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const [{ can }, { authCallbackUrl }] = await Promise.all([
  loadTypeScript("../src/lib/auth/roles.ts"),
  loadTypeScript("../src/lib/auth/redirect-url.ts"),
]);

function member(roles, orgOverrides = {}, isSuperAdmin = false) {
  return {
    id: "acceptance-user",
    email: "acceptance@example.invalid",
    fullName: "Acceptance user",
    roles,
    isSuperAdmin,
    org: {
      id: "acceptance-org",
      name: "Acceptance organisation",
      shortName: "TEST",
      verified: true,
      suspended: false,
      canViewCombined: true,
      canApproveAlerts: true,
      canPublishNews: true,
      ...orgOverrides,
    },
  };
}

function withEnv(values, callback) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value == null) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("authentication callbacks use the local development origin and portal-only destinations", () => {
  withEnv({ NODE_ENV: "development", APP_SITE_URL: null }, () => {
    const callback = new URL(authCallbackUrl("/portal/set-password"));
    assert.equal(callback.origin, "http://localhost:3000");
    assert.equal(callback.pathname, "/auth/callback");
    assert.equal(callback.searchParams.get("next"), "/portal/set-password");
    assert.throws(() => authCallbackUrl("https://outside.example/portal"));
    assert.throws(() => authCallbackUrl("/news"));
    // Google sign-in returns to the portal home
    assert.equal(new URL(authCallbackUrl("/portal")).searchParams.get("next"), "/portal");
    assert.throws(() => authCallbackUrl("/portalx"));
  });
});

test("production authentication callbacks require the configured HTTPS origin", () => {
  withEnv({ NODE_ENV: "production", APP_SITE_URL: null }, () => {
    assert.throws(() => authCallbackUrl("/portal"));
  });
  withEnv({ NODE_ENV: "production", APP_SITE_URL: "http://afko.example" }, () => {
    assert.throws(() => authCallbackUrl("/portal"));
  });
  withEnv({ NODE_ENV: "production", APP_SITE_URL: "https://afko.example" }, () => {
    assert.equal(new URL(authCallbackUrl("/portal/alerts")).origin, "https://afko.example");
  });
});

test("organisation admins manage members and sensors but cannot approve or publish", () => {
  const admin = member(["org_admin"]);
  assert.equal(can(admin, "manage_members"), true);
  assert.equal(can(admin, "manage_sensors"), true);
  assert.equal(can(admin, "decide_alerts"), false);
  assert.equal(can(admin, "publish_news"), false);
});

test("analysts review and publish verdicts but cannot approve alerts", () => {
  const analyst = member(["analyst"]);
  assert.equal(can(analyst, "view_map"), true);
  assert.equal(can(analyst, "import_relay"), true);
  assert.equal(can(analyst, "publish_verdict"), true);
  assert.equal(can(analyst, "decide_alerts"), false);
  assert.equal(can(analyst, "manage_members"), false);
});

test("approvers can decide alerts only when their organisation permits it", () => {
  assert.equal(can(member(["approver"]), "decide_alerts"), true);
  assert.equal(can(member(["approver"], { canApproveAlerts: false }), "decide_alerts"), false);
  assert.equal(can(member(["approver"]), "publish_news"), false);
});

test("communications officers publish news and rumour checks but cannot approve alerts", () => {
  assert.equal(can(member(["comms_officer"]), "publish_news"), true);
  assert.equal(can(member(["comms_officer"]), "publish_verdict"), true);
  assert.equal(can(member(["comms_officer"], { canPublishNews: false }), "publish_news"), false);
  assert.equal(can(member(["comms_officer"]), "decide_alerts"), false);
});

test("custodians and responders receive only their operational capabilities", () => {
  const custodian = member(["custodian"]);
  assert.equal(can(custodian, "view_sensors"), true);
  assert.equal(can(custodian, "submit_seismoscope_readings"), true);
  assert.equal(can(custodian, "manage_sensors"), false);
  assert.equal(can(custodian, "view_map"), false);

  const responder = member(["responder"]);
  assert.equal(can(responder, "view_responder"), true);
  assert.equal(can(responder, "view_map"), true);
  assert.equal(can(responder, "decide_alerts"), false);
});

test("suspended organisations and the system super-admin cannot issue organisation verdicts or alerts", () => {
  assert.equal(can(member(["approver"], { suspended: true }), "decide_alerts"), false);
  const superAdmin = member([], {}, true);
  assert.equal(can(superAdmin, "super_admin"), true);
  assert.equal(can(superAdmin, "decide_alerts"), false);
  assert.equal(can(superAdmin, "publish_verdict"), false);
  assert.equal(can(superAdmin, "publish_news"), false);
});
