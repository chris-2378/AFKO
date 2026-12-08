"use client";

import { useActionState } from "react";
import { assignSensorCustodian, importSeismoscopeCsv, registerSensor, submitSeismoscopeReading } from "@/app/portal/actions";
import { Field, Message } from "./forms";

type Custodian = { id: string; name: string };
type SensorOption = { code: string; name: string };

export function RegisterSensorForm({ custodians }: { custodians: Custodian[] }) {
  const [state, action, pending] = useActionState(registerSensor, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="Instrument code" hint="Use the same code as its gateway or data file.">
        <input name="code" required minLength={2} maxLength={12} pattern="[A-Za-z0-9\\-]+" className="field-input !pl-4" />
      </Field>
      <Field label="Instrument type">
        <select name="kind" required className="field-input !pl-4">
          <option value="seismoscope">Seismoscope</option>
          <option value="station">Seismic station</option>
        </select>
      </Field>
      <Field label="Name">
        <input name="name" required minLength={2} maxLength={120} className="field-input !pl-4" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Latitude">
          <input name="lat" type="number" step="any" min="3.9" max="4.4" required className="field-input !pl-4" />
        </Field>
        <Field label="Longitude">
          <input name="lon" type="number" step="any" min="8.9" max="9.5" required className="field-input !pl-4" />
        </Field>
      </div>
      <Field label="Elevation (metres)" hint="Optional">
        <input name="elevationM" type="number" step="any" className="field-input !pl-4" />
      </Field>
      <Field label="Custodian" hint="Optional; only applies to seismoscopes.">
        <select name="custodianId" className="field-input !pl-4">
          <option value="">Not assigned</option>
          {custodians.map((custodian) => (
            <option key={custodian.id} value={custodian.id}>
              {custodian.name}
            </option>
          ))}
        </select>
      </Field>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Registering…" : "Register sensor"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function AssignSensorCustodianForm({
  sensorId,
  custodianId,
  custodians,
}: {
  sensorId: string;
  custodianId: string | null;
  custodians: Custodian[];
}) {
  const [state, action, pending] = useActionState(assignSensorCustodian, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="sensorId" value={sensorId} />
      <label className="min-w-[180px] flex-1">
        <span className="sr-only">Assign seismoscope custodian</span>
        <select name="custodianId" defaultValue={custodianId ?? ""} className="field-input !min-h-10 !pl-3 !text-sm">
          <option value="">No custodian</option>
          {custodians.map((custodian) => (
            <option key={custodian.id} value={custodian.id}>
              {custodian.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending} className="btn btn-outline !min-h-10 !px-4 text-sm">
        {pending ? "Saving…" : "Save"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function SeismoscopeReadingForm({ sensors }: { sensors: SensorOption[] }) {
  const [state, action, pending] = useActionState(submitSeismoscopeReading, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="Instrument">
        <select name="instrument" required className="field-input !pl-4">
          {sensors.map((sensor) => (
            <option key={sensor.code} value={sensor.code}>
              {sensor.code} · {sensor.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Time of this reading" hint="Cameroon local time (WAT, UTC+1).">
        <input name="readAt" type="datetime-local" required className="field-input !pl-4" />
      </Field>
      <Field label="Time of the previous reading" hint="The previous time the instrument was checked.">
        <input name="previousReadAt" type="datetime-local" required className="field-input !pl-4" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Peak movement (mm)">
          <input name="peakMm" type="number" min="0" max="500" step="any" required className="field-input !pl-4" />
        </Field>
        <Field label="Direction (degrees)" hint="Optional, 0–359">
          <input name="directionDeg" type="number" min="0" max="359" step="1" className="field-input !pl-4" />
        </Field>
      </div>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Saving…" : "Save reading"}
      </button>
      <Message state={state} />
    </form>
  );
}

export function SeismoscopeCsvForm() {
  const [state, action, pending] = useActionState(importSeismoscopeCsv, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="CSV file" hint="Max 256 KB and 200 readings. Times must be ISO 8601 with a timezone.">
        <input name="csv" type="file" accept=".csv,text/csv" required className="block w-full text-sm text-slate file:mr-3 file:rounded-full file:border-0 file:bg-paper file:px-4 file:py-2 file:font-semibold file:text-charcoal" />
      </Field>
      <p className="rounded-xl bg-paper p-3 font-mono text-[0.72rem] leading-relaxed text-slate">
        instrument,read_at,previous_read_at,peak_mm,direction_deg
        <br />
        SCOPE-01,2026-12-07T10:15:00Z,2026-12-06T10:15:00Z,1.2,90
      </p>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Importing…" : "Import CSV"}
      </button>
      <Message state={state} />
    </form>
  );
}

export type { Custodian };
