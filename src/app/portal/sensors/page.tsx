import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { PortalHeader } from "@/components/portal/portal-header";
import { AssignSensorCustodianForm, RegisterSensorForm, SeismoscopeCsvForm, SeismoscopeReadingForm } from "@/components/portal/sensors-forms";
import { can } from "@/lib/auth/roles";
import { requireMember } from "@/lib/auth/dal";
import { supabaseSession } from "@/lib/supabase/session";

import { getPulse } from "@/lib/data/pulse";
import { GlowPanel, Icon, Ring, Stat, Svg } from "@/components/portal/viz";

export const metadata: Metadata = { title: "Sensors · AFKO portal", robots: { index: false, follow: false } };

export default async function SensorsPage() {
  const member = await requireMember("view_sensors", "/portal/sensors");
  if (!member.org) throw new Error("Sensor access requires an organisation.");
  const manage = can(member, "manage_sensors");
  const read = can(member, "submit_seismoscope_readings");
  const db = await supabaseSession();

  let sensorQuery = db
    .from("sensors")
    .select("id,code,name,kind,lat,lon,elevation_m,status,last_data_at,custodian_id")
    .eq("organisation_id", member.org.id)
    .order("kind")
    .order("code");
  if (!manage) sensorQuery = sensorQuery.eq("custodian_id", member.id);
  const { data: sensors, error: sensorError } = await sensorQuery;
  if (sensorError) throw new Error(`Could not load sensors: ${sensorError.message}`);

  const { data: profiles, error: profilesError } = manage
    ? await db.from("profiles").select("id,full_name,roles").eq("organisation_id", member.org.id).order("full_name")
    : { data: [], error: null };
  if (profilesError) throw new Error(`Could not load organisation members: ${profilesError.message}`);
  const custodians = (profiles ?? [])
    .filter((profile) => profile.roles?.includes("custodian"))
    .map((profile) => ({ id: profile.id, name: profile.full_name || "Custodian" }));
  const sensorRows = sensors ?? [];
  const pulse = await getPulse();
  const custodianNames = new Map(custodians.map((custodian) => [custodian.id, custodian.name]));
  const assignedToMe = sensorRows.filter((sensor) => sensor.kind === "seismoscope" && sensor.custodian_id === member.id);

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="sensors" title="Sensors" intro="Register instruments, assign seismoscope custodians and enter readings." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto mb-6 grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <GlowPanel>
              <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-mint">Network health · all of Fako</p>
              <h2 className="mt-1 font-display text-[1.5rem] leading-tight">
                {pulse.stations.offline ? `${pulse.stations.offline} station${pulse.stations.offline === 1 ? "" : "s"} offline` : "Every station is sending data"}
              </h2>
              <div className="mt-6 grid grid-cols-2 gap-4">
                <Ring tone="dark" value={pulse.stations.working} max={pulse.stations.total} center={`${pulse.stations.working}/${pulse.stations.total}`} label="Seismic stations" caption="Online or degraded" />
                <Ring tone="dark" value={pulse.scopes.working} max={pulse.scopes.total} center={`${pulse.scopes.working}/${pulse.scopes.total}`} label="Seismoscopes" caption="Online or degraded" />
              </div>
            </GlowPanel>
            <div className="grid grid-cols-2 content-start gap-3 lg:grid-cols-1">
              <Stat icon={<Svg>{Icon.antenna}</Svg>} value={sensorRows.length} label={manage ? `Registered by ${member.org.shortName}` : "Assigned to you"} hint="Instruments on this page" />
              <Stat
                icon={<Svg>{Icon.people}</Svg>}
                accent="mint"
                value={sensorRows.filter((x) => x.kind === "seismoscope" && x.custodian_id).length}
                label="Seismoscopes with a custodian"
                hint="Who enters the readings"
              />
            </div>
          </div>
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="grid content-start gap-6">
              <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6" aria-labelledby="sensor-list-title">
                <h2 id="sensor-list-title" className="font-display text-[1.5rem] text-charcoal">
                  {manage ? `Instruments for ${member.org.shortName}` : "Your assigned instruments"}
                </h2>
                {sensorRows.length === 0 ? (
                  <p className="mt-3 text-slate">{manage ? "No instruments are registered yet." : "No seismoscopes are assigned to your account. Ask your organisation admin to assign one."}</p>
                ) : (
                  <ul className="mt-4 grid gap-3">
                    {sensorRows.map((sensor) => (
                      <li key={sensor.id} className="rounded-2xl border border-mist/60 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-charcoal">{sensor.name}</p>
                            <p className="text-sm text-slate">
                              {sensor.code} · {sensor.kind === "seismoscope" ? "Seismoscope" : "Seismic station"} · {sensor.status}
                            </p>
                            <p className="mt-1 text-[0.82rem] text-slate">
                              {sensor.lat.toFixed(4)}, {sensor.lon.toFixed(4)}
                              {sensor.elevation_m != null ? ` · ${Math.round(sensor.elevation_m)} m elevation` : ""}
                              {sensor.last_data_at ? ` · last data ${new Date(sensor.last_data_at).toLocaleString("en-GB", { timeZone: "Africa/Douala" })}` : ""}
                            </p>
                          </div>
                          {manage && sensor.kind === "seismoscope" && (
                            <span className="text-[0.82rem] text-slate">
                              {sensor.custodian_id ? custodianNames.get(sensor.custodian_id) ?? "Assigned custodian" : "No custodian"}
                            </span>
                          )}
                        </div>
                        {manage && sensor.kind === "seismoscope" && (
                          <div className="mt-3 border-t border-mist/50 pt-3">
                            <AssignSensorCustodianForm sensorId={sensor.id} custodianId={sensor.custodian_id} custodians={custodians} />
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {read && (
                <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6" aria-labelledby="reading-title">
                  <h2 id="reading-title" className="font-display text-[1.5rem] text-charcoal">
                    Enter a seismoscope reading
                  </h2>
                  <p className="mb-4 mt-1 text-[0.9rem] text-slate">
                    Readings are saved as evidence and immediately re-score the affected event.
                  </p>
                  {assignedToMe.length ? (
                    <SeismoscopeReadingForm sensors={assignedToMe.map((sensor) => ({ code: sensor.code, name: sensor.name }))} />
                  ) : (
                    <p className="text-slate">A seismoscope must be assigned to you before you can enter its reading.</p>
                  )}
                  {assignedToMe.length > 0 && (
                    <details className="mt-6 border-t border-mist/60 pt-4">
                      <summary className="cursor-pointer font-semibold text-charcoal">Import readings from CSV</summary>
                      <div className="mt-4">
                        <SeismoscopeCsvForm />
                      </div>
                    </details>
                  )}
                </section>
              )}
            </div>

            {manage && (
              <aside className="content-start rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6 lg:sticky lg:top-28 lg:self-start">
                <h2 className="font-display text-[1.5rem] text-charcoal">Register an instrument</h2>
                <p className="mb-4 mt-1 text-[0.9rem] text-slate">Only instruments inside the configured Fako monitoring area can be registered.</p>
                <RegisterSensorForm custodians={custodians} />
              </aside>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
