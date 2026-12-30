import type Stripe from "stripe";
import { eventSandbox, eventSandboxEnabled } from "@/lib/event-booking-sandbox";
import { verifyEventDeposit } from "@/lib/event-booking";
export async function POST(request:Request) {
  if(!eventSandboxEnabled())return new Response(null,{status:404});
  const secret=process.env.EVENT_BOOKING_TEST_WEBHOOK_SECRET;
  const signature=request.headers.get("stripe-signature");
  if(!signature||!secret)return new Response(null,{status:400});
  const {db,stripe}=eventSandbox();
  let event:Stripe.Event;
  try { event=stripe.webhooks.constructEvent(await request.text(),signature,secret); }
  catch{return new Response(null,{status:400});}
  if(event.livemode)return new Response(null,{status:400});
  if(event.type!=="checkout.session.completed"&&event.type!=="checkout.session.async_payment_succeeded")
    return Response.json({received:true});
  try{
    const session=await stripe.checkout.sessions.retrieve((event.data.object as Stripe.Checkout.Session).id);
    if(session.metadata?.booking_purpose!=="event_deposit")return Response.json({received:true});
    const id=session.metadata.booking_id;
    const {data:row,error}=await db.from("event_booking_quotes").select("id,stripe_session_id,deposit_cents").eq("id",id).maybeSingle();
    if(error||!row)return new Response(null,{status:500});
    if(!verifyEventDeposit({id:event.id,sessionId:session.id,purpose:session.metadata.booking_purpose,bookingId:id,
      currency:session.currency??"",amountCents:session.amount_total??-1,paid:session.payment_status==="paid",live:session.livemode},
      {bookingId:row.id,sessionId:row.stripe_session_id,depositCents:row.deposit_cents}))return new Response(null,{status:409});
    const recorded=await db.rpc("record_event_deposit",{p_id:id,p_session:session.id,p_amount:session.amount_total});
    if(recorded.error||!recorded.data)return new Response(null,{status:500});
    return Response.json({received:true});
  }catch{return new Response(null,{status:500});}
}
