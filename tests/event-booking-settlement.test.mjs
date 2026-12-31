import test from "node:test";
import assert from "node:assert/strict";
import {cameraSettlement, cancellationRefund, lateGalleryRefund, holdOperation, planRefunds, canCollectFallback} from "../lib/event-booking-settlement.ts";

test("itemized missing and damage liability is per camera, waiver covers accidental damage only",()=>{
  const items=[{camera:"A",kind:"missing"},{camera:"B",kind:"missing"},{camera:"C",kind:"accidental",repairCents:9000},{camera:"D",kind:"normal_wear"}];
  assert.deepEqual(cameraSettlement(items,5,false),{items:[{camera:"A",cents:25000},{camera:"B",cents:25000},{camera:"C",cents:9000},{camera:"D",cents:0}],totalCents:59000,holdCents:25000,additionalCents:34000});
  assert.equal(cameraSettlement(items,5,true).totalCents,50000);
  assert.equal(cameraSettlement([{camera:"E",kind:"other_damage",repairCents:40000}],1,true).totalCents,25000);
  assert.throws(()=>cameraSettlement([items[0],items[0]],5,false));
  assert.throws(()=>cameraSettlement(items,3,false));
  assert.throws(()=>cameraSettlement([{camera:"E",kind:"accidental",repairCents:-1}],1,false));
});
test("late refund is cumulative, starts after next-day deadline and caps at contract deposit",()=>{
  const base={eventDate:"2027-02-01",contractDepositCents:24750,alreadyRefundedCents:0};
  assert.equal(lateGalleryRefund({...base,asOfDate:"2027-02-02"}),0);
  assert.equal(lateGalleryRefund({...base,asOfDate:"2027-02-03"}),5000);
  assert.equal(lateGalleryRefund({...base,asOfDate:"2027-02-08",alreadyRefundedCents:15000}),9750);
  assert.equal(lateGalleryRefund({...base,asOfDate:"2027-02-08",deliveredDate:"2027-02-04",alreadyRefundedCents:10000}),0);
  assert.throws(()=>lateGalleryRefund({...base,asOfDate:"2027-02-04",deliveredDate:"2027-02-06"}));
});
test("cancellation refunds other payments and preserves only applicable contract deposit",()=>{
  const q={eventDate:"2027-02-01",contractDepositCents:24751,paidCents:49501,alreadyRefundedCents:0};
  assert.equal(cancellationRefund({...q,cancelDate:"2027-01-02",providerCancelled:false}),49501);
  assert.equal(cancellationRefund({...q,cancelDate:"2027-01-03",providerCancelled:false}),37125);
  assert.equal(cancellationRefund({...q,cancelDate:"2027-01-18",providerCancelled:false}),37125);
  assert.equal(cancellationRefund({...q,cancelDate:"2027-01-19",providerCancelled:false}),24750);
  assert.equal(cancellationRefund({...q,cancelDate:"2027-01-31",providerCancelled:true}),49501);
  assert.equal(cancellationRefund({...q,cancelDate:"2027-01-31",providerCancelled:true,alreadyRefundedCents:5000}),44501);
});
test("settlement never captures an expired authorization or refunds more than received",()=>{
  assert.deepEqual(holdOperation({mode:"authorization",status:"requires_capture",captureBefore:2000},0,1000),{action:"cancel",cents:0,additionalCents:0});
  assert.deepEqual(holdOperation({mode:"authorization",status:"requires_capture",captureBefore:2000},59000,1000),{action:"capture",cents:25000,additionalCents:34000});
  assert.throws(()=>holdOperation({mode:"authorization",status:"requires_capture",captureBefore:1000},10000,1000));
  assert.deepEqual(holdOperation({mode:"refundable_payment",status:"succeeded"},9000,1000),{action:"refund",cents:16000,additionalCents:0});
  assert.deepEqual(planRefunds([{id:"pi_initial",paidCents:25000,refundedCents:1000},{id:"pi_balance",paidCents:25000,refundedCents:0}],30000),[{id:"pi_initial",cents:24000},{id:"pi_balance",cents:6000}]);
  assert.throws(()=>planRefunds([{id:"pi_initial",paidCents:25000,refundedCents:1000}],25000));
});
test("fallback only after provider readback proves unsupported hold is closed without money moved",()=>{
  const result={unsupportedConfirmed:true,status:"canceled",amountReceived:0,amountCapturable:0,live:false};
  assert.equal(canCollectFallback(result),true);
  for(const patch of [{unsupportedConfirmed:false},{status:"processing"},{amountReceived:25000},{amountCapturable:25000},{live:true}])assert.equal(canCollectFallback({...result,...patch}),false);
});
test("hold release deadline never runs past card expiry or the third business day",async()=>{
  const {holdReleaseDeadline}=await import("../lib/event-booking-settlement.ts");
  const counted="2027-01-08T20:00:00Z"; // Friday noon Pacific.
  assert.equal(holdReleaseDeadline(counted,Date.parse("2027-01-10T12:00:00Z")/1000),"2027-01-10T11:55:00.000Z");
  assert.equal(holdReleaseDeadline(counted,Date.parse("2027-01-20T12:00:00Z")/1000),"2027-01-13T20:00:00.000Z");
});
test("settlement execution checks each receipt, stops on uncertainty, and never retries a durable key",async()=>{
  const {executeSettlement}=await import("../lib/event-booking-settlement.ts");
  const plan={bookingId:"test-booking",key:"camera",ledgerCount:0,actions:[{kind:"capture",id:"pi_hold",cents:25000},{kind:"charge",id:"camera_additional",cents:34000}]};
  let claimed=false,finished,called=[];
  const ledger={async claim(){if(claimed)return false;claimed=true;return true;},async finish(outcome,receipts){finished={outcome,receipts};}};
  const adapter=async(action,key)=>{called.push(key);return {id:"receipt-"+action.kind,kind:action.kind,cents:action.cents,live:action.kind==="charge",confirmed:true};};
  assert.equal(await executeSettlement(plan,ledger,adapter),"indeterminate");
  assert.equal(finished.outcome,"indeterminate");
  assert.equal(finished.receipts.length,1);
  assert.equal(await executeSettlement(plan,ledger,adapter),"already_claimed");
  assert.deepEqual(called,["mj-event-test:test-booking:camera:0","mj-event-test:test-booking:camera:1"]);
});
import makeLoader from "./helpers/load-typescript.cjs";
test("test settlement endpoint plans gallery refund, requires explicit execution, verifies receipt and refuses duplicates",async()=>{
  const {localDate}=await import("../lib/event-booking.ts");
  const id="84b3f701-ac08-4a6f-b5d5-f11a29c80499";
  const eventDate=localDate(new Date(Date.now()-3*86400000));
  const row={id,state:"paid",event_date:eventDate,quote:{contractDepositCents:24750},deposit_cents:49500,balance_cents:0,
    signed_agreement:{version:"2026-12-30-confirmed-v2"},stripe_session_id:"cs_test_x"};
  const initial={id:"pi_initial",livemode:false,currency:"usd",metadata:{booking_id:id,booking_purpose:"event_deposit"},amount_received:49500,
    customer:"cus_test",payment_method:"pm_test",setup_future_usage:"off_session",latest_charge:"ch_test",status:"succeeded"};
  let refunded=0,refundCalls=0,settlements=[],allow=true;
  const stripe={checkout:{sessions:{retrieve:async()=>({livemode:false,payment_status:"paid",metadata:initial.metadata,currency:"usd",amount_total:49500,payment_intent:initial.id,customer:initial.customer})}},
    paymentIntents:{retrieve:async()=>initial},charges:{retrieve:async()=>({livemode:false,paid:true,payment_intent:initial.id,currency:"usd",amount_captured:49500,amount_refunded:refunded})},
    refunds:{create:async(args,opts)=>{assert.equal(args.payment_intent,initial.id);assert.match(opts.idempotencyKey,/mj-event-test:.*:gallery:/);refundCalls++;refunded+=args.amount;return {id:"re_test",status:"succeeded",amount:args.amount,currency:"usd",payment_intent:initial.id};}}};
  const db={from(table){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:row}),then(resolve){return Promise.resolve({data:table==="event_booking_settlements"?settlements:[]}).then(resolve);}};return q;},
    async rpc(name,args){if(name==="claim_event_settlement"){if(settlements.length)return{data:false};settlements.push({kind:args.p_kind,outcome:"started"});return{data:true};}
      if(name==="finish_event_settlement"){settlements[0].outcome=args.p_outcome;settlements[0].receipts=args.p_receipts;return{data:true};}throw Error(name);}};
  class AdminRequestError extends Error {constructor(status,message){super(message);this.status=status;}}
  const overrides={"@/lib/event-booking-sandbox":{eventSandboxEnabled:()=>true,eventSandbox:()=>({db,stripe})},"@/lib/admin-auth":{
    AdminRequestError,requireAdminRequest:async()=>{if(!allow)throw new AdminRequestError(403,"Forbidden");},
    readAdminJson:async r=>r.json(),adminErrorResponse:e=>Response.json({error:e.message},{status:e.status??500})}};
  const route=makeLoader(overrides,{EVENT_BOOKING_TEST_DISPATCH:"true"})("app/api/admin/event-booking-test/settle/route.ts");
  const request=(execute)=>new Request("https://example.test",{method:"POST",body:JSON.stringify({bookingId:id,kind:"gallery",execute})});
  allow=false;assert.equal((await route.POST(request(true))).status,403);allow=true;
  const preview=await route.POST(request(false));assert.equal(preview.status,200);assert.equal((await preview.json()).plan.actions[0].cents,10000);assert.equal(refundCalls,0);
  const paid=await route.POST(request(true));assert.equal(paid.status,200);assert.equal((await paid.json()).outcome,"confirmed");
  assert.equal(refundCalls,1);assert.equal(settlements[0].receipts[0].id,"re_test");
  assert.equal((await (await route.POST(request(true))).json()).outcome,"nothing_due");assert.equal(refundCalls,1);
});
