"use client";

import { useActionState } from "react";
import { importRelayBundle } from "@/app/portal/actions";
import { RELAY_MAX_FILE_BYTES, RELAY_MAX_REPORTS } from "@/lib/relay-bundle";
import { Field, Message } from "./forms";

export function RelayImportForm() {
  const [state, action, pending] = useActionState(importRelayBundle, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="Relay JSON file" hint={`AFKO relay files only; maximum ${Math.round(RELAY_MAX_FILE_BYTES / 1000)} KB and ${RELAY_MAX_REPORTS} reports.`}>
        <input name="relayFile" type="file" accept=".json,application/json" required className="block w-full text-sm text-slate file:mr-3 file:rounded-full file:border-0 file:bg-paper file:px-4 file:py-2 file:font-semibold" />
      </Field>
      <button type="submit" disabled={pending} className="btn btn-dark w-full sm:w-auto sm:justify-self-start">
        {pending ? "Checking and importing…" : "Import relay file"}
      </button>
      <Message state={state} />
    </form>
  );
}
