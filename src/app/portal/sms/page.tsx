import type { Metadata } from "next";
import { AlertBadge } from "@/components/app/alert-status";
import { Navbar } from "@/components/navbar";
import { AddRelayForm, RemoveRelay, TestPhone, UssdPhone } from "@/components/portal/content-forms";
import { PortalHeader } from "@/components/portal/portal-header";
import { requireMember } from "@/lib/auth/dal";
import { QUARTERS, QUARTER_BY_ID } from "@/lib/map/quarters";
import { agoFrom } from "@/lib/reports";
import { smsProvider, smsSandbox } from "@/lib/sms/provider";
import { smsWebhookConfigured } from "@/lib/sms/webhook";
import { supabaseAdmin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "SMS · AFKO portal", robots: { index: false, follow: false } };

const STATUS: Record<string, { word: string; cls: string }> = {
  confirmed: { word: "Confirmed", cls: "bg-forest text-white" },
  delivered: { word: "Delivered", cls: "bg-forest/15 text-forest" },
  sent: { word: "Sent", cls: "bg-indigo/10 text-indigo" },
  queued: { word: "Queued", cls: "bg-mist/50 text-charcoal" },
  failed: { word: "Failed", cls: "bg-error/10 text-error" },
  not_sent: { word: "Not sent", cls: "bg-mist/50 text-charcoal" },
};

type Delivery = { id: number; channel: string; kind: string | null; status: string; recipient_masked: string | null; recipient_label: string | null; error: string | null; created_at: string; confirmed_at: string | null };

