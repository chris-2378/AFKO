import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { PortalHeader } from "@/components/portal/portal-header";
import { RelayImportForm } from "@/components/portal/relay-form";
import { requireMember } from "@/lib/auth/dal";
import { RELAY_MAX_REPORTS } from "@/lib/relay-bundle";

export const metadata: Metadata = { title: "Relay import · AFKO portal", robots: { index: false, follow: false } };

export default async function RelayPage() {
  const member = await requireMember("import_relay", "/portal/relay");
  if (!member.org) throw new Error("Relay import requires an organisation.");

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="relay" title="Relay file import" intro="Bring offline public reports into the shared evidence stream." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[860px] grid-cols-[minmax(0,1fr)] gap-5">
            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-7" aria-labelledby="relay-how-title">
              <h2 id="relay-how-title" className="font-display text-[1.5rem] text-charcoal">From an offline phone to the analyst map</h2>
              <ol className="mt-3 grid gap-2 pl-5 text-[0.95rem] leading-relaxed text-slate">
                <li>On the phone, export pending reports from “Your reports on this phone”. The reports stay in its outbox.</li>
                <li>When a connection is available, upload that JSON file here. Importing the same file again is safe; report IDs are de-duplicated.</li>
                <li>Accepted reports enter the shared evidence stream as relay data and trigger event re-scoring.</li>
              </ol>
              <p className="mt-4 rounded-xl bg-paper p-3 text-sm text-slate">
                The file includes a SHA-256 integrity check and device ID. This detects file changes but is not a digital signature. Each phone exports its own file (up to {RELAY_MAX_REPORTS} reports).
              </p>
              <p className="mt-3 text-sm text-slate">
                Relay files can contain precise locations and report details. Share them only with trusted AFKO partner teams.
              </p>
            </section>
            <section className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-7" aria-labelledby="relay-upload-title">
              <h2 id="relay-upload-title" className="mb-4 font-display text-[1.5rem] text-charcoal">Import an AFKO relay file</h2>
              <RelayImportForm />
            </section>
          </div>
        </section>
      </main>
    </>
  );
}
