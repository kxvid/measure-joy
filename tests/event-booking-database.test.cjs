/* eslint-disable @typescript-eslint/no-require-imports -- Disposable PostgreSQL regression */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);
const url = process.env.GALLERY_TEST_DATABASE_URL;
const id = "84b3f701-ac08-4a6f-b5d5-f11a29c8019c";
const hash = "a".repeat(64);
async function sql(query,role="service_role") {
  const result = await run("psql",[url,"-X","-qAt","-v","ON_ERROR_STOP=1","-c","set role "+role+"; "+query]);
  return result.stdout.trim();
}
test("immutable agreement, unique event day, idempotent paid deposit/outbox", {skip: !url}, async()=>{
  const db=new URL(url);assert.ok(["localhost","127.0.0.1","[::1]"].includes(db.hostname)&&db.pathname.endsWith("_test"));
  await sql(`insert into public.event_booking_quotes(id,token_hash,event_date,quote,deposit_cents,balance_cents,expires_at)
    values('${id}','${hash}',current_date+40,'{"test":true}',24750,24750,now()+interval '1 day')`);
  await assert.rejects(sql(`insert into public.event_booking_quotes(token_hash,event_date,quote,deposit_cents,balance_cents,expires_at)
    values('${"b".repeat(64)}',current_date+40,'{}',1,1,now()+interval '1 day')`));
  assert.equal(await sql(`select public.sign_event_booking('${hash}','{"printedName":"Synthetic","acceptedAt":"one"}')`),id);
  assert.equal(await sql(`select public.sign_event_booking('${hash}','{"printedName":"Synthetic","acceptedAt":"two"}')`),id);
  assert.equal(await sql(`select public.sign_event_booking('${hash}','{"printedName":"Altered"}')`),"");
  assert.equal(await sql(`select public.bind_event_booking_session('${id}','cs_live_one')`),"f");
  assert.equal(await sql(`select public.bind_event_booking_session('${id}',null)`),"f");
  assert.equal(await sql(`select public.bind_event_booking_session('${id}','cs_test_one')`),"t");
  assert.equal(await sql(`select public.bind_event_booking_session('${id}','cs_test_other')`),"f");
  assert.equal(await sql(`select public.record_event_deposit('${id}','cs_test_one',1)`),"f");
  assert.equal(await sql(`select public.record_event_deposit('${id}','cs_test_one',null)`),"f");
  const payments=await Promise.all(Array.from({length:4},()=>sql(`select public.record_event_deposit('${id}','cs_test_one',24750)`)));
  assert.deepEqual(payments,["t","t","t","t"]);
  assert.equal(await sql(`select signed_agreement->>'acceptedAt' from public.event_booking_quotes where id='${id}'`),"one");
  assert.equal(await sql(`select string_agg(purpose,',' order by purpose) from public.event_booking_outbox where booking_id='${id}'`),"balance_reminder,confirmation");
  await assert.rejects(sql("select signed_agreement from public.event_booking_quotes","anon"));
});
test("durable dispatch fences parallel claims, verifies prerequisite reminders/charges, and queues hold notice once", {skip: !url}, async()=>{
  const db=new URL(url);assert.ok(["localhost","127.0.0.1","[::1]"].includes(db.hostname)&&db.pathname.endsWith("_test"));
  const day="(clock_timestamp() at time zone 'America/Los_Angeles')::date";
  const reminder="84b3f701-ac08-4a6f-b5d5-f11a29c80201";
  const balance="84b3f701-ac08-4a6f-b5d5-f11a29c80202";
  const hold="84b3f701-ac08-4a6f-b5d5-f11a29c80203";
  for(const [i,days,bid] of [[1,17,reminder],[2,14,balance],[3,1,hold]]){
    await sql(`insert into public.event_booking_quotes(id,token_hash,event_date,quote,deposit_cents,balance_cents,
      expires_at,signed_agreement,stripe_session_id,paid_at,state)
      values('${bid}','${String(i).repeat(64)}',${day}+${days},'{}',24750,24750,now()+interval '1 day','{}','cs_test_${i}',now()-interval '30 days','paid')`);
  }
  await sql(`insert into public.event_booking_outbox(booking_id,purpose,not_before,payload) values('${reminder}','balance_reminder',${day},'{}')`);
  const claims=await Promise.all(Array.from({length:6},()=>sql(`select public.claim_event_dispatch('${reminder}','balance_reminder',${day},null)`)));
  assert.equal(claims.filter(x=>x==="t").length,1);
  assert.equal(await sql(`select public.finish_event_dispatch('${reminder}','balance_reminder','confirmed','simulated:notice',false)`),"t");
  assert.equal(await sql(`select public.claim_event_dispatch('${balance}','balance_charge',${day},24750)`),"f");
  await sql(`insert into public.event_booking_dispatches(booking_id,purpose,outcome) values('${balance}','balance_reminder','confirmed')`);
  assert.equal(await sql(`select public.claim_event_dispatch('${balance}','balance_charge',${day},1)`),"f");
  assert.equal(await sql(`select public.claim_event_dispatch('${balance}','balance_charge',${day},24750)`),"t");
  assert.equal(await sql(`select public.finish_event_dispatch('${balance}','balance_charge','indeterminate',null,false)`),"t");
  assert.equal(await sql(`select public.claim_event_dispatch('${balance}','balance_charge',${day},24750)`),"f");
  assert.equal(await sql(`select public.claim_event_dispatch('${hold}','camera_hold',${day},25000)`),"f");
  await sql(`insert into public.event_booking_dispatches(booking_id,purpose,outcome) values('${hold}','balance_charge','confirmed')`);
  assert.equal(await sql(`select public.claim_event_dispatch('${hold}','hold_placed',${day},null)`),"f");
  assert.equal(await sql(`select public.claim_event_dispatch('${hold}','camera_hold',${day},25000)`),"t");
  assert.equal(await sql(`select public.finish_event_dispatch('${hold}','camera_hold','confirmed','pi_test_hold',true)`),"t");
  assert.equal(await sql(`select public.finish_event_dispatch('${hold}','camera_hold','confirmed','pi_test_hold',true)`),"f");
  assert.equal(await sql(`select count(*) from public.event_booking_outbox where booking_id='${hold}' and purpose='hold_placed'`),"1");
  assert.equal(await sql(`select public.claim_event_dispatch('${hold}','hold_placed',${day},null)`),"t");
  await sql(`update public.event_booking_quotes set state='cancelled' where id='${hold}'`);
  assert.equal(await sql(`select public.claim_event_dispatch('${hold}','hold_placed',${day},null)`),"f");
  await assert.rejects(sql("select * from public.event_booking_dispatches","anon"));
});
test("near-date booking immediately queues reminder; D14 balance waits for confirmed reminder; full payment queues no balance", {skip: !url}, async()=>{
  const day="(clock_timestamp() at time zone 'America/Los_Angeles')::date";
  for(const [suffix,days,balance] of [["301",16,24750],["302",13,0]]){
    const bid="84b3f701-ac08-4a6f-b5d5-f11a29c80"+suffix;
    await sql(`insert into public.event_booking_quotes(id,token_hash,event_date,quote,deposit_cents,balance_cents,expires_at,signed_agreement,stripe_session_id,state)
      values('${bid}','${suffix.repeat(21)}x',${day}+${days},'{}',24750,${balance},now()+interval '1 day','{}','cs_test_${suffix}','signed')`);
    assert.equal(await sql(`select public.record_event_deposit('${bid}','cs_test_${suffix}',24750)`),"t");
    assert.equal(await sql(`select count(*) from public.event_booking_outbox where booking_id='${bid}' and purpose='balance_reminder' and not_before=${day}`),balance?"1":"0");
    if(balance)assert.equal(await sql(`select public.claim_event_dispatch('${bid}','balance_reminder',${day},null)`),"t");
  }
});
test("settlement ledger is at-most-once, fences unknown operations and cancels future dispatch", {skip: !url}, async()=>{
  const day="(clock_timestamp() at time zone 'America/Los_Angeles')::date";
  const bid="84b3f701-ac08-4a6f-b5d5-f11a29c80401";
  await sql(`insert into public.event_booking_quotes(id,token_hash,event_date,quote,deposit_cents,balance_cents,expires_at,signed_agreement,stripe_session_id,paid_at,state)
    values('${bid}','${"d".repeat(64)}',${day}+22,'{}',25000,25000,now()+interval '1 day','{}','cs_test_401',now(),'paid')`);
  const claims=await Promise.all(Array.from({length:5},()=>sql(`select public.claim_event_settlement('${bid}','gallery:1','gallery','{"ledgerCount":0}')`)));
  assert.equal(claims.filter(x=>x==="t").length,1);
  assert.equal(await sql(`select public.claim_event_settlement('${bid}','gallery:2','gallery','{"ledgerCount":0}')`),"f");
  assert.equal(await sql(`select public.finish_event_settlement('${bid}','gallery:1','confirmed','[]')`),"t");
  assert.equal(await sql(`select public.claim_event_settlement('${bid}','cancel','cancel','{"ledgerCount":1}')`),"t");
  assert.equal(await sql(`select state from public.event_booking_quotes where id='${bid}'`),"cancelled");
  assert.equal(await sql(`select public.finish_event_settlement('${bid}','cancel','indeterminate','[]')`),"t");
  assert.equal(await sql(`select public.claim_event_settlement('${bid}','cancel','cancel','{"ledgerCount":1}')`),"f");
  await assert.rejects(sql("select * from public.event_booking_settlements","anon"));
});
