import { NextResponse } from "next/server";
import { QUARTERS } from "@/lib/map/quarters";
import { pushConfigured } from "@/lib/push/send";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * FR-ALR-04: a phone turns alert notifications on (POST) or off (DELETE) for
 * its quarters, or for "all" of Fako (every approved alert). The body is the browser's PushSubscription plus quarters and
 * language. No account, name or phone number is needed.
 */
type Body = { subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; quarters?: string[]; lang?: string };

const validEndpoint = (e: unknown): e is string => {
  if (typeof e !== "string" || e.length > 1000) return false;
  try {
    return new URL(e).protocol === "https:";
  } catch {
    return false;
  }
};

export async function POST(req: Request) {
  if (!pushConfigured()) return NextResponse.json({ error: "Phone notifications are not set up on this server." }, { status: 503 });
  const b = (await req.json().catch(() => null)) as Body | null;
  const s = b?.subscription;
  if (!s || !validEndpoint(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth || s.keys.p256dh.length > 200 || s.keys.auth.length > 100)
    return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  const ids = new Set(QUARTERS.map((q) => q.id));
  const all = (b?.quarters ?? []).includes("all");
  const quarters = all ? [] : [...new Set(b?.quarters ?? [])].filter((q) => ids.has(q));
  if (!all && (!quarters.length || quarters.length > 5)) return NextResponse.json({ error: "Choose one to five quarters." }, { status: 400 });
  const lang = b?.lang === "fr" ? "fr" : "en";
  const db = supabaseAdmin();
  // replace this browser's quarters with the new choice
  await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
  const { error } = await db
    .from("push_subscriptions")
    .insert((all ? [null] : quarters).map((quarter_id) => ({ endpoint: s.endpoint, p256dh: s.keys!.p256dh, auth: s.keys!.auth, quarter_id, lang })));
  if (error) return NextResponse.json({ error: "Could not save." }, { status: 500 });
  return NextResponse.json({ ok: true, quarters: all ? ["all"] : quarters });
}

export async function DELETE(req: Request) {
  const b = (await req.json().catch(() => null)) as Body | null;
  const endpoint = b?.subscription?.endpoint;
  if (!validEndpoint(endpoint)) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  await supabaseAdmin().from("push_subscriptions").delete().eq("endpoint", endpoint);
  return NextResponse.json({ ok: true });
}
