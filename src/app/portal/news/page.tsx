import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { DeletePost, PostForm, RumourCheckForm } from "@/components/portal/content-forms";
import { PortalHeader } from "@/components/portal/portal-header";
import { LabelBadge } from "@/components/app/rumour-label";
import { requireMember } from "@/lib/auth/dal";
import { QUARTER_BY_ID } from "@/lib/map/quarters";
import { agoFrom } from "@/lib/reports";
import { groupRumours, smsSpikes, type Submission } from "@/lib/rumours";
import { supabaseAdmin } from "@/lib/supabase/server";
import { supabaseSession } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "News and rumours · AFKO portal", robots: { index: false, follow: false } };

const DONE: Record<string, string> = {
  checked: "Rumour check published. It is on the public news page now, under your organisation's name.",
  review: "Published as Under review. Update it with a new check when you know more.",
  dismissed: "Dismissed. It no longer appears in the queue.",
  deleted: "Post deleted from the public news page.",
};

/** FR-ORG-08, FR-ORG-09: the trending-rumours queue and posting under your own organisation. */
export default async function NewsPortalPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const member = await requireMember("publish_news", "/portal/news");
  const db = await supabaseSession();
  const nowIso = new Date().toISOString();
  const [subs, sms, own] = await Promise.all([
    db.from("rumour_submissions").select("id,text,source,quarter_id,created_at,status").in("status", ["new", "checking"]).order("created_at", { ascending: false }).limit(300),
    // SMS text is read on the server only; members see words and counts, never numbers
    supabaseAdmin()
      .from("sms_messages")
      .select("text,created_at,phone_hash")
      .eq("direction", "in")
      .gte("created_at", new Date(Date.parse(nowIso) - 24 * 3600_000).toISOString())
      .limit(2000),
    db.from("posts").select("id,category,title,verdict_label,published_at").eq("organisation_id", member.org!.id).order("published_at", { ascending: false }).limit(30),
  ]);
  const groups = groupRumours((subs.data ?? []) as Submission[]);
  const spikes = smsSpikes(sms.data ?? [], Date.parse(nowIso));
  const org = member.org!.shortName;

  return (
    <>
      <Navbar />
      <main id="top">
        <PortalHeader member={member} current="news" title="News and rumours" intro={`Answer what people are hearing, and publish news. Everything here is published under ${org}.`} />
        <section className="bg-paper px-5 pb-24 pt-8 md:pt-10">
          {done && DONE[done] && (
            <p role="status" className="mx-auto mb-6 max-w-[1080px] rounded-2xl border border-forest/25 bg-forest/8 px-5 py-4 font-semibold text-forest">
              {DONE[done]}
            </p>
          )}
          <div className="mx-auto grid max-w-[1080px] grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="grid content-start gap-8">
              <div>
                <h2 className="font-display text-[1.7rem] text-charcoal">Trending rumours</h2>
                <p className="mt-1 text-[0.92rem] text-slate">Sent in by the public on the website and by SMS. Similar messages are grouped.</p>
                {groups.length === 0 ? (
                  <p className="mt-3 rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-6 text-slate">No rumours waiting.</p>
                ) : (
                  <ol className="mt-3 grid gap-4">
                    {groups.map((g, i) => (
                      <li key={g.ids[0]} className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
                        <p className="text-[0.82rem] font-semibold text-slate">
                          {g.count} {g.count === 1 ? "person" : "people"}
                          {g.sms ? ` · ${g.sms} by SMS` : ""}
                          {g.quarters.length ? ` · ${g.quarters.map((q) => QUARTER_BY_ID[q]?.name ?? q).join(", ")}` : ""} · latest {agoFrom(g.last)}
                          {g.status === "checking" ? " · marked Under review" : ""}
                        </p>
                        <p className="mt-2 text-[1.08rem] font-semibold leading-snug text-charcoal">&ldquo;{g.text}&rdquo;</p>
                        <details className="mt-3 rounded-2xl bg-paper p-4" open={i === 0 && g.status === "new"}>
                          <summary className="cursor-pointer font-semibold text-charcoal">Check this rumour</summary>
                          <div className="mt-3">
                            <RumourCheckForm ids={g.ids} rumour={g.text} />
                          </div>
                        </details>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {spikes.length > 0 && (
                <div>
                  <h2 className="font-display text-[1.4rem] text-charcoal">Sudden words in SMS</h2>
                  <p className="mt-1 text-[0.92rem] text-slate">Words many different phones sent in the last hour, far more than usual.</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {spikes.map((s) => (
                      <li key={s.word} className="rounded-full border border-mist bg-white px-3.5 py-1.5 text-[0.88rem] text-charcoal">
                        <strong>{s.word.toLowerCase()}</strong> · {s.phones} phones
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h2 className="font-display text-[1.4rem] text-charcoal">Published by {org}</h2>
                {(own.data ?? []).length === 0 ? (
                  <p className="mt-2 text-slate">Nothing yet.</p>
                ) : (
                  <ul className="mt-3 divide-y divide-mist/60 rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)]">
                    {(own.data ?? []).map((p) => (
                      <li key={p.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.8rem] font-semibold text-slate">
                            {p.category} · {agoFrom(p.published_at)}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold text-charcoal">
                            {p.verdict_label && <LabelBadge label={p.verdict_label} />}
                            <span className="min-w-0">{p.title}</span>
                          </p>
                        </div>
                        <DeletePost postId={p.id} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <aside className="grid content-start gap-5">
              <div className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
                <h2 className="font-display text-[1.4rem] text-charcoal">New post</h2>
                <div className="mt-3">
                  <PostForm orgName={org} />
                </div>
              </div>
              <details className="rounded-[1.5rem] border border-mist/60 bg-white shadow-[0_14px_40px_-30px_rgb(34_42_94/0.6)] p-5 md:p-6">
                <summary className="cursor-pointer font-display text-[1.25rem] text-charcoal">Check a rumour not in the queue</summary>
                <div className="mt-3">
                  <RumourCheckForm ids={[]} rumour="" />
                </div>
              </details>
            </aside>
          </div>
        </section>
      </main>
    </>
  );
}
