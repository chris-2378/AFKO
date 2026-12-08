import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { PortalHeader } from "@/components/portal/portal-header";
import { SendStaffAlertForm, StaffDevice, StaffPhoneForm, type StaffGroup } from "@/components/portal/staff-forms";
import { GlowPanel, Panel } from "@/components/portal/viz";
import { requireMember } from "@/lib/auth/dal";
import { can, ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { STAFF_KIND, type StaffKind } from "@/lib/push/staff";
import { agoFrom } from "@/lib/reports";
import { supabaseAdmin } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Staff alerts · AFKO portal", robots: { index: false, follow: false } };

/** ISO time `days` ago (outside the component: rendering stays pure). */
function daysAgo(days: number) {
  return new Date(Date.now() - days * 86400_000).toISOString();
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PUSH_WORD = { sent: "Notification delivered to the phone service", failed: "Notification failed", no_device: "No device turned on" } as const;
const SMS_WORD = { sent: "SMS sent", failed: "SMS failed", not_sent: "SMS not sent", skipped: "", no_phone: "No backup phone" } as const;

/** Staff alerts: AFKO and authorised analysts notify named members (phone notification, SMS backup). */
export default async function StaffAlertsPage({ searchParams }: { searchParams: Promise<{ open?: string; event?: string; kind?: string }> }) {
  const member = await requireMember(undefined, "/portal/notifications");
  const sp = await searchParams;
  const db = supabaseAdmin();
  const sender = can(member, "notify_staff");

  // opening a notification marks it seen (the sender sees "Seen")
  if (sp.open && UUID.test(sp.open)) {
    await db.from("staff_notifications").update({ opened_at: new Date().toISOString() }).eq("id", sp.open).eq("recipient_id", member.id).is("opened_at", null);
  }

  const [devices, contact, inbox] = await Promise.all([
    db.from("staff_devices").select("endpoint,label,last_sent_at").eq("profile_id", member.id),
    db.from("staff_contacts").select("phone_masked").eq("profile_id", member.id).maybeSingle(),
    db.from("staff_notifications").select("id,kind,title,body,sender_label,created_at,opened_at,event_id").eq("recipient_id", member.id).order("created_at", { ascending: false }).limit(20),
  ]);

  let groups: StaffGroup[] = [];
  let events: { id: string; label: string; area: string | null; confidence: number }[] = [];
  let sentLog: { id: string; recipient_label: string; kind: StaffKind; push_status: keyof typeof PUSH_WORD; push_devices: number; sms_status: keyof typeof SMS_WORD; created_at: string; opened_at: string | null; sender_label: string }[] = [];
  if (sender) {
    const [people, orgs, allDevices, contacts, recent, log] = await Promise.all([
      db.from("profiles").select("id,full_name,roles,is_super_admin,organisation_id").order("full_name"),
      db.from("organisations").select("id,short_name,suspended").order("short_name"),
      db.from("staff_devices").select("profile_id"),
      db.from("staff_contacts").select("profile_id"),
      db
        .from("events")
        .select("id,area,t_start,status,confidence")
        .neq("public_status", "Hidden")
        .gte("t_start", daysAgo(7))
        .order("t_start", { ascending: false })
        .limit(15),
      (() => {
        const q = db
          .from("staff_notifications")
          .select("id,recipient_label,kind,push_status,push_devices,sms_status,created_at,opened_at,sender_label")
          .order("created_at", { ascending: false })
          .limit(30);
        return member.isSuperAdmin ? q : q.eq("sender_id", member.id);
      })(),
    ]);
    const deviceCount = new Map<string, number>();
    for (const d of allDevices.data ?? []) deviceCount.set(d.profile_id, (deviceCount.get(d.profile_id) ?? 0) + 1);
    const hasPhone = new Set((contacts.data ?? []).map((c) => c.profile_id));
    groups = (orgs.data ?? [])
      .filter((o) => !o.suspended)
      .map((o) => ({
        org: o.short_name,
        people: (people.data ?? [])
          .filter((p) => p.organisation_id === o.id)
          .map((p) => ({
            id: p.id,
            name: p.full_name || "Member",
            roles: [p.is_super_admin ? "Super admin" : null, ...((p.roles ?? []) as Role[]).map((r) => ROLE_LABEL[r])].filter(Boolean).join(", ") || "Member",
            devices: deviceCount.get(p.id) ?? 0,
            phone: hasPhone.has(p.id),
          })),
      }))
      .filter((g) => g.people.length);
    events = (recent.data ?? []).map((e) => ({
      id: e.id,
      area: e.area,
      confidence: e.confidence,
      label: `${e.area ?? "Fako"} · ${e.status} · ${new Date(e.t_start).toLocaleString("en-GB", { timeZone: "Africa/Douala", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`,
    }));
    sentLog = (log.data ?? []) as typeof sentLog;
  }

  // the drone card on the analyst map links here with ?event=…&kind=drone
  const ev = events.find((e) => e.id === sp.event);
  const kind = sp.kind && sp.kind in STAFF_KIND ? sp.kind : ev ? "situation" : "situation";
  const defaults = {
    kind,
    eventId: ev?.id ?? "",
    body:
      kind === "drone" && ev
        ? `Please consider a drone survey of ${ev.area ?? "the event area"} (confidence ${ev.confidence.toFixed(2)}): look for fresh rockfall, ground cracks and blocked roads. Licensed operator only (Order 157/PM, 48 h notice).`
        : ev
          ? `Please check ${ev.area ?? "the event area"}: ${ev.label.split(" · ")[1]}, confidence ${ev.confidence.toFixed(2)}.`
          : "",
  };

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader
          member={member}
          current="notifications"
          title="Staff alerts"
          intro={sender ? "Send a phone notification to the right people, with an SMS when their phone cannot be reached." : "Get a phone notification when AFKO needs you, even with the app closed."}
        />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="grid min-w-0 content-start gap-5">
              {sender ? (
                <Panel kicker="New staff alert" title="Who needs to know?">
                  <SendStaffAlertForm groups={groups} events={events.map(({ id, label }) => ({ id, label }))} defaults={defaults} />
                </Panel>
              ) : null}

              <Panel kicker="For you" title="Messages for you" accent="mint">
                {(inbox.data ?? []).length === 0 ? (
                  <p className="text-slate">Nothing yet. Alerts sent to you appear here and as a notification on every device you turned on.</p>
                ) : (
                  <ul className="grid gap-3">
                    {(inbox.data ?? []).map((n) => (
                      <li
                        key={n.id}
                        id={`n-${n.id}`}
                        className={`rounded-2xl border p-4 ${n.id === sp.open ? "border-indigo bg-indigo/5" : "border-mist/60 bg-white"}`}
                      >
                        <p className="flex flex-wrap items-center justify-between gap-2 text-[0.8rem] text-slate">
                          <span className="rounded-full bg-indigo px-2.5 py-0.5 font-semibold text-mint">{STAFF_KIND[n.kind as StaffKind]?.label ?? n.kind}</span>
                          <span>{agoFrom(n.created_at)}</span>
                        </p>
                        <p className="mt-2 text-[0.95rem] text-charcoal">{n.body}</p>
                        <p className="mt-1 text-[0.82rem] text-slate">From {n.sender_label}</p>
                        {n.event_id && (
                          <Link href={`/portal/events/${n.event_id}`} className="mt-2 inline-flex text-sm font-semibold text-indigo underline underline-offset-2">
                            Open the event
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              {sender && (
                <Panel kicker={member.isSuperAdmin ? "Everyone's sends" : "Your sends"} title="Sent staff alerts" accent="orange">
                  {sentLog.length === 0 ? (
                    <p className="text-slate">None yet.</p>
                  ) : (
                    <ul className="-mx-2 max-h-[460px] divide-y divide-mist/50 overflow-y-auto px-2">
                      {sentLog.map((n) => (
                        <li key={n.id} className="grid grid-cols-[minmax(0,1fr)] gap-1 py-3 text-[0.86rem] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
                          <span className="min-w-0">
                            <span className="font-semibold text-charcoal">{n.recipient_label}</span>
                            <span className="text-slate"> · {STAFF_KIND[n.kind]?.label} · {agoFrom(n.created_at)}</span>
                            <span className="block text-slate">
                              {n.push_status === "sent" ? `Notification sent to ${n.push_devices} device${n.push_devices === 1 ? "" : "s"}` : PUSH_WORD[n.push_status]}
                              {SMS_WORD[n.sms_status] ? ` · ${SMS_WORD[n.sms_status]}` : ""}
                              {member.isSuperAdmin ? ` · by ${n.sender_label}` : ""}
                            </span>
                          </span>
                          <span className={`w-fit rounded-full px-2.5 py-0.5 text-[0.75rem] font-bold ${n.opened_at ? "bg-mint text-forest" : "bg-paper text-slate"}`}>
                            {n.opened_at ? `Seen ${agoFrom(n.opened_at)}` : "Not opened yet"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              )}
            </div>

            <aside className="grid content-start gap-5">
              <GlowPanel>
                <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-mint">This device</p>
                <h2 className="mt-1 font-display text-[1.4rem] leading-tight">Get staff alerts here</h2>
                <p className="mt-1 mb-4 text-[0.86rem] text-mist">
                  Turn this on for each phone or computer you use. Alerts then pop up like a text message, even when AFKO is closed. Install AFKO on your phone for the best result.
                </p>
                <div className="rounded-2xl bg-white p-4 text-charcoal">
                  <StaffDevice registered={(devices.data ?? []).map((d) => d.endpoint)} />
                </div>
                {(devices.data ?? []).length > 0 && (
                  <ul className="mt-4 grid gap-1.5 text-[0.82rem] text-mist">
                    {(devices.data ?? []).map((d) => (
                      <li key={d.endpoint} className="flex items-center gap-2">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-mint" />
                        {d.label ?? "Device"}
                        {d.last_sent_at ? ` · last alert ${agoFrom(d.last_sent_at)}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </GlowPanel>
              <Panel kicker="When the phone is offline" title="SMS backup" accent="orange">
                <StaffPhoneForm masked={contact.data?.phone_masked ?? null} />
                <p className="mt-4 text-[0.8rem] text-slate">
                  Sent through Africa&apos;s Talking today (sandbox). A mobile network partner such as MTN would carry these messages in production.
                </p>
              </Panel>
            </aside>
          </div>
        </section>
      </main>
    </>
  );
}
