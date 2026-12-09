import "server-only";
import { aiConfigured, gemini } from "@/lib/ai/gemini";
import { configFromSettings } from "@/lib/fusion/config";
import { fuse, type FusedEvent, type Sensor } from "@/lib/fusion/engine";
import { QUARTERS } from "@/lib/map/quarters";
import { supabaseAdmin } from "@/lib/supabase/server";
import { builtInPlan, CHANNELS, cleanPlan, KIND_LABEL, KINDS, synthesise, type OrgInfo, type PastRun, type Plan } from "./scenario";

/** Gemini answers with JSON in exactly this shape (OpenAPI subset). */
const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" },
    story: { type: "STRING" },
    kind: { type: "STRING", enum: [...KINDS] },
    near_quarter: { type: "STRING", enum: QUARTERS.map((q) => q.id) },
    offset_km: { type: "NUMBER" },
    direction_deg: { type: "NUMBER" },
    magnitude: { type: "NUMBER" },
    depth_km: { type: "NUMBER" },
    stations_offline: { type: "ARRAY", items: { type: "STRING" } },
    seismoscopes_disagree: { type: "ARRAY", items: { type: "STRING" } },
    reports: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { quarter_id: { type: "STRING", enum: QUARTERS.map((q) => q.id) }, count: { type: "INTEGER" }, channel: { type: "STRING", enum: [...CHANNELS] } },
        required: ["quarter_id", "count", "channel"],
      },
    },
    org_observations: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { quarter_id: { type: "STRING", enum: QUARTERS.map((q) => q.id) }, text: { type: "STRING" }, mmi: { type: "NUMBER" } },
        required: ["quarter_id", "text", "mmi"],
      },
    },
    expected_outcome: { type: "STRING" },
  },
  required: ["title", "story", "kind", "near_quarter", "offset_km", "direction_deg", "magnitude", "depth_km", "stations_offline", "seismoscopes_disagree", "reports", "org_observations", "expected_outcome"],
};

const ORG_KIND: Record<string, string> = {
  ministry: "a government ministry or civil protection body (field teams, district officers, chiefs)",
  research: "a geological research institute (seismic stations, volcano observers)",
  university: "a university (seismoscopes in schools, students and staff in Buea)",
  hospital: "a hospital or health service (staff and patients who felt shaking, injuries, facility checks)",
  school: "a school (teachers and pupils, a seismoscope, drills)",
  ngo: "an NGO or Red Cross team (volunteers in quarters)",
  council: "a council (quarter heads, council staff)",
  other: "an organisation working around Mount Cameroon",
};

async function aiPlan(org: OrgInfo, sensors: Sensor[], history: PastRun[]): Promise<Plan> {
  const net = sensors
    .filter((s) => !/^TEST-/.test(s.code))
    .map((s) => `${s.kind} ${s.code} (${s.name}) ${s.status}`)
    .join("; ");
  const past = history.length
    ? history.map((h, i) => `${i + 1}. ${h.kind} near ${h.near_quarter}, M${h.magnitude} → ${h.status}, confidence ${h.confidence}`).join("\n")
    : "none yet";
  const text = await gemini({
    system:
      "You are Ndemi, AFKO's assistant, making realistic TEST data for a training simulation of AFKO, the Mount Cameroon (Fako) monitoring system. Nothing you make is real or published. Answer only with the JSON asked for.",
    turns: [
      {
        role: "user",
        text: `Make one new scenario as seen by ${org.short_name} (${org.name}), which is ${ORG_KIND[org.kind] ?? ORG_KIND.other}.${org.about ? ` About them: ${org.about.replace(/[.\s]+$/, "")}.` : ""}
Combine several sources: station readings, seismoscopes, reports from people by web, SMS, USSD, community relays and phone shake sensors, and ${org.short_name}'s own field observations (org_observations, written as their staff would note them).
Sensor network: ${net}.
Quarters: ${QUARTERS.map((q) => `${q.id} (${q.name}, ${q.town})`).join(", ")}.
Kinds: felt_earthquake (instruments and people agree), small_quake_not_felt (instruments only, few or no reports), felt_without_instruments (people feel it, no station sees it), prank_burst (many identical strong reports from one quarter in minutes, nothing else), instrument_noise (one station glitch).
Earlier simulations for ${org.short_name} (do NOT repeat them; change the kind, place, size, channels or broken sensors):
${past}
Rules: magnitude 0.5 to 5.5 (Mount Cameroon events are usually 1.5 to 4); depth 2 to 15 km; offset_km 0 to 12 from near_quarter; at most 40 reports per quarter and 150 in total; stations_offline and seismoscopes_disagree use the codes above; 0 to 4 org_observations; expected_outcome: one sentence on what AFKO should conclude.`,
      },
    ],
    temperature: 1,
    maxTokens: 2000,
    json: PLAN_SCHEMA,
    timeoutMs: 45_000,
  });
  return cleanPlan(JSON.parse(text), sensors);
}

export type SimResult = {
  outcome: string;
  publicStatus: string;
  confidence: number;
  band: "High" | "Medium" | "Low";
  S: number;
  K: number;
  P: number;
  stationsTriggered: number;
  stationsWorking: number;
  seismoscopesAgree: number;
  seismoscopesWithReading: number;
  reportsCounted: number;
  quarters: number;
  proposedLevel: "green" | "yellow" | "red" | null;
  magnitude: number | null;
  maxMmi: number | null;
  area: string;
  lowQuality: number;
  events: number;
  offlineSensors: string[];
  /** other groups the engine found (for example far-away reports it did not join to the event) */
  others: { status: string; confidence: number; items: number; area: string }[];
};

