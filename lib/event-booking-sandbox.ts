import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

// Opt-in test-only environment, never uses the existing store's keys/database.
export function eventSandboxEnabled() {
  return process.env.EVENT_BOOKING_SANDBOX === "true" &&
    process.env.VERCEL_ENV !== "production" &&
    process.env.EVENT_BOOKING_TEST_STRIPE_KEY?.startsWith("sk_test_") === true &&
    !!process.env.EVENT_BOOKING_TEST_SUPABASE_URL &&
    process.env.EVENT_BOOKING_TEST_SUPABASE_URL !== process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!process.env.EVENT_BOOKING_TEST_SUPABASE_SERVICE_ROLE_KEY;
}
export function eventSandbox() {
  if (!eventSandboxEnabled()) throw new Error("Event booking sandbox is disabled");
  return {
    stripe: new Stripe(process.env.EVENT_BOOKING_TEST_STRIPE_KEY!),
    db: createClient(process.env.EVENT_BOOKING_TEST_SUPABASE_URL!,process.env.EVENT_BOOKING_TEST_SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken:false,persistSession:false } }),
  };
}
export function tokenDigest(token: unknown) {
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) throw new Error("Invalid quote link");
  return createHash("sha256").update(token).digest("hex");
}
