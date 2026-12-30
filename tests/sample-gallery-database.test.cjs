/* eslint-disable @typescript-eslint/no-require-imports -- Optional disposable PostgreSQL regression. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);
const url = process.env.GALLERY_TEST_DATABASE_URL;
const id = "497a9d39-85c0-4a6a-8677-53672c7d8448";
const other = "feb1eff9-31ac-41b4-85cd-50748318a75f";
async function sql(query, role = "service_role") {
  const result = await run("psql", [url, "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", "set role " + role + "; " + query]);
  return result.stdout.trim();
}
test("retention preserves existing guest identity and prevents resurrection", {skip: !url}, async () => {
  const db = new URL(url);
  assert.ok(["localhost","127.0.0.1","[::1]"].includes(db.hostname) && db.pathname.endsWith("_test"));
  await sql(`insert into public.event_galleries(id,title,password_hash,published,featured,created_at,expires_at)
    values('${id}','Synthetic sample','hash',true,true,now()-interval '5 days',now()+interval '25 days'),
          ('${other}','Standard','other',true,false,now()-interval '5 days',now()+interval '25 days');`);
  await assert.rejects(sql(`update public.event_galleries set expires_at=now()+interval '90 days' where id='${other}'`));
  assert.equal(await sql(`select public.change_sample_gallery('${id}',true)`),"f");
  const photo = await sql(`select public.reserve_event_photo('${id}')`);
  assert.match(photo,/^[0-9a-f-]{36}$/);
  assert.equal(await sql(`select public.change_sample_gallery('${id}',true)`),"f");
  await sql(`update public.event_photos set state='ready' where id='${photo}'`);
  assert.equal(await sql(`select public.change_sample_gallery('${id}',true)`),"t");
  assert.equal(await sql(`select password_hash||':'||published::text||':'||featured::text||':'||(expires_at>created_at+interval '720 hours')::text from public.event_galleries where id='${id}'`),"hash:true:true:true");
  assert.equal(await sql(`select public.reserve_event_photo('${id}')`),"");
  assert.equal(await sql(`select count(*) from public.expired_event_photos() where gallery_id='${id}'`),"0");
  const otherPhoto = await sql(`select public.reserve_event_photo('${other}')`);
  await sql(`update public.event_photos set state='ready' where id='${otherPhoto}'`);
  assert.equal(await sql(`select public.feature_event_gallery('${other}')`),"t");
  assert.equal(await sql(`select password_hash||':'||published::text||':'||featured::text from public.event_galleries where id='${id}'`),"hash:true:false");
  await assert.rejects(sql(`select public.change_sample_gallery('${id}',true)`,"anon"));
  assert.equal(await sql(`select public.change_sample_gallery('${id}',false)`),"t");
  assert.equal(await sql(`select public.change_sample_gallery('${id}',true)`),"f");
  assert.equal(await sql(`select count(*) from public.expired_event_photos() where gallery_id='${id}'`),"1");
});
