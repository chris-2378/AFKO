"use server";

import { revalidatePath } from "next/cache";
import { audit, memberFor } from "@/lib/auth/dal";
import { simulateFlight, type Flight } from "@/lib/mesh/flight";
import { ensureNodes } from "@/lib/mesh/nodes";

export type FlightState = { flight?: Flight; error?: string } | undefined;

export async function flyDrone(prev: FlightState): Promise<FlightState> {
  void prev;
  const r = await memberFor("run_simulation");
  if ("error" in r) return { error: r.error };
  try {
    await ensureNodes();
    const flight = await simulateFlight();
    await audit(r.member, "simulation.drone_flight", { type: "drone", id: flight.drone }, { delivered: flight.delivered, stored: flight.storedAndForwarded, duplicates: flight.duplicatesDropped });
    revalidatePath("/portal/drones");
    return { flight };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
