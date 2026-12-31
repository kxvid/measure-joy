import test from "node:test";
import assert from "node:assert/strict";
import { agreementVersion, priceBooking, validateAgreement, verifyEventDeposit, bookingNotice } from "../lib/event-booking.ts";
const now = new Date("2027-01-02T07:00:00Z"); // January 1 in LA.
const request = {eventDate:"2027-02-02",package:"standard",extraHours:1,extraCameras:2,prints:true,waiver:true,approvedTravelCents:101};
test("server calculates exact cents, hold separate and LA dates", () => {
  const q = priceBooking(request,now);
  assert.deepEqual(q,{totalCents:94601,contractDepositCents:47301,depositCents:47301,balanceCents:47300,holdCents:25000,balanceDate:"2027-01-19",balanceReminderDate:"2027-01-16",holdDate:"2027-02-01"});
  assert.match(bookingNotice("balance_reminder",q,false),/\$473.00.*2027-01-19/);
  assert.throws(()=>bookingNotice("hold_placed",q,false));
  assert.match(bookingNotice("hold_placed",q,true),/3 business days/);
});
test("same-day and invalid prices cannot go to automatic booking", () => {
  for (const patch of [{eventDate:"2027-01-01"},{eventDate:"2027-02-30"},{extraHours:-1},{extraCameras:.1},{approvedTravelCents:-1},{package:"fake"},{package:"signature"},{package:"nationwide",prints:false}])
    assert.throws(()=>priceBooking({...request,...patch},now));
});
test("agreement requires separate signature, date, version and card consent", () => {
  const agreement = {printedName:"Example Tester",signature:"Example Tester",signedDate:"2027-01-01",version:agreementVersion,agreed:true,cardConsent:true};
  const signed = validateAgreement(agreement,now);
  assert.equal(signed.acceptedAt,now.toISOString());
  assert.match(signed.terms.join(" "), /\$250 per missing camera/);
  assert.match(signed.terms.join(" "), /within seven business days/);
  assert.match(signed.terms.join(" "), /opts out in writing/);
  for(const patch of [{signature:" "},{printedName:""},{signedDate:"2027-01-02"},{version:"old"},{agreed:false},{cardConsent:false}])
    assert.throws(()=>validateAgreement({...agreement,...patch},now));
});
test("deposit authentication is test-only and verifies booking identity, payment purpose and cents", () => {
  const expected = {bookingId:"book-1",sessionId:"cs_test_example",depositCents:47301};
  const e = {id:"evt_test_1",sessionId:expected.sessionId,bookingId:expected.bookingId,purpose:"event_deposit",currency:"usd",amountCents:47301,paid:true,live:false};
  assert.equal(verifyEventDeposit(e,expected),true);
  for(const patch of [{sessionId:"other"},{bookingId:"other"},{purpose:"product"},{amountCents:47300},{currency:"eur"},{paid:false},{live:true}]) assert.equal(verifyEventDeposit({...e,...patch},expected),false);
});

