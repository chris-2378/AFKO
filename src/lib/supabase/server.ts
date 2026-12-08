import "server-only";
import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side Supabase client with the secret key. Bypasses RLS, so it is
 * only ever used in route handlers / server code that applies its own rules
 * (public projection, validation, rate limits). Never import from a client component.
 */
let admin: SupabaseClient | null = null;
export function supabaseAdmin(): SupabaseClient {
  if (!admin) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).");
    admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return admin;
}

/** Salted hash for device IDs and phone numbers (NFR-SEC-03). */
export function reporterHash(value: string) {
  const salt = process.env.REPORTER_HASH_SALT;
  if (!salt) throw new Error("REPORTER_HASH_SALT is not set.");
  return createHash("sha256").update(`${salt}:${value}`).digest("hex");
}
