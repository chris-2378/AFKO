/**
 * Delivery reports from Africa's Talking: id, status, phoneNumber, failureReason.
 * "Success" means the phone received it; "Failed" and "Rejected" mean it did not.
 */
import { supabaseAdmin } from "@/lib/supabase/server";
import { fields, tokenOk } from "@/lib/sms/webhook";

export async function POST(request: Request) {
  if (!tokenOk(request)) return new Response("Forbidden", { status: 403 });
  const f = await fields(request);
  if (!f.id) return new Response("OK");
  const status = f.status === "Success" ? "delivered" : f.status === "Failed" || f.status === "Rejected" ? "failed" : null;
  if (status) {
    // never downgrade a receipt the person already confirmed
    await supabaseAdmin()
      .from("alert_deliveries")
      .update({ status, error: status === "failed" ? (f.failureReason || f.status).slice(0, 200) : null })
      .eq("provider_message_id", f.id)
      .neq("status", "confirmed");
  }
  return new Response("OK");
}
