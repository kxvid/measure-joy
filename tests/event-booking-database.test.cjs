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
