import test from "node:test";
import assert from "node:assert/strict";
import makeLoader from "./helpers/load-typescript.cjs";
import { galleryUrl, validGalleryInput } from "../lib/event-gallery.ts";

const album = "https://photos.example.com/album/x?key=a%2Fb&share=1#view";
const invalid = [
  undefined, null, 42, { href: album }, "/photos", "//photos.example.com",
  "javascript:alert(1)", "data:text/html,x", "http://photos.example.com",
  "https:bare", "https:///photos.example.com", "https://", "https://bad host",
  "https://user:pass@photos.example.com", "https://user@photos.example.com",
  "https://@photos.example.com", "https://photos.example.com\\@other.example.com",
];

test("gallery links preserve sharing tokens, reset when cleared and fail closed", () => {
  assert.equal(galleryUrl("  " + album + "  "), album);
  assert.equal(galleryUrl("https://PHOTOS.example.com/a/@event"), "https://photos.example.com/a/@event");
  for (const value of ["", "  "]) {
    assert.equal(validGalleryInput(value), true);
    assert.equal(galleryUrl(value), "");
  }
  for (const value of invalid) {
    assert.equal(galleryUrl(value), "");
    assert.equal(validGalleryInput(value), false);
  }
});

test("invalid gallery publications never write, valid and clear publications update only the QR route", async () => {
  const writes = [];
  const paths = [];
  const load = makeLoader({
    "@/app/actions/auth-admin": { getAdminStatus: async () => ({ isSignedIn: true, isAdmin: true }) },
    "@/lib/supabase/admin": { createAdminClient: () => ({
      from: () => ({ upsert: async (rows) => { writes.push(...rows); return { error: null }; } }),
    }) },
    "@/lib/content": { invalidateContentCache() {} },
    "next/cache": { revalidatePath: path => paths.push(path) },
  });
  const { PUT } = load("app/api/admin/content/route.ts");
  const publish = (value) => PUT(new Request("https://measurejoy.org/api/admin/content", {
    method: "PUT",
    headers: { origin: "https://measurejoy.org", "content-type": "application/json" },
    body: JSON.stringify({ section: "event", entries: { gallery_url: value } }),
  }));
  for (const value of invalid) assert.equal((await publish(value)).status, 400);
  assert.equal(writes.length, 0);
  assert.equal((await publish("  " + album)).status, 200);
  assert.equal((await publish("")).status, 200);
  assert.deepEqual(writes.map(row => [row.section, row.key, row.value]), [
    ["event", "gallery_url", album], ["event", "gallery_url", ""],
  ]);
  assert.deepEqual(paths, ["/event", "/event"]);
});

test("a fresh QR scan ignores stale cache and another user's draft, while admin preview honors a draft reset", async () => {
  let live = album;
  let admin = false;
  const query = {
    select: () => query,
    eq: () => query,
    single: async () => ({ data: { value: live } }),
  };
  const load = makeLoader({
    "@/lib/supabase/admin": { createAdminClient: () => ({ from: () => query }) },
    "@/app/actions/auth-admin": { checkAdminAccess: async () => admin },
    "next/headers": { cookies: async () => ({
      get: () => ({ value: JSON.stringify({ drafts: { event: { gallery_url: "" } } }) }),
    }) },
  });
  const { getContent } = load("lib/content.ts");
  const fresh = () => getContent("event", "gallery_url", "", { cache: false });
  assert.equal(await getContent("event", "gallery_url", ""), album);
  live = "https://photos.example.com/new";
  assert.equal(await fresh(), live);
  admin = true;
  assert.equal(await fresh(), "");
  admin = false;
  assert.equal(await fresh(), live);
  live = "";
  assert.equal(await fresh(), "");
});