/** FR-ALR-04, FR-SMS-07: who got each alert, who confirmed, and the SMS coming in. Numbers are always masked. */
export default async function SmsPage() {
  const member = await requireMember("view_sms", "/portal/sms");
  const admin = member.isSuperAdmin;
  const db = supabaseAdmin();
  const [alerts, subs, msgs] = await Promise.all([
    db
      .from("alerts")
      .select("id,level,status,areas,decided_at,organisations:decided_by_org(short_name),alert_deliveries(id,channel,kind,status,recipient_masked,recipient_label,error,created_at,confirmed_at)")
      .in("status", ["approved", "superseded"])
      .not("decided_at", "is", null)
      .order("decided_at", { ascending: false })
      .limit(15),
    db.from("sms_subscribers").select("id,quarter_id,kind,label,phone_masked,lang,active,created_at").eq("active", true),
    db.from("sms_messages").select("id,direction,phone_masked,text,intent,created_at").order("id", { ascending: false }).limit(40),
  ]);
  const sent = (alerts.data ?? []).filter((a) => ((a.alert_deliveries as Delivery[] | null) ?? []).length > 0).slice(0, 5);
  const relays = (subs.data ?? []).filter((s) => s.kind === "relay");
  const perQuarter = QUARTERS.map((q) => ({
    q,
    subscribers: new Set((subs.data ?? []).filter((s) => s.kind === "subscriber" && s.quarter_id === q.id).map((s) => s.id)).size,
    relays: relays.filter((r) => r.quarter_id === q.id).length,
  })).filter((x) => x.subscribers || x.relays);
  const provider = smsProvider();
  const webhookConfigured = smsWebhookConfigured();

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="sms" title="SMS" intro="Approved alerts go by SMS to people who joined their quarter and to community relays, who reply OK to confirm." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8">
            <div className={`rounded-[1.5rem] border p-5 md:p-6 ${provider === "none" ? "border-watch-strong/40 bg-watch/15" : "border-mist/70 bg-white"}`}>
              <p className="font-semibold text-charcoal">
                {provider === "none"
                  ? "No SMS provider is connected. Alerts are recorded here as Not sent; nothing leaves AFKO."
                  : !webhookConfigured
                    ? `Africa's Talking is connected${smsSandbox() ? " in sandbox" : ""}, but inbound SMS, delivery reports, and USSD callbacks are not ready. SMS_WEBHOOK_TOKEN must be configured with at least 16 bytes.`
                  : `Connected to Africa's Talking${smsSandbox() ? " sandbox: messages appear in the Africa's Talking simulator, not on real phones." : "."}`}
              </p>
              {admin && (
                <p className="mt-2 text-[0.88rem] leading-relaxed text-slate">
                  {provider === "none" ? "To connect, set AT_USERNAME (sandbox) and AT_API_KEY in .env.local and on Vercel. " : ""}
                  {!webhookConfigured ? "Set SMS_WEBHOOK_TOKEN to a random secret of at least 16 bytes in .env.local and on Vercel. " : ""}
                  Incoming SMS callback: <code className="break-all text-charcoal">/api/sms/inbound?token=…</code> · delivery reports:{" "}
                  <code className="break-all text-charcoal">/api/sms/delivery?token=…</code> · USSD: <code className="break-all text-charcoal">/api/ussd?token=…</code>. The token is
                  SMS_WEBHOOK_TOKEN in .env.local.
                </p>
              )}
            </div>

            <div>
              <h2 className="font-display text-[1.7rem] text-charcoal">Alerts sent</h2>
              {sent.length === 0 ? (
                <p className="mt-2 text-slate">No alert has been sent by SMS yet. Approving an alert sends it.</p>
              ) : (
                <div className="mt-3 grid gap-4">
                  {sent.map((a) => {
                    const ds = ((a.alert_deliveries as Delivery[] | null) ?? []).filter((d) => d.channel !== "app").sort((x, y) => x.id - y.id);
                    const count = (s: string) => ds.filter((d) => d.status === s).length;
                    const org = (a.organisations as unknown as { short_name: string } | null)?.short_name;
                    return (
                      <article key={a.id} className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                        <div className="flex flex-wrap items-center gap-3">
                          <AlertBadge level={a.level} />
                          <span className="text-[0.85rem] text-slate">
                            {a.status === "approved" ? "In force" : "Ended or replaced"} · approved by {org} · {agoFrom(a.decided_at)}
                          </span>
                        </div>
                        <p className="mt-2 text-[0.9rem] text-slate">Areas: {(a.areas ?? []).join(", ")}</p>
                        <p className="mt-3 text-[0.95rem] font-semibold text-charcoal">
                          {ds.length} SMS · {count("sent") + count("delivered")} sent · {count("confirmed")} confirmed
                          {count("failed") ? ` · ${count("failed")} failed` : ""}
                          {count("not_sent") ? ` · ${count("not_sent")} not sent` : ""}
                        </p>
                        {ds.length > 0 && (
                          <ul className="mt-3 divide-y divide-mist/60 rounded-2xl border border-mist/60">
                            {ds.map((d) => (
                              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[0.88rem]">
                                <span className="min-w-0 flex-1 text-charcoal">
                                  {d.recipient_label ? <strong>{d.recipient_label}</strong> : d.channel === "relay" ? "Relay" : "Subscriber"}{" "}
                                  <span className="tabular-nums text-slate">{d.recipient_masked}</span>
                                  {d.kind === "ended" ? <span className="text-slate"> · all-clear</span> : null}
                                </span>
                                <span className={`rounded-full px-2.5 py-0.5 text-[0.78rem] font-bold ${STATUS[d.status]?.cls ?? ""}`} title={d.error ?? undefined}>
                                  {STATUS[d.status]?.word ?? d.status}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">Who gets alerts</h2>
                <p className="mt-1 text-[0.88rem] text-slate">People join by sending JOIN and their quarter or town, and leave with STOP.</p>
                {perQuarter.length === 0 ? (
                  <p className="mt-3 text-slate">Nobody yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-mist/60 text-[0.9rem]">
                    {perQuarter.map(({ q, subscribers, relays: r }) => (
                      <li key={q.id} className="flex justify-between gap-3 py-2">
                        <span className="text-charcoal">
                          {q.name}, {q.town}
                        </span>
                        <span className="tabular-nums text-slate">
                          {subscribers} {subscribers === 1 ? "person" : "people"}
                          {r ? ` · ${r} ${r === 1 ? "relay" : "relays"}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">Community relays</h2>
                <p className="mt-1 text-[0.88rem] text-slate">Chiefs and quarter heads. They get every alert for their quarter, and every Danger alert.</p>
                {relays.length === 0 ? (
                  <p className="mt-3 text-slate">No relays yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-mist/60 text-[0.9rem]">
                    {relays.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="min-w-0 text-charcoal">
                          <strong>{r.label}</strong> · {QUARTER_BY_ID[r.quarter_id]?.name} · <span className="tabular-nums text-slate">{r.phone_masked}</span>
                        </span>
                        {admin && <RemoveRelay relayId={r.id} />}
                      </li>
                    ))}
                  </ul>
                )}
                {admin && (
                  <details className="mt-4 rounded-2xl bg-paper p-4">
                    <summary className="cursor-pointer font-semibold text-charcoal">Add a relay</summary>
                    <div className="mt-3">
                      <AddRelayForm quarters={QUARTERS.map((q) => ({ id: q.id, name: q.name, town: q.town }))} />
                    </div>
                  </details>
                )}
              </div>
            </div>

            {admin && (
              <div className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">Test phone</h2>
                <p className="mt-1 text-[0.88rem] text-slate">
                  Handled exactly like a real SMS (reports, JOIN, STATUS, OK, RUMOUR). The reply is shown here instead of being sent.
                </p>
                <div className="mt-4">
                  <TestPhone />
                </div>
              </div>
            )}

            {admin && (
              <div className="rounded-[1.5rem] border border-mist/70 bg-white p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">USSD test phone</h2>
                <p className="mt-1 text-[0.88rem] text-slate">
                  The USSD menu for phones without data: report, status, alerts. Handled exactly like a real USSD session.
                </p>
                <div className="mt-4">
                  <UssdPhone />
                </div>
              </div>
            )}

            <div>
              <h2 className="font-display text-[1.4rem] text-charcoal">Recent messages</h2>
              {(msgs.data ?? []).length === 0 ? (
                <p className="mt-2 text-slate">No SMS yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-mist/60 rounded-[1.5rem] border border-mist/70 bg-white">
                  {(msgs.data ?? []).map((m) => (
                    <li key={m.id} className="grid gap-1 px-5 py-3 text-[0.88rem] sm:grid-cols-[150px_1fr_auto] sm:gap-4">
                      <span className="tabular-nums text-slate">
                        {m.direction === "in" ? "From" : "To"} {m.phone_masked}
                      </span>
                      <span className={`min-w-0 break-words ${m.direction === "in" ? "font-semibold text-charcoal" : "text-slate"}`}>{m.text}</span>
                      <span className="text-[0.8rem] text-slate">{agoFrom(m.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
