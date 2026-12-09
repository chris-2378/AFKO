"use server";

import { revalidatePath } from "next/cache";
import { audit, memberFor } from "@/lib/auth/dal";
import { runSimulation, type SimRun } from "@/lib/sim/run";

export type SimState = { run?: SimRun; error?: string } | undefined;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Runs one simulation for an organisation. Members simulate their own; the super admin any. */
export async function simulate(_: SimState, fd: FormData): Promise<SimState> {
  const r = await memberFor("run_simulation");
  if ("error" in r) return { error: r.error };
  const m = r.member;
  const orgId = String(fd.get("orgId") ?? "");
  if (!UUID.test(orgId)) return { error: "Choose an organisation." };
  if (!m.isSuperAdmin && m.org?.id !== orgId) return { error: "You can simulate only for your own organisation." };
  try {
    const run = await runSimulation(orgId, { id: m.id, label: m.fullName });
    await audit(m, "simulation.run", { type: "organisation", id: orgId }, { generator: run.generator, kind: run.plan.kind, outcome: run.result.outcome, confidence: run.result.confidence });
    revalidatePath("/portal/simulation");
    return { run };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
