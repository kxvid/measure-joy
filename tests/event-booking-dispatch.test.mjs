import test from "node:test";
import assert from "node:assert/strict";
import {dueIntents,dispatchKey,dispatchOnce} from "../lib/event-booking-dispatch.ts";
const booking={id:"test-1",state:"paid",eventDate:"2027-02-02",balanceDate:"2027-01-19",balanceReminderDate:"2027-01-16",holdDate:"2027-02-01",balanceCents:24750,holdCents:25000,paidDate:"2027-01-01"};
function fixture(){
  const claims=new Map(),calls=[],queued=[];
  let paymentOverride={};
  const ledger={
    async claim(intent){const key=dispatchKey(intent);if(claims.has(key))return false;claims.set(key,{outcome:"started"});return true;},
    async finish(intent,result){claims.set(dispatchKey(intent),result);if(result.holdNotice)queued.push("hold_placed");}
  };
  const adapters={
    async sendTestNotice(intent,key){calls.push(key);return {accepted:true,providerId:"notice-test",test:true};},
    async testPayment(intent,key){calls.push(key);return {status:intent.purpose==="camera_hold"?"requires_capture":"succeeded",amount:intent.amount,
      currency:"usd",live:false,bookingId:intent.bookingId,purpose:intent.purpose,captureBefore:Date.now()/1000+86400,providerId:"pi_test",...paymentOverride};}
  };
  return {claims,calls,queued,ledger,adapters,setPayment(p){paymentOverride=p;}};
}
test("due dates exact; cancellation and reschedule blocked",()=>{
  for(const [date,purpose] of [["2027-01-16","balance_reminder"],["2027-01-19","balance_charge"],["2027-02-01","camera_hold"]])
    assert.deepEqual(dueIntents(booking,date).map(x=>x.purpose),["confirmation",purpose]);
  assert.deepEqual(dueIntents(booking,"2027-01-20").map(x=>x.purpose),["confirmation"]);
  assert.deepEqual(dueIntents({...booking,state:"cancelled"},"2027-01-19"),[]);
  assert.deepEqual(dueIntents({...booking,state:"reschedule_review"},"2027-01-19"),[]);
  assert.deepEqual(dueIntents({...booking,paidDate:"2027-01-17"},"2027-01-19").map(i=>i.purpose),["confirmation","balance_charge"]);
  assert.deepEqual(dueIntents(booking,"2027-02-01",true).map(x=>x.purpose),["confirmation","camera_hold","hold_placed"]);
});
test("duplicate/concurrent worker only dispatches each stable intent once",async()=>{
  const f=fixture();
  const intents=[...dueIntents(booking,"2027-01-16"),...dueIntents(booking,"2027-01-19"),...dueIntents(booking,"2027-02-01")];
  await Promise.all([...intents,...intents].map(i=>dispatchOnce(i,f.ledger,f.adapters)));
  assert.equal(f.calls.length,4);
  assert.equal(new Set(f.calls).size,4);
  assert.deepEqual(f.queued,["hold_placed"]);
});
test("decline, mismatched or expired hold, and indeterminate outcome require manual review, not retries",async()=>{
  for(const [patch,outcome] of [[{status:"requires_action"},"declined"],[{currency:"eur"},"indeterminate"],[{live:true},"indeterminate"],[{captureBefore:0},"indeterminate"],[{status:"processing"},"indeterminate"]]){
    const f=fixture();f.setPayment(patch);
    const intent=dueIntents(booking,"2027-02-01").find(i=>i.purpose==="camera_hold");
    assert.equal(await dispatchOnce(intent,f.ledger,f.adapters),outcome);
    assert.equal(await dispatchOnce(intent,f.ledger,f.adapters),"already_claimed");
    assert.equal(f.calls.length,1);assert.equal(f.queued.length,0);
  }
  const f=fixture();const intent=dueIntents(booking,"2027-01-19").find(i=>i.purpose==="balance_charge");
  f.ledger.finish=async()=>{throw Error("db timeout after payment")};
  await assert.rejects(dispatchOnce(intent,f.ledger,f.adapters));
  assert.equal(await dispatchOnce(intent,f.ledger,f.adapters),"already_claimed");
  assert.equal(f.calls.length,1);
});
import makeLoader from "./helpers/load-typescript.cjs";
test("test notice adapter never accepts customer recipients; explicit key and mode required",async()=>{
  const calls=[];
  class Resend {
    constructor(key){assert.equal(key,"dedicated-test-key");this.emails={send:async(data,opts)=>{calls.push([data,opts]);return {data:{id:"test-message"}};}};}
  }
  const overrides={resend:{Resend}};
  const intent=dueIntents(booking,"2027-01-16").find(i=>i.purpose==="balance_reminder");
  const key=dispatchKey(intent);
  const simulated=makeLoader(overrides,{})("lib/event-booking-test-email.ts");
  assert.match((await simulated.sendBookingTestEmail(intent,key,"Synthetic balance notice")).providerId,/^simulated:/);
  assert.equal(calls.length,0);
  const env={EVENT_BOOKING_SANDBOX:"true",EVENT_BOOKING_TEST_DISPATCH:"true",EVENT_BOOKING_TEST_EMAIL_TRANSPORT:"resend",EVENT_BOOKING_TEST_RESEND_KEY:"dedicated-test-key"};
  const adapter=makeLoader(overrides,env)("lib/event-booking-test-email.ts");
  assert.equal((await adapter.sendBookingTestEmail(intent,key,"Synthetic balance notice")).providerId,"resend-test:test-message");
  assert.equal(calls[0][0].to,"delivered@resend.dev");
  assert.equal(calls[0][1].idempotencyKey,key);
  for(const other of [{...env,VERCEL_ENV:"production"},{...env,RESEND_API_KEY:env.EVENT_BOOKING_TEST_RESEND_KEY}]){
    await assert.rejects(makeLoader(overrides,other)("lib/event-booking-test-email.ts").sendBookingTestEmail(intent,key,"Synthetic balance notice"));
  }
  assert.equal(calls.length,1);
});

test("immediate reminder precedes a same-day balance and fully paid booking still receives hold",()=>{
  const near={...booking,paidDate:"2027-01-19",balanceReminderDate:"2027-01-19"};
  assert.deepEqual(dueIntents(near,"2027-01-19").map(i=>i.purpose),["confirmation","balance_reminder","balance_charge"]);
  assert.deepEqual(dueIntents({...near,paidDate:"2027-01-20",balanceCents:0,balanceReminderDate:null},"2027-02-01").map(i=>i.purpose),["confirmation","camera_hold"]);
  assert.deepEqual(dueIntents({...near,paidDate:"2027-01-20"},"2027-02-01").map(i=>i.purpose),["confirmation"]);
});