function resultOf(events: FusedEvent[], bands: { high: number; medium: number }): SimResult {
  // the event the engine is most sure of is the outcome; weaker groups are listed beside it
  const sorted = [...events].sort((a, b) => b.confidence - a.confidence || b.memberIds.length - a.memberIds.length);
  const main = sorted[0];
  const others = sorted.slice(1, 6).map((e) => ({ status: e.status, confidence: e.confidence, items: e.memberIds.length, area: e.area }));
  if (!main) {
    return { outcome: "Nothing to score", publicStatus: "Hidden", confidence: 0, band: "Low", S: 0, K: 0, P: 0, stationsTriggered: 0, stationsWorking: 0, seismoscopesAgree: 0, seismoscopesWithReading: 0, reportsCounted: 0, quarters: 0, proposedLevel: null, magnitude: null, maxMmi: null, area: "Fako", lowQuality: 0, events: 0, offlineSensors: [], others: [] };
  }
  const b = main.breakdown as Record<string, number>;
  return {
    outcome: main.status,
    publicStatus: main.publicStatus,
    confidence: main.confidence,
    band: main.confidence >= bands.high ? "High" : main.confidence >= bands.medium ? "Medium" : "Low",
    S: b.S ?? 0,
    K: b.K ?? 0,
    P: b.P ?? 0,
    stationsTriggered: b.stationsTriggered ?? 0,
    stationsWorking: b.stationsWorking ?? 0,
    seismoscopesAgree: b.seismoscopesAgree ?? 0,
    seismoscopesWithReading: b.seismoscopesWithReading ?? 0,
    reportsCounted: b.reportsCounted ?? 0,
    quarters: b.quarters ?? 0,
    proposedLevel: main.proposedLevel,
    magnitude: main.magnitude,
    maxMmi: main.maxMmi,
    area: main.area,
    lowQuality: Object.values(main.evidenceQuality).filter((q) => q.quality === "low").length,
    events: events.length,
    offlineSensors: main.offlineSensors.map((s) => s.code),
    others,
  };
}

export type SimRun = { id: string; createdAt: string; by: string | null; generator: "ndemi" | "built_in"; plan: Plan; summary: ReturnType<typeof synthesise>["summary"]; result: SimResult; note?: string };

/** One simulation for one organisation: plan → synthetic evidence → engine → saved run. Touches no live data. */
export async function runSimulation(orgId: string, by: { id: string; label: string }): Promise<SimRun> {
  const db = supabaseAdmin();
  const [{ data: org }, { data: sens }, { data: sett }, { data: past }] = await Promise.all([
    db.from("organisations").select("id,short_name,name,kind,about").eq("id", orgId).maybeSingle(),
    db.from("sensors").select("id,kind,code,name,lat,lon,status,last_data_at"),
    db.from("settings").select("key,value"),
    db.from("simulation_runs").select("plan,result").eq("organisation_id", orgId).order("created_at", { ascending: false }).limit(8),
  ]);
  if (!org) throw new Error("Organisation not found.");
  const sensors: Sensor[] = (sens ?? []).map((s) => ({ id: s.id, kind: s.kind, code: s.code, name: s.name, lat: s.lat, lon: s.lon, status: s.status, lastDataAt: s.last_data_at ? Date.parse(s.last_data_at) : Date.now() - 60_000 }));
  const cfg = configFromSettings((sett ?? []) as { key: string; value: Record<string, unknown> }[]);
  const history: PastRun[] = (past ?? []).map((r) => ({
    kind: (r.plan as Plan).kind,
    near_quarter: (r.plan as Plan).near_quarter,
    magnitude: (r.plan as Plan).magnitude,
    status: (r.result as SimResult).outcome,
    confidence: (r.result as SimResult).confidence,
  }));

  let generator: SimRun["generator"] = "built_in";
  let note: string | undefined;
  let plan: Plan;
  if (aiConfigured()) {
    try {
      plan = await aiPlan(org as OrgInfo, sensors, history);
      generator = "ndemi";
    } catch (e) {
      note = `Ndemi could not make the data (${(e as Error).message}); the built-in generator was used.`;
      plan = builtInPlan(org as OrgInfo, sensors, history);
    }
  } else plan = builtInPlan(org as OrgInfo, sensors, history);

  const { evidence, sensors: net, summary } = synthesise(plan, sensors);
  const events = fuse(evidence, net, cfg);
  const result = resultOf(events, cfg.confidenceBands);
  const { data: row, error } = await db
    .from("simulation_runs")
    .insert({ organisation_id: orgId, created_by: by.id, created_by_label: by.label, generator, plan, summary, result })
    .select("id,created_at")
    .single();
  if (error) throw new Error(`Could not save the run: ${error.message}`);
  return { id: row.id, createdAt: row.created_at, by: by.label, generator, plan, summary, result, note };
}

export async function recentRuns(orgId: string, limit = 10): Promise<SimRun[]> {
  const { data } = await supabaseAdmin()
    .from("simulation_runs")
    .select("id,created_at,created_by_label,generator,plan,summary,result")
    .eq("organisation_id", orgId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []).map((r) => ({ id: r.id, createdAt: r.created_at, by: r.created_by_label, generator: r.generator, plan: r.plan, summary: r.summary, result: r.result }));
}

export { KIND_LABEL };
