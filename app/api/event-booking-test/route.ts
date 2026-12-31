import { z } from "zod";
import { readAdminJson, adminErrorResponse, AdminRequestError } from "@/lib/admin-auth";
import { eventSandboxEnabled, eventSandbox, tokenDigest } from "@/lib/event-booking-sandbox";
import { agreementText, agreementVersion, validateAgreement, priceBooking } from "@/lib/event-booking";

const payload=z.discriminatedUnion("action",[
  z.object({action:z.literal("view"),token:z.string()}).strict(),
  z.object({action:z.literal("sign"),token:z.string(),printedName:z.string(),signature:z.string(),signedDate:z.string(),
    agreed:z.boolean(),cardConsent:z.boolean(),version:z.string(),photoOptOut:z.boolean().default(false)}).strict(),
]);
const noStore={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"};
export async function POST(request:Request){
  if(!eventSandboxEnabled()) return new Response(null,{status:404});
  try{
    if(request.headers.get("origin")!==new URL(request.url).origin || request.headers.get("sec-fetch-site")==="cross-site")
      throw new AdminRequestError(403,"Submit from the booking page.");
    const parsed=payload.safeParse(await readAdminJson(request));
    if(!parsed.success) throw new AdminRequestError(400,"Invalid booking input.");
    const input=parsed.data;
    let hashed:string;try{hashed=tokenDigest(input.token);} catch{throw new AdminRequestError(404,"Quote unavailable.");}
    const {db,stripe}=eventSandbox();
    const {data:row,error}=await db.from("event_booking_quotes").select("id,quote,deposit_cents,expires_at,stripe_session_id,state")
      .eq("token_hash",hashed).in("state",["approved","signed"]).gt("expires_at",new Date().toISOString()).maybeSingle();
    if(error||!row) throw new AdminRequestError(404,"Quote unavailable.");
    if(row.state==="approved"){
      let current;try{current=priceBooking(row.quote);}catch{throw new AdminRequestError(409,"Quote needs renewal.");}
      if(current.depositCents!==row.deposit_cents||current.balanceReminderDate!==row.quote.balanceReminderDate)throw new AdminRequestError(409,"Quote payment schedule changed; request an updated quote.");
    }
    if(input.action==="view") return Response.json({quote:row.quote,version:agreementVersion,terms:agreementText},{headers:noStore});
    let signed:ReturnType<typeof validateAgreement>;
    try{signed=validateAgreement(input);}catch{throw new AdminRequestError(400,"Name, signature, date and both permissions are required.");}
    // Stripe Checkout requires at least 30 minutes; hold quote for stable expiry.
    if(Date.parse(row.expires_at)-Date.now()<31*60000)throw new AdminRequestError(409,"Quote needs renewal.");
    const accepted=await db.rpc("sign_event_booking",{p_token_hash:hashed,p_agreement:signed});
    if(accepted.error||accepted.data!==row.id)throw new AdminRequestError(409,"Agreement already signed or quote unavailable.");
    const origin=new URL(request.url).origin;
    const session = row.stripe_session_id ? await stripe.checkout.sessions.retrieve(row.stripe_session_id) :
      await stripe.checkout.sessions.create({
        mode:"payment",payment_method_types:["card"],customer_creation:"always",
        customer_email:"event-booking-sandbox@example.com",
        payment_intent_data:{setup_future_usage:"off_session",metadata:{booking_purpose:"event_deposit",booking_id:row.id}},
        metadata:{booking_purpose:"event_deposit",booking_id:row.id},
        line_items:[{quantity:1,price_data:{currency:"usd",product_data:{name:row.quote.balanceCents?"Measure Joy event deposit (TEST ONLY)":"Measure Joy event payment in full (TEST ONLY)"},unit_amount:row.deposit_cents}}],
        expires_at:Math.floor(Date.parse(row.expires_at)/1000),
        success_url:origin+"/events/booking-test?result=test-paid",
        cancel_url:origin+"/events/booking-test",
      },{idempotencyKey:"event-test-deposit-"+row.id});
    if(session.livemode||session.status!=="open"||!session.url) throw new AdminRequestError(409,"Test checkout is unavailable.");
    const bind=await db.rpc("bind_event_booking_session",{p_id:row.id,p_session:session.id});
    if(bind.error||!bind.data)throw new AdminRequestError(409,"Test checkout could not be linked.");
    return Response.json({checkout:session.url},{headers:noStore});
  }catch(error){return adminErrorResponse(error);}
}
