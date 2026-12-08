import { NextResponse } from "next/server";
import { getMember } from "@/lib/auth/dal";
import { pushConfigured } from "@/lib/push/send";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * A signed-in portal member turns staff alerts on (POST) or off (DELETE) for
 * this device. The body is the browser's PushSubscription.
 */
type Body = { subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }; label?: string };

const validEndpoint = (e: unknown): e is string => {
  if (typeof e !== "string" || e.length > 1000) return false;
  try {
    return new URL(e).protocol === "https:";
  } catch {
    return false;
  }
};

export async function POST(req: Request) {
  const m = await getMember();
  if (!m) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ error: "Phone notifications are not set up on this server." }, { status: 503 });
  const b = (await req.json().catch(() => null)) as Body | null;
  const s = b?.subscription;
  if (!s || !validEndpoint(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth || s.keys.p256dh.length > 200 || s.keys.auth.length > 100)
    return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  const { error } = await supabaseAdmin()
    .from("staff_devices")
    .upsert(
      { profile_id: m.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, label: (b?.label ?? "").slice(0, 80) || null },
      { onConflict: "endpoint" },
    );
  if (error) return NextResponse.json({ error: "Could not save this device." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const m = await getMember();
  if (!m) return NextResponse.json({ error: "Sign in to the portal first." }, { status: 401 });
  const b = (await req.json().catch(() => null)) as Body | null;
  const endpoint = b?.subscription?.endpoint;
  if (!validEndpoint(endpoint)) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  await supabaseAdmin().from("staff_devices").delete().eq("endpoint", endpoint).eq("profile_id", m.id);
  return NextResponse.json({ ok: true });
}
