import Stripe from "stripe";
import { z } from "zod";
import { eventSandboxEnabled,eventSandbox } from "@/lib/event-booking-sandbox";
import { requireAdminRequest,readAdminJson,adminErrorResponse,AdminRequestError } from "@/lib/admin-auth";
import { dueIntents,dispatchOnce,type BookingSchedule,type SandboxAdapters,type DispatchLedger,type Intent } from "@/lib/event-booking-dispatch";
import { localDate,confirmationCopy,bookingNotice } from "@/lib/event-booking";
import { sendBookingTestEmail } from "@/lib/event-booking-test-email";

const inputSchema=z.object({bookingId:z.uuid(),execute:z.boolean().default(false)}).strict();
export async function POST(request:Request){
  if(!eventSandboxEnabled())return new Response(null,{status:404});
  try{
    await requireAdminRequest(request);
    const parsed=inputSchema.safeParse(await readAdminJson(request));
    if(!parsed.success)throw new AdminRequestError(400,"One synthetic booking ID is required.");
    const {db,stripe}=eventSandbox();
    const {data:row,error}=await db.from("event_booking_quotes").select("*").eq("id",parsed.data.bookingId).maybeSingle();
    if(error||!row)throw new AdminRequestError(404,"Test booking unavailable.");
    if(row.state!=="paid")return Response.json({due:[]},{headers:{"Cache-Control":"no-store"}});
    const schedule:BookingSchedule={id:row.id,state:row.state,eventDate:row.event_date,balanceDate:row.quote.balanceDate,
      balanceReminderDate:row.quote.balanceReminderDate,holdDate:row.quote.holdDate,balanceCents:row.balance_cents,
      holdCents:25000,paidDate:localDate(new Date(row.paid_at))};
    const today=localDate(new Date());
    const intents=dueIntents(schedule,today);
    if(!parsed.data.execute)return Response.json({dryRun:true,due:intents},{headers:{"Cache-Control":"no-store"}});
    if(process.env.EVENT_BOOKING_TEST_DISPATCH!=="true")throw new AdminRequestError(403,"Test dispatch disabled.");
    const ledger:DispatchLedger={
      async claim(i){const r=await db.rpc("claim_event_dispatch",{p_id:i.bookingId,p_purpose:i.purpose,p_due:i.due,p_amount:i.amount??null});
        if(r.error)throw r.error;return r.data===true;},
      async finish(i,result){const r=await db.rpc("finish_event_dispatch",{p_id:i.bookingId,p_purpose:i.purpose,p_outcome:result.outcome,
        p_provider_id:result.providerId??null,p_hold_notice:result.holdNotice===true});
        if(r.error||r.data!==true)throw Error("Dispatch outcome needs reconciliation.");}
    };
    const adapters:SandboxAdapters={
      async sendTestNotice(intent,key){
        // Never transmit a supplied signature or client identity to the test
        // receiver. Archive stays private; provider simulation uses a synthetic copy.
        let text:string;
        if(intent.purpose==="confirmation")text=confirmationCopy({...row.quote,clientLabel:"Synthetic Test Customer",phone:"555-0100",venue:"Synthetic Test Venue",countContact:"Synthetic Test Contact"},{...row.signed_agreement,
          printedName:"Synthetic Test Customer",signature:"Synthetic Test Signature"});
        else if(intent.purpose==="balance_reminder")text=bookingNotice("balance_reminder",row.quote,false);
        else if(intent.purpose==="hold_placed")text=bookingNotice("hold_placed",row.quote,true);
        else throw Error("Unknown notice.");
        return sendBookingTestEmail(intent,key,text);
      },
      async testPayment(intent:Intent,key){
        // A test-only Stripe client is required. No fallback to live credentials.
        // Re-read original deposit + PaymentIntent; refuse absent or mismatched
        // saved card rather than attempting an unverified payment method.
        const s=await stripe.checkout.sessions.retrieve(row.stripe_session_id);
        if(s.livemode||s.payment_status!=="paid"||s.metadata?.booking_id!==row.id||s.metadata?.booking_purpose!=="event_deposit"||
           s.currency!=="usd"||s.amount_total!==row.deposit_cents||typeof s.payment_intent!=="string"||typeof s.customer!=="string")throw Error("Deposit not verified.");
        const deposit=await stripe.paymentIntents.retrieve(s.payment_intent);
        if(deposit.livemode||deposit.status!=="succeeded"||deposit.customer!==s.customer||typeof deposit.payment_method!=="string"||
           deposit.setup_future_usage!=="off_session")throw Error("Saved-card setup not verified.");
        const params:Stripe.PaymentIntentCreateParams={amount:intent.amount!,currency:"usd",customer:s.customer,payment_method:deposit.payment_method,
          off_session:true,confirm:true,payment_method_types:["card"],metadata:{booking_id:row.id,booking_purpose:intent.purpose}};
        if(intent.purpose==="camera_hold")params.capture_method="manual";
        let result:Stripe.PaymentIntent;
        try{result=await stripe.paymentIntents.create(params,{idempotencyKey:key});}
        catch(error){
          // Stripe may include a declined/require-action intent in a card error.
          // Unknown transport outcomes intentionally leave the claim fenced.
          if(error instanceof Stripe.errors.StripeCardError && error.payment_intent)result=error.payment_intent as Stripe.PaymentIntent;
          else throw error;
        }
        let captureBefore:number|undefined;
        if(intent.purpose==="camera_hold"&&result.status==="requires_capture"&&typeof result.latest_charge==="string"){
          const charge=await stripe.charges.retrieve(result.latest_charge);
          if(charge.livemode||charge.payment_intent!==result.id||charge.amount!==intent.amount||charge.currency!=="usd"||charge.captured)
            throw Error("Test authorization not verified.");
          captureBefore=charge.payment_method_details?.card?.capture_before;
        }
        return {providerId:result.id,live:result.livemode,amount:result.amount,currency:result.currency,
          status:result.status==="requires_confirmation"?"requires_action":result.status,
          bookingId:result.metadata.booking_id,purpose:result.metadata.booking_purpose as "balance_charge"|"camera_hold",captureBefore};
      }
    };
    const outcomes=[];
    for(const intent of intents)outcomes.push({purpose:intent.purpose,outcome:await dispatchOnce(intent,ledger,adapters)});
    const holdNotice=dueIntents(schedule,today,true).find(i=>i.purpose==="hold_placed");
    // Database claim independently requires confirmed authorization/outbox row.
    if(holdNotice)outcomes.push({purpose:holdNotice.purpose,outcome:await dispatchOnce(holdNotice,ledger,adapters)});
    return Response.json({testOnly:true,notices:process.env.EVENT_BOOKING_TEST_EMAIL_TRANSPORT==="resend"?"Resend test receiver only":"simulated; no email sent",outcomes},{headers:{"Cache-Control":"no-store"}});
  }catch(e){return adminErrorResponse(e);}
}
