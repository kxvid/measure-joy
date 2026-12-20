import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import makeLoader from "./helpers/load-typescript.cjs";
import { newGalleryPassword, verifyGalleryPassword } from "../lib/gallery-security.ts";
import { prepareUpload } from "../lib/gallery-upload.ts";
import { GET as cleanup } from "../app/api/cron/event-galleries/route.ts";
import { GET as adminList, POST as adminChange } from "../app/api/admin/galleries/route.ts";
import { POST as upload } from "../app/api/admin/galleries/[id]/route.ts";
import { GET as adminPhoto } from "../app/api/admin/galleries/[id]/[photoId]/route.ts";
import { getAdminStatus } from "../app/actions/auth-admin.ts";
import { updateContent, updateSectionContent } from "../app/actions/content.ts";
import { PUT as saveContent } from "../app/api/admin/content/route.ts";

const origin = "https://www.measurejoy.org";
const id = "9be88b0d-33fe-403f-9e94-a97c0e7358a8";
const photoId = "c49d0d50-2eae-46cf-aa44-2b6910583b29";
const post = (body, type = "application/json", site = origin) =>
  new Request(origin + "/api/admin/galleries", {
    method: "POST",
    body,
    headers: { origin: site, "content-type": type },
  });

test("all gallery endpoints and existing CMS require a verified allowlisted primary admin", async () => {
  const oldEmail = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = "admin@example.com";
  const context = { params: Promise.resolve({ id, photoId }) };
  try {
    for (const [account, status] of [
      [null, 401],
      ["wrong", 403],
      ["unverified", 403],
      ["missing-primary", 403],
    ]) {
      globalThis.formTestUser = account
        ? {
            primaryEmailAddressId: account === "missing-primary" ? "absent" : "email",
            emailAddresses: [
              {
                id: "email",
                emailAddress: account === "wrong" ? "other@example.com" : "admin@example.com",
                verification: { status: account === "unverified" ? "unverified" : "verified" },
              },
            ],
          }
        : null;
      for (const response of [
        await adminList(),
        await adminChange(post("{}")),
        await upload(post(""), context),
        await adminPhoto(post(""), context),
      ])
        assert.equal(response.status, status);
    }
    globalThis.formTestUser.primaryEmailAddressId = "email";
    assert.equal((await getAdminStatus()).isAdmin, true);
    assert.equal(
      (await adminChange(post("{}", "application/json", "https://other.example"))).status,
      403,
    );
    assert.equal((await upload(post("bad", "image/jpeg", "https://other.example"), context)).status, 403);
    const entries = { gallery_url: "https://photos.example.com/album" };
    assert.equal((await saveContent(post(JSON.stringify({ section: "event", entries })))).status, 400);
    assert.equal((await updateContent("event", "gallery_url", entries.gallery_url)).success, false);
    assert.equal((await updateSectionContent("event", entries)).success, false);
  } finally {
    globalThis.formTestUser = null;
    if (oldEmail === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = oldEmail;
  }
});

test("passwords are generated separately per album and tolerate phone formatting", async () => {
  const first = await newGalleryPassword(),
    second = await newGalleryPassword();
  assert.match(first.password, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){2}$/);
  assert(!first.passwordHash.includes(first.password));
  assert.equal(
    await verifyGalleryPassword(first.password.toLowerCase().replaceAll("-", " "), first.passwordHash),
    true,
  );
  assert.equal(await verifyGalleryPassword(first.password, second.passwordHash), false);
  assert.equal(await verifyGalleryPassword("", ""), false);
});

test("photo conversion strips metadata, creates a small preview, and refuses disguised or oversized files", async () => {
  const original = await sharp({
    create: { width: 1024, height: 512, channels: 3, background: "#ee6655" },
  })
    .withMetadata()
    .jpeg()
    .toBuffer();
  const { full, thumb } = await prepareUpload(post(original, "image/jpeg"));
  assert.equal((await sharp(full).metadata()).exif, undefined);
  assert.equal((await sharp(thumb).metadata()).width, 600);
  for (const data of ["fake", new Uint8Array([255, 216, 255, 0]), new Uint8Array(3900001)]) {
    await assert.rejects(prepareUpload(post(data, "image/jpeg")), (e) => [415, 413].includes(e.status));
  }
  await assert.rejects(prepareUpload(post(original, "image/png")), (e) => e.status === 415);
});

test("cleanup refuses missing or wrong credentials before touching storage", async () => {
  const old = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    assert.equal((await cleanup(new Request(origin))).status, 401);
    process.env.CRON_SECRET = "a".repeat(40);
    assert.equal(
      (await cleanup(new Request(origin, { headers: { authorization: "Bearer " + "b".repeat(40) } })))
        .status,
      401,
    );
  } finally {
    if (old === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = old;
  }
});

test("cleanup removes full-size files and thumbnails before deleting reservations and retries storage failures", async () => {
  let fail = true;
  const ops = [];
  const db = {
    rpc: async (name) => {
      ops.push(name);
      return { data: [{ id: photoId, gallery_id: id }] };
    },
    storage: {
      from: (bucket) => ({
        remove: async (paths) => {
          ops.push([bucket, ...paths]);
          return { error: fail ? new Error("retry") : null };
        },
      }),
    },
    from: (table) => ({
      delete: () => ({
        in: async (field, ids) => {
          ops.push([table, field, ...ids]);
          return {};
        },
      }),
    }),
  };
  const load = makeLoader({
    "@/lib/supabase/admin": { createAdminClient: () => db },
    "@/lib/admin-auth": {},
  });
  const { cleanGalleries } = load("lib/galleries.ts");
  await assert.rejects(cleanGalleries(), /retry/);
  assert.equal(ops.length, 2);
  fail = false;
  assert.equal((await cleanGalleries()).removed, 1);
  assert.deepEqual(ops.slice(2), [
    "expired_event_photos",
    ["event-photos", id + "/" + photoId + ".jpg", id + "/" + photoId + "-thumb.jpg"],
    ["event_photos", "id", photoId],
    "prune_event_galleries",
  ]);
});
