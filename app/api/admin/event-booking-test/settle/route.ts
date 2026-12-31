import { z } from "zod";
import type Stripe from "stripe";
import { eventSandbox, eventSandboxEnabled } from "@/lib/event-booking-sandbox";
import { requireAdminRequest,readAdminJson,adminErrorResponse,AdminRequestError } from "@/lib/admin-auth";
import { localDate } from "@/lib/event-booking";
import { cameraSettlement,cancellationRefund,lateGalleryRefund,holdOperation,planRefunds,canCollectFallback,executeSettlement,holdReleaseDeadline,type SettlementAction,type SettlementPlan } from "@/lib/event-booking-settlement";
import { sendBookingTestEmail } from "@/lib/event-booking-test-email";

const base={bookingId:z.uuid(),execute:z.boolean().default(false)};
const schema=z.discriminatedUnion("kind",[
  z.object({...base,kind:z.literal("gallery"),deliveredDate:z.iso.date().optional()}).strict(),
  z.object({...base,kind:z.literal("cancel"),providerCancelled:z.boolean()}).strict(),
  z.object({...base,kind:z.literal("camera"),countedAt:z.iso.datetime(),items:z.array(z.object({
    camera:z.string().trim().min(1).max(50),kind:z.enum(["missing","normal_wear","accidental","other_damage"]),repairCents:z.number().int().nonnegative().optional()
  }).strict()).max(105)}).strict(),
  z.object({...base,kind:z.literal("fallback"),unsupportedConfirmed:z.literal(true)}).strict(),
  z.object({...base,kind:z.literal("release"),countedAt:z.iso.datetime().optional()}).strict(),
]);
const headers={"Cache-Control":"private, no-store"};
export async function POST(request:Request){
  if(!eventSandboxEnabled())return new Response(null,{status:404});
  try{
    await requireAdminRequest(request);
    const input=schema.parse(await readAdminJson(request));
    if(input.execute&&process.env.EVENT_BOOKING_TEST_DISPATCH!=="true")throw new AdminRequestError(403,"Test dispatch disabled.");
    const {db,stripe}=eventSandbox();
    const {data:row,error}=await db.from("event_booking_quotes").select("*").eq("id",input.bookingId).maybeSingle();
    if(error||!row||row.state!=="paid"||row.signed_agreement?.version!=="2026-12-30-confirmed-v2")throw new AdminRequestError(409,"Confirmed test booking required.");
    const d=await db.from("event_booking_dispatches").select("*").eq("booking_id",row.id);
    const l=await db.from("event_booking_settlements").select("*").eq("booking_id",row.id);
    if(d.error||l.error||!d.data||!l.data||l.data.some(v=>v.outcome!=="confirmed")||d.data.some(v=>v.outcome==="started"))throw new AdminRequestError(409,"Reconcile prior test operation first.");
    const dispatch=(purpose:string)=>d.data.find(v=>v.purpose===purpose);
    const lookup=async(id:string,purpose:string)=>{
      const p=await stripe.paymentIntents.retrieve(id);
      if(p.livemode||p.currency!=="usd"||p.metadata.booking_id!==row.id||p.metadata.booking_purpose!==purpose)throw Error("Test payment identity mismatch");
      return p;
    };
    const session=await stripe.checkout.sessions.retrieve(row.stripe_session_id);
    if(session.livemode||session.payment_status!=="paid"||session.metadata?.booking_id!==row.id||session.currency!=="usd"||
       session.metadata?.booking_purpose!=="event_deposit"||session.amount_total!==row.deposit_cents||
       typeof session.payment_intent!=="string"||typeof session.customer!=="string")throw Error("Test booking payment not verified");
    const initial=await lookup(session.payment_intent,"event_deposit");
    if(initial.status!=="succeeded"||initial.amount_received!==row.deposit_cents||initial.customer!==session.customer||
       typeof initial.payment_method!=="string"||initial.setup_future_usage!=="off_session")throw Error("Test saved payment method not verified");
    const paymentMethod=initial.payment_method;
    const customer=session.customer;
    const paid=[initial];
    const balance=dispatch("balance_charge");
    if(balance?.outcome==="confirmed"){
      const p=await lookup(balance.provider_id,"balance_charge");
      if(p.status!=="succeeded"||p.amount_received!==row.balance_cents||p.customer!==customer)throw Error("Balance mismatch");
      paid.push(p);
    } else if(balance&&balance.outcome!=="declined") throw Error("Balance requires reconciliation");
    const payments=await Promise.all(paid.map(async p=>{
      if(typeof p.latest_charge!=="string")throw Error("Charge unavailable");
      const charge=await stripe.charges.retrieve(p.latest_charge);
      if(charge.livemode||!charge.paid||charge.payment_intent!==p.id||charge.currency!=="usd"||charge.amount_captured!==p.amount_received)throw Error("Charge mismatch");
      return {id:p.id,paidCents:p.amount_received,refundedCents:charge.amount_refunded};
    }));
    const now=new Date(),today=localDate(now),quote=row.quote;
    if(!Number.isSafeInteger(quote.contractDepositCents)||quote.contractDepositCents<=0)throw Error("Missing contract deposit");
    const plan:SettlementPlan={bookingId:row.id,key:input.kind==="gallery"?"gallery:"+today:input.kind,ledgerCount:l.data.length,actions:[]};
    const add=(a:SettlementAction)=>plan.actions.push(a);
    const fallback=l.data.find(v=>v.kind==="fallback");
    const holdDispatch=dispatch("camera_hold");
    let hold:Stripe.PaymentIntent|undefined;
    let captureBefore:number|undefined;
    if(fallback){
      const receipt=fallback.receipts.find((v:{kind:string})=>v.kind==="charge");
      if(!receipt)throw Error("Fallback receipt missing");
      hold=await lookup(receipt.id,"camera_fallback");
    }else if(holdDispatch?.provider_id){
      hold=await lookup(holdDispatch.provider_id,"camera_hold");
      if(hold.status==="requires_capture"&&typeof hold.latest_charge==="string"){
        const c=await stripe.charges.retrieve(hold.latest_charge);
        if(c.livemode||c.payment_intent!==hold.id||c.captured||c.amount!==25000)throw Error("Hold mismatch");
        captureBefore=c.payment_method_details?.card?.capture_before;
      }
    }
    if(hold&&(hold.customer!==customer||hold.amount!==25000))throw Error("Hold identity mismatch");
    const refundEvents=(amount:number)=>{for(const p of planRefunds(payments,amount))add({kind:"refund",id:p.id,cents:p.cents});};
    const refunded=payments.reduce((v,p)=>v+p.refundedCents,0);
    const paidCents=payments.reduce((v,p)=>v+p.paidCents,0);
    const settleHold=(liability:number)=>{
      if(!hold||hold.status==="canceled"){
        if(holdDispatch&&!hold)throw Error("Hold requires reconciliation");
        if(liability)add({kind:"charge",id:"camera_additional",cents:liability});
        return;
      }
      // A prior reviewed full release can leave a successful, fully refunded
      // fallback PaymentIntent. Never refund it twice or assume a charge remains.
      if(fallback&&l.data.some(v=>v.kind==="release")){
        if(liability)add({kind:"charge",id:"camera_additional",cents:liability});
        return;
      }
      const op=holdOperation({mode:fallback?"refundable_payment":"authorization",status:hold.status,captureBefore},liability,+now/1000);
      if(op.action!=="refund"||op.cents)add({kind:op.action,id:hold.id,cents:op.cents});
      if(op.additionalCents)add({kind:"charge",id:"camera_additional",cents:op.additionalCents});
    };
    if(input.kind==="gallery"){
      if(today<=row.event_date)throw new AdminRequestError(409,"Event has not finished.");
      refundEvents(lateGalleryRefund({eventDate:row.event_date,asOfDate:today,deliveredDate:input.deliveredDate,
        contractDepositCents:quote.contractDepositCents,alreadyRefundedCents:refunded}));
    }else if(input.kind==="cancel"){
      if(today>=row.event_date||l.data.some(v=>v.kind==="camera"||v.kind==="gallery"))throw new AdminRequestError(409,"Cancellation needs review.");
      refundEvents(cancellationRefund({eventDate:row.event_date,cancelDate:today,contractDepositCents:quote.contractDepositCents,
        paidCents,alreadyRefundedCents:refunded,providerCancelled:input.providerCancelled}));
      settleHold(0);
    }else if(input.kind==="fallback"){
      if(today!==quote.holdDate||!hold||holdDispatch?.outcome!=="declined"||fallback||
        !canCollectFallback({unsupportedConfirmed:input.unsupportedConfirmed,status:hold.status,amountReceived:hold.amount_received,amountCapturable:hold.amount_capturable,live:hold.livemode}))
        throw new AdminRequestError(409,"Verify the unsupported authorization was canceled without a charge first.");
      add({kind:"charge",id:"camera_fallback",cents:25000});
      add({kind:"notice",id:"fallback_receipt",cents:0,text:"A refundable $250 test payment was collected instead of an authorization hold. Refund timing follows the signed agreement."});
    }else if(input.kind==="release"){
      if(!hold)throw new AdminRequestError(409,"No verified hold or refundable payment.");
      if(input.countedAt){
        if(Date.parse(input.countedAt)>+now||localDate(new Date(input.countedAt))<row.event_date)throw Error("Invalid count time");
      }else if(!captureBefore||captureBefore*1000-+now>86400000)throw new AdminRequestError(409,"Confirm the count or impending card expiry.");
      settleHold(0);
    }else{
      const counted=new Date(input.countedAt);
      if(+counted>+now||localDate(counted)<row.event_date||Date.parse(today+"T00:00:00Z")-Date.parse(row.event_date+"T00:00:00Z")>7*86400000)
        throw new AdminRequestError(409,"Camera inspection outside approved window.");
      const itemized=cameraSettlement(input.items,6+quote.extraCameras,quote.waiver);
      add({kind:"notice",id:"itemization",cents:0,text:"Synthetic camera inspection: "+itemized.items.map((i,index)=>"Camera "+(index+1)+": $"+(i.cents/100).toFixed(2)).join("; ")});
      settleHold(itemized.totalCents);
    }
    if(!input.execute)return Response.json({dryRun:true,plan,releaseDeadline:input.kind==="release"&&input.countedAt?holdReleaseDeadline(input.countedAt,captureBefore):null},{headers});
    if(!plan.actions.length&&input.kind!=="cancel")return Response.json({testOnly:true,outcome:"nothing_due"},{headers});
    const outcome=await executeSettlement(plan,{
      async claim(){const r=await db.rpc("claim_event_settlement",{p_id:row.id,p_key:plan.key,p_kind:input.kind,p_plan:plan});if(r.error)throw r.error;return r.data===true;},
      async finish(outcome,receipts){const r=await db.rpc("finish_event_settlement",{p_id:row.id,p_key:plan.key,p_outcome:outcome,p_receipts:receipts});if(r.error||r.data!==true)throw Error("Reconcile test settlement.");}
    },async(action,key)=>{
      let id:string,confirmed=false,live=false;
      if(action.kind==="notice"){
        const receipt=await sendBookingTestEmail({bookingId:row.id,purpose:"settlement_notice"},key,action.text??"Test settlement");
        id=receipt.providerId;confirmed=receipt.test&&receipt.accepted;
      }else if(action.kind==="refund"){
        const refund=await stripe.refunds.create({payment_intent:action.id,amount:action.cents,metadata:{booking_id:row.id,booking_purpose:input.kind}},{idempotencyKey:key});
        id=refund.id;live=(await stripe.paymentIntents.retrieve(action.id)).livemode;confirmed=refund.status==="succeeded"&&refund.amount===action.cents&&refund.currency==="usd"&&refund.payment_intent===action.id;
      }else{
        let result:Stripe.PaymentIntent;
        if(action.kind==="charge")result=await stripe.paymentIntents.create({amount:action.cents,currency:"usd",customer,payment_method:paymentMethod,
          off_session:true,confirm:true,payment_method_types:["card"],metadata:{booking_id:row.id,booking_purpose:action.id}},{idempotencyKey:key});
        else if(action.kind==="capture")result=await stripe.paymentIntents.capture(action.id,{amount_to_capture:action.cents},{idempotencyKey:key});
        else result=await stripe.paymentIntents.cancel(action.id,{}, {idempotencyKey:key});
        id=result.id;live=result.livemode;
        confirmed=result.currency==="usd"&&result.customer===customer&&result.metadata.booking_id===row.id&&
          (action.kind==="charge"?result.metadata.booking_purpose===action.id:result.id===action.id)&&
          (action.kind==="cancel"?result.status==="canceled"&&result.amount_received===0:result.status==="succeeded"&&result.amount_received===action.cents);
      }
      return {id,kind:action.kind,cents:action.cents,live,confirmed};
    });
    return Response.json({testOnly:true,outcome},{headers});
  }catch(e){return adminErrorResponse(e instanceof z.ZodError?new AdminRequestError(400,"Invalid test settlement input."):e);}
}
