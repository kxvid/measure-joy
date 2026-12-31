import { randomBytes } from "node:crypto";
import { z } from "zod";
import { requireAdminRequest, readAdminJson, adminErrorResponse, AdminRequestError } from "@/lib/admin-auth";
import { eventSandboxEnabled, eventSandbox, tokenDigest } from "@/lib/event-booking-sandbox";
import { priceBooking, type BookingQuote, type BookingDetails } from "@/lib/event-booking";

const quoteInput = z.object({ eventDate:z.string(),package:z.enum(["standard","wedding","signature","nationwide"]),
  extraHours:z.number(),extraCameras:z.number(),prints:z.boolean(),waiver:z.boolean(),approvedTravelCents:z.number(),
  clientLabel:z.string().trim().min(2).max(120),phone:z.string().trim().min(5).max(40),venue:z.string().trim().min(3).max(240),
  startTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),countContact:z.string().trim().min(2).max(120) }).strict();
export async function POST(request: Request) {
  if (!eventSandboxEnabled()) return new Response(null,{status:404});
  try {
    await requireAdminRequest(request);
    const p = quoteInput.safeParse(await readAdminJson(request));
    if (!p.success) throw new AdminRequestError(400,"Valid approved quote required.");
    const quote:BookingQuote & BookingDetails = p.data;
    let price: ReturnType<typeof priceBooking>;
    try { price=priceBooking(quote); } catch { throw new AdminRequestError(400,"Quote needs manual review."); }
    const {db}=eventSandbox();
    const token = randomBytes(32).toString("hex");
    const expiry = new Date(Date.now()+2*3600000).toISOString();
    const {data,error}=await db.from("event_booking_quotes").insert({ token_hash:tokenDigest(token),event_date:quote.eventDate,
      quote:{...quote,...price},deposit_cents:price.depositCents,balance_cents:price.balanceCents,expires_at:expiry }).select("id").single();
    if(error||!data) throw new AdminRequestError(409,"Date unavailable or quote could not be saved.");
    // Keep the token out of URLs, logs and analytics.
    return Response.json({ path:"/events/booking-test",token,bookingId:data.id,expiresAt:expiry },{headers:{"Cache-Control":"no-store"}});
  } catch(error) { return adminErrorResponse(error); }
}
