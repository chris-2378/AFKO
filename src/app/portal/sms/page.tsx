import type { Metadata } from "next";
import Link from "next/link";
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
import { Fold, GlowPanel, Icon, Panel, Ring, Stat, Svg } from "@/components/portal/viz";

function perQuarterTotals(rows: { quarter_id: string }[]) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.quarter_id, (m.get(r.quarter_id) ?? 0) + 1);
  return [...m.values()];
}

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
  const latest = sent[0] ? ((sent[0].alert_deliveries as Delivery[] | null) ?? []).filter((d) => d.channel !== "app") : [];
  const reached = latest.filter((d) => ["sent", "delivered", "confirmed"].includes(d.status)).length;
  const confirmedN = latest.filter((d) => d.status === "confirmed").length;
  const subscriberPhones = new Set((subs.data ?? []).filter((s) => s.kind === "subscriber").map((s) => s.phone_masked)).size;
  const maxReach = Math.max(1, ...perQuarterTotals(subs.data ?? []));
  const provider = smsProvider();
  const webhookConfigured = smsWebhookConfigured();
  const pendingAlerts = (await db.from("alerts").select("id", { count: "exact", head: true }).eq("status", "proposed")).count ?? 0;
  const providerDetails = (
            <div>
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
  );

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="sms" title="SMS" intro="Approved alerts go by SMS to people who joined their quarter and to community relays, who reply OK to confirm." />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8">
            <p className={`flex items-center gap-2 rounded-full px-4 py-2 text-[0.88rem] font-semibold ${provider === "none" || !webhookConfigured ? "bg-watch/20 text-charcoal" : "bg-forest/10 text-forest"}`}>
              <span aria-hidden="true" className={`size-2 rounded-full ${provider === "none" || !webhookConfigured ? "bg-watch-strong" : "bg-forest"}`} />
              {provider === "none" ? "SMS provider not connected: messages are recorded, not sent." : !webhookConfigured ? "SMS provider connected; incoming messages not set up yet." : `SMS provider connected${smsSandbox() ? " (sandbox)" : ""}.`}
            </p>

            {admin && (
              <div className="relative overflow-hidden rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6" data-afko="sms-trigger">
                <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange via-watch to-mint" />
                <h2 className="font-display text-[1.6rem] text-charcoal">Trigger: send a test SMS</h2>
                <p className="mt-1 text-[0.92rem] text-slate">Handled exactly like a real SMS from a phone. The reply shows here instead of being sent.</p>
                <ol className="mt-4 grid gap-2 text-[0.88rem] sm:grid-cols-3">
                  {[
                    ["1", "The SMS arrives", "A report, JOIN, STATUS, OK or RUMOUR."],
                    ["2", "AFKO checks it", "Against stations and seismoscopes. A strong, confirmed event becomes a proposed alert."],
                    ["3", "An approver sends it", "On the Alerts page. Then every phone with AFKO alerts on gets a notification, and SMS goes out."],
                  ].map(([n, h, d]) => (
                    <li key={n} className="flex gap-3 rounded-2xl bg-paper p-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo text-[0.8rem] font-bold text-mint">{n}</span>
                      <span>
                        <span className="block font-semibold text-charcoal">{h}</span>
                        <span className="block text-slate">{d}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <div className="mt-5">
                  <TestPhone />
                </div>
                <p className="mt-4 text-[0.88rem] text-slate">
                  {pendingAlerts ? (
                    <>
                      <strong className="text-charcoal">
                        {pendingAlerts} alert{pendingAlerts === 1 ? "" : "s"} waiting for a decision.
                      </strong>{" "}
                    </>
                  ) : null}
                  <Link href="/portal/alerts" className="font-semibold text-indigo underline underline-offset-2">
                    Open Alerts to approve, or raise an alert now
                  </Link>
                </p>
              </div>
            )}

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
              <GlowPanel>
                <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-mint">Latest alert · delivery</p>
                <h2 className="mt-1 font-display text-[1.5rem] leading-tight">{latest.length ? `${reached} of ${latest.length} phones reached` : "No alert sent yet"}</h2>
                <p className="mt-1 text-[0.86rem] text-mist">Subscribers and relays reply OK when the message reaches them.</p>
                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <Ring tone="dark" value={reached} max={latest.length} label="Sent" caption="Accepted by the network" />
                  <Ring tone="dark" value={confirmedN} max={latest.length} label="Confirmed" caption="Replied OK" />
                  <Ring
                    tone="dark"
                    value={latest.filter((d) => d.channel === "relay").length}
                    max={latest.length}
                    center={String(latest.filter((d) => d.channel === "relay").length)}
                    label="Relays"
                    caption="Pass it on by voice"
                  />
                </div>
              </GlowPanel>
              <div className="grid grid-cols-2 content-start gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <Stat icon={<Svg>{Icon.message}</Svg>} accent="orange" value={subscriberPhones} label="Subscriber phones" hint="Joined with JOIN, left with STOP" />
                <Stat icon={<Svg>{Icon.people}</Svg>} accent="mint" value={relays.length} label="Community relays" hint="Chiefs and quarter heads" />
                <Stat icon={<Svg>{Icon.building}</Svg>} value={perQuarter.length} label="Quarters covered" hint={`of ${QUARTERS.length} in Fako`} />
              </div>
            </div>

            <Fold title="Alerts sent" count={sent.length}>
              {sent.length === 0 ? (
                <p className="mt-2 text-slate">No alert has been sent by SMS yet. Approving an alert sends it.</p>
              ) : (
                <div className="mt-3 grid gap-4">
                  {sent.map((a) => {
                    const ds = ((a.alert_deliveries as Delivery[] | null) ?? []).filter((d) => d.channel !== "app").sort((x, y) => x.id - y.id);
                    const count = (s: string) => ds.filter((d) => d.status === s).length;
                    const org = (a.organisations as unknown as { short_name: string } | null)?.short_name;
                    return (
                      <article key={a.id} className="relative overflow-hidden rounded-[1.5rem] border border-mist/60 bg-white p-5 shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] md:p-6">
                        <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${a.level === "red" ? "bg-error" : a.level === "yellow" ? "bg-watch" : "bg-mint"}`} />
                        <div className="flex flex-wrap items-center gap-3">
                          <AlertBadge level={a.level} />
                          <span className="text-[0.85rem] text-slate">
                            {a.status === "approved" ? "In force" : "Ended or replaced"} · approved by {org} · {agoFrom(a.decided_at)}
                          </span>
                        </div>
                        <p className="mt-2 text-[0.9rem] text-slate">Areas: {(a.areas ?? []).join(", ")}</p>
                        <div className="mt-4 flex flex-wrap items-center gap-5">
                          <Ring size={72} value={count("sent") + count("delivered") + count("confirmed")} max={ds.length} label="Sent" />
                          <Ring size={72} value={count("confirmed")} max={ds.length} label="Confirmed" />
                        </div>
                        <p className="mt-3 text-[0.95rem] font-semibold text-charcoal">
                          {ds.length} messages · {count("sent") + count("delivered")} sent · {count("confirmed")} confirmed
                          {count("failed") ? ` · ${count("failed")} failed` : ""}
                          {count("not_sent") ? ` · ${count("not_sent")} not sent` : ""}
                        </p>
                        {ds.length > 0 && (
                          <ul className="mt-3 max-h-72 divide-y divide-mist/60 overflow-y-auto rounded-2xl border border-mist/60">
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
            </Fold>

            <Fold title="Who gets alerts, and community relays" count={subscriberPhones + relays.length}>
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel kicker="Reach by quarter" title="Who gets alerts" accent="orange">
                <p className="-mt-2 text-[0.88rem] text-slate">People join by sending JOIN and their quarter or town, and leave with STOP.</p>
                {perQuarter.length === 0 ? (
                  <p className="mt-3 text-slate">Nobody yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-mist/60 text-[0.9rem]">
                    {perQuarter.map(({ q, subscribers, relays: r }) => (
                      <li key={q.id} className="py-2.5">
                        <span className="flex justify-between gap-3">
                          <span className="text-charcoal">
                            {q.name}, {q.town}
                          </span>
                          <span className="tabular-nums text-slate">
                            {subscribers} {subscribers === 1 ? "person" : "people"}
                            {r ? ` · ${r} ${r === 1 ? "relay" : "relays"}` : ""}
                          </span>
                        </span>
                        <span className="mt-1.5 flex h-2 gap-[2px] overflow-hidden rounded-full bg-[#e6e8f0]" aria-hidden="true">
                          {subscribers > 0 && <span className="h-full rounded-full bg-indigo" style={{ width: `${(subscribers / maxReach) * 100}%` }} />}
                          {r > 0 && <span className="h-full rounded-full bg-orange" style={{ width: `${(r / maxReach) * 100}%` }} />}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 flex gap-4 text-[0.78rem] text-slate">
                  <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-indigo" />People</span>
                  <span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full bg-orange" />Relays</span>
                </p>
              </Panel>

              <Panel kicker="Relays" title="Community relays" accent="mint">
                <p className="-mt-2 text-[0.88rem] text-slate">Chiefs and quarter heads. They get every alert for their quarter, and every Danger alert.</p>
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
              </Panel>
            </div>
            </Fold>

            {admin && (
              <Fold title="USSD test phone">
              <div>
                <p className="mt-1 text-[0.88rem] text-slate">
                  The USSD menu for phones without data: report, status, alerts. Handled exactly like a real USSD session.
                </p>
                <div className="mt-4">
                  <UssdPhone />
                </div>
              </div>
              </Fold>
            )}

            <Fold title="Recent messages" count={(msgs.data ?? []).length}>
            <div>
              {(msgs.data ?? []).length === 0 ? (
                <p className="mt-2 text-slate">No SMS yet.</p>
              ) : (
                <ul className="mt-3 max-h-[520px] divide-y divide-mist/60 overflow-y-auto rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)]">
                  {(msgs.data ?? []).map((m) => (
                    <li key={m.id} className="grid gap-1 px-5 py-3 text-[0.88rem] sm:grid-cols-[150px_1fr_auto] sm:gap-4">
                      <span className="flex items-center gap-2 tabular-nums text-slate">
                        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${m.direction === "in" ? "bg-orange" : "bg-indigo"}`} />
                        {m.direction === "in" ? "From" : "To"} {m.phone_masked}
                      </span>
                      <span className={`min-w-0 break-words ${m.direction === "in" ? "font-semibold text-charcoal" : "text-slate"}`}>{m.text}</span>
                      <span className="text-[0.8rem] text-slate">{agoFrom(m.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            </Fold>

            {admin && <Fold title="Connection settings">{providerDetails}</Fold>}
          </div>
        </section>
      </main>
    </>
  );
}