import makeLoader from "./helpers/load-typescript.cjs";
test("sandbox endpoints are disabled by default, including in production", async () => {
  for(const env of [{},{EVENT_BOOKING_SANDBOX:"true",VERCEL_ENV:"production",EVENT_BOOKING_TEST_STRIPE_KEY:"sk_test_x",EVENT_BOOKING_TEST_SUPABASE_URL:"https://fake.test",EVENT_BOOKING_TEST_SUPABASE_SERVICE_ROLE_KEY:"test"}]){
    const load=makeLoader({},env);
    for(const file of ["app/api/admin/event-booking-test/route.ts","app/api/event-booking-test/route.ts","app/api/event-booking-test/webhook/route.ts","app/api/admin/event-booking-test/dispatch/route.ts","app/api/admin/event-booking-test/settle/route.ts"]){
      const result=await load(file).POST(new Request("https://example.test",{method:"POST"}));
      assert.equal(result.status,404);
    }
  }
});
test("sandbox customer entry validates agreement, creates stable test checkout and reconciles webhook without customer mail",async()=>{
  let row;
  let signed;
  let paid=false;
  let creationKeys=[];
  let records=0;
  let event;
  const db={
    from(){
      const query={insert:(data)=>{row={id:"book-1",state:"approved",stripe_session_id:null,...data};return query;},single:async()=>({data:row}),select:()=>query,eq:()=>query,in:()=>query,gt:()=>query,maybeSingle:async()=>({data:row})};
      return query;
    },
    async rpc(name,args){
      if(name==="sign_event_booking"){if(!signed)signed=args.p_agreement;return{data:"book-1"};}
      if(name==="bind_event_booking_session"){row.stripe_session_id=args.p_session;row.state="signed";return{data:true};}
      if(name==="record_event_deposit"){if(!paid){records++;paid=true;}return{data:true};}
      throw Error(name);
    }
  };
  const stripe={checkout:{sessions:{
    create:async(args,options)=>{
      creationKeys.push(options.idempotencyKey);
      assert.equal(args.payment_intent_data.setup_future_usage,"off_session");
      assert.equal(args.metadata.booking_purpose,"event_deposit");
      assert.equal(args.line_items[0].price_data.unit_amount,row.deposit_cents);
      event={id:"cs_test_x",url:"https://checkout.stripe.com/test",status:"open",livemode:false,metadata:args.metadata,currency:"usd",amount_total:row.deposit_cents,payment_status:"unpaid"};
      return event;
    },retrieve:async()=>event,
  }},webhooks:{constructEvent:()=>({id:"evt_test_x",livemode:false,type:"checkout.session.completed",data:{object:event}})}};
  class AdminRequestError extends Error { constructor(status,message){super(message);this.status=status;} }
  const load=makeLoader({"@/lib/event-booking-sandbox":{eventSandboxEnabled:()=>true,eventSandbox:()=>({db,stripe}),tokenDigest:()=>hashForTest},"@/lib/admin-auth":{
    AdminRequestError,requireAdminRequest:async()=>{},readAdminJson:async req=>req.json(),adminErrorResponse:e=>Response.json({error:e.message},{status:e.status??500})
  }},{EVENT_BOOKING_TEST_WEBHOOK_SECRET:"test"});
  const hashForTest="a".repeat(64);
  const origin="https://example.test";
  const req=payload=>new Request(origin,{method:"POST",headers:{origin,"Content-Type":"application/json","stripe-signature":"test"},body:JSON.stringify(payload)});
  const today=new Date();
  const future=new Date(today.getTime()+50*86400000).toISOString().slice(0,10);
  const {localDate}=await import("../lib/event-booking.ts");
  const admin=load("app/api/admin/event-booking-test/route.ts");
  const customer=load("app/api/event-booking-test/route.ts");
  const hook=load("app/api/event-booking-test/webhook/route.ts");
  const created=await admin.POST(req({...request,eventDate:future,clientLabel:"Synthetic Tester",phone:"555-0100",venue:"Test Hall",startTime:"17:00",countContact:"Test Host"}));
  assert.equal(created.status,200);const {token}=await created.json();
  const seen=await customer.POST(req({action:"view",token}));assert.equal(seen.status,200);
  const input={action:"sign",token,printedName:"Synthetic Tester",signature:"Synthetic Tester",signedDate:localDate(today),version:agreementVersion,agreed:true,cardConsent:true};
  assert.equal((await customer.POST(req({...input,signature:""}))).status,400);
  assert.equal((await customer.POST(req(input))).status,200);
  assert.equal((await customer.POST(req(input))).status,200);
  assert.deepEqual(creationKeys,["event-test-deposit-book-1"]);
  assert.equal((await hook.POST(req({}))).status,409);
  event.payment_status="paid";
  assert.equal((await hook.POST(req({}))).status,200);
  assert.equal((await hook.POST(req({}))).status,200);
  assert.equal(records,1);
  assert.equal(signed.printedName,"Synthetic Tester");
  assert.equal(signed.photoOptOut,false);
});

test("paid confirmation copy includes the exact archived agreement, signature and separate hold", async () => {
  const { confirmationCopy } = await import("../lib/event-booking.ts");
  const signature = validateAgreement({printedName:"Example Tester",signature:"Example Tester",signedDate:"2027-01-01",version:agreementVersion,agreed:true,cardConsent:true},now);
  const text=confirmationCopy({...request,...priceBooking(request,now)},signature);
  assert.match(text,/Deposit paid: \$473.01/);
  assert.match(text,/Balance: \$473.00 due 2027-01-19/);
  assert.match(text,/Separate refundable camera hold: \$250.00/);
  assert.match(text,/Electronic signature: Example Tester/);
  for(const term of signature.terms)assert.ok(text.includes(term));
});

test("short-notice quote uses full payment below 14 days and immediate reminder on days 14–16",()=>{
  for(const [date,initial,balance,reminder] of [
    ["2027-01-02",94601,0,null],["2027-01-14",94601,0,null],
    ["2027-01-15",47301,47300,"2027-01-01"],["2027-01-17",47301,47300,"2027-01-01"],
    ["2027-01-18",47301,47300,"2027-01-01"],["2027-01-19",47301,47300,"2027-01-02"]
  ]) {
    const q=priceBooking({...request,eventDate:date},now);
    assert.equal(q.depositCents,initial);
    assert.equal(q.balanceCents,balance);
    assert.equal(q.contractDepositCents,47301);
    assert.equal(q.balanceReminderDate,reminder);
  }
});
test("review is a synthetic-only quote with no production or unset environment access",async()=>{
  const {bookingReviewEnabled,sampleBookingReview}=await import("../lib/event-booking-review.ts");
  assert.equal(bookingReviewEnabled("preview"),true);
  assert.equal(bookingReviewEnabled("production"),false);
  assert.equal(bookingReviewEnabled(undefined),false);
  const review=sampleBookingReview(now);
  assert.equal(review.quote.package,"wedding");
  assert.equal(review.quote.totalCents,102000);
  assert.equal(review.quote.depositCents,51000);
  assert.equal(review.version,agreementVersion);
});
