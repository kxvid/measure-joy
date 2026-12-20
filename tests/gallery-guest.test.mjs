import test from "node:test";
import assert from "node:assert/strict";
import makeLoader from "./helpers/load-typescript.cjs";

const origin = "https://www.measurejoy.org";
const id = "9be88b0d-33fe-403f-9e94-a97c0e7358a8";
const other = "7780788b-f3cb-494a-b902-edbdcc08ca31";
const photoId = "c49d0d50-2eae-46cf-aa44-2b6910583b29";
const path = "/gallery/" + id;
const context = { params: Promise.resolve({ id, photoId }) };
const env = { GALLERY_SESSION_SECRET: "test-only-32-character-key-for-private-albums", VERCEL: "1" };

function setup(config = env) {
  const album = {
    id,
    title: "Chris <script> & friends",
    photos: [photoId],
    passwordHash: "private-hash",
    published: true,
    featured: false,
    expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
  };
  const calls = { reads: 0, verify: 0, quotas: [], thumbs: [], allowed: true };
  const load = makeLoader(
    {
      "@/lib/galleries": {
        async getGallery(albumId, photo) {
          calls.reads++;
          if (calls.fail) throw new Error("sensitive upstream failure");
          if (![id, other].includes(albumId)) return null;
          return { ...album, id: albumId, photos: album.photos.filter((p) => !photo || p === photo) };
        },
        async readGalleryPhoto(gallery, pid, thumb) {
          assert.equal(pid, photoId);
          calls.thumbs.push(thumb);
          return new Uint8Array([255, 216, 255]);
        },
      },
      "@/lib/gallery-security": {
        async verifyGalleryPassword(pw, hash) {
          calls.verify++;
          return pw === "correct" && hash === album.passwordHash;
        },
      },
      "@/lib/rate-limit": {
        async consumeRateLimit(key) {
          calls.quotas.push(key);
          return { allowed: calls.allowed, retryAfter: 42 };
        },
      },
    },
    config,
  );
  const home = load("app/gallery/[id]/route.ts").GET;
  const unlock = load("app/gallery/[id]/unlock/route.ts").POST;
  const lock = load("app/gallery/[id]/lock/route.ts").POST;
  const photo = load("app/gallery/[id]/photo/[photoId]/route.ts").GET;
  const post = (body = "password=correct", headers = {}, ctx = context) =>
    unlock(
      new Request(origin + path + "/unlock", {
        method: "POST",
        body,
        headers: {
          origin,
          "x-vercel-forwarded-for": "192.0.2.1",
          "content-type": "application/x-www-form-urlencoded",
          ...headers,
        },
      }),
      ctx,
    );
  const get = (cookie = "", suffix = "", ctx = context) =>
    home(new Request(origin + path + suffix, { headers: { cookie } }), ctx);
  const image = (cookie = "", suffix = "", ctx = context) =>
    photo(new Request(origin + path + "/photo/" + photoId + suffix, { headers: { cookie } }), ctx);
  return { album, calls, get, post, image, lock };
}

function privacyChecks(response) {
  assert.match(response.headers.get("cache-control"), /private, no-store/);
  assert.match(response.headers.get("x-robots-tag"), /noindex/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
}

test("password screen, wrong password and original image routes reveal no private data", async () => {
  const { get, post, image, calls } = setup();
  for (const response of [await get(), await post("password=wrong")]) {
    privacyChecks(response);
    assert.equal(response.headers.get("set-cookie"), null);
    const text = await response.text();
    assert.match(text, /type="password"/);
    assert.doesNotMatch(text, /private-hash|Chris|<script|wrong/);
    assert(!text.includes(photoId));
  }
  for (const suffix of ["", "?thumb=1", "?download=1"]) {
    const resp = await image("", suffix);
    privacyChecks(resp);
    assert.equal(resp.status, 404);
    assert.equal(await resp.text(), "");
  }
  assert.deepEqual(calls.thumbs, []);
});

test("album cookie is time limited, password bound, album scoped and cleared on logout", async () => {
  const { get, post, image, album, calls, lock } = setup();
  const response = await post("password=correct", {
    origin: "null",
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "navigate",
    "sec-fetch-dest": "document",
  });
  privacyChecks(response);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), path);
  const raw = response.headers.get("set-cookie");
  assert(raw.includes("Path=" + path + ";"));
  assert.match(raw, /Max-Age=43200; Secure; HttpOnly; SameSite=Lax/);
  assert.doesNotMatch(raw, /private-hash|correct/);
  const cookie = raw.split(";")[0];
  const page = await get(cookie);
  privacyChecks(page);
  const html = await page.text();
  assert.match(html, /Chris &lt;script&gt; &amp; friends/);
  assert.doesNotMatch(html, /<script|private-hash|supabase/);
  assert(html.includes(photoId + "?thumb=1"));
  assert((await (await get(cookie, "?photo=" + photoId)).text()).includes(photoId + "?download=1"));
  for (const suffix of ["?thumb=1", "", "?download=1"]) {
    const resp = await image(cookie, suffix);
    privacyChecks(resp);
    assert.equal(resp.status, 200);
    assert.equal(resp.headers.get("content-type"), "image/jpeg");
    if (suffix.includes("download")) assert.match(resp.headers.get("content-disposition"), /attachment/);
  }
  assert.deepEqual(calls.thumbs, [true, false, false]);
  for (const params of [
    { id: other, photoId },
    { id, photoId: other },
    { id, photoId: "../x" },
  ]) {
    assert.equal((await image(cookie, "", { params: Promise.resolve(params) })).status, 404);
  }
  assert.equal((await image(cookie + "0")).status, 404);
  assert.equal((await image(cookie.replace(/=\d+/, "=9999999999"))).status, 404);
  const out = await lock(
    new Request(origin + path + "/lock", { method: "POST", headers: { origin } }),
    context,
  );
  assert.equal(out.status, 303);
  assert.match(out.headers.get("set-cookie"), /Max-Age=0/);
  assert(out.headers.get("set-cookie").includes("Path=" + path + ";"));
  album.passwordHash = "rotated";
  assert.match(await (await get(cookie)).text(), /type="password"/);
  assert.equal((await image(cookie)).status, 404);
  assert.deepEqual(calls.thumbs, [true, false, false]);
});

test("expired or withdrawn albums deny all requests including existing guest cookies", async () => {
  const { get, post, image, album, calls } = setup();
  album.expiresAt = new Date(Date.now() + 600_000).toISOString();
  const raw = (await post()).headers.get("set-cookie");
  assert(Number(raw.match(/Max-Age=(\d+)/)[1]) <= 600);
  const cookie = raw.split(";")[0];
  for (const props of [{ published: false }, { published: true, expiresAt: new Date(0).toISOString() }]) {
    Object.assign(album, props);
    for (const response of [await get(cookie), await image(cookie), await post()]) {
      assert.equal(response.status, 404);
      privacyChecks(response);
      assert.doesNotMatch(await response.text(), /private-hash|Chris/);
    }
  }
  assert.equal(calls.verify, 1);
  assert.deepEqual(calls.thumbs, []);
});

test("invalid origin, oversize stream, wrong media type and quota violations stop before verification", async () => {
  const { post, calls, lock } = setup();
  for (const headers of [
    { origin: "null" },
    { origin: "https://other.example" },
    { "sec-fetch-site": "cross-site" },
  ]) {
    assert.equal((await post(undefined, headers)).status, 403);
  }
  assert.equal(
    (await lock(new Request(origin + path + "/lock", { method: "POST" }), context)).status,
    403,
  );
  assert.equal((await post("password=correct&password=wrong")).status, 400);
  assert.equal(
    (await post("password=correct" + " ".repeat(1100), { "content-length": "1" })).status,
    400,
  );
  assert.equal((await post(undefined, { "content-type": "application/json" })).status, 400);
  assert.equal((await post(undefined, { "x-vercel-forwarded-for": "" })).status, 503);
  assert.deepEqual(calls.quotas, []);
  calls.allowed = false;
  const result = await post();
  assert.equal(result.status, 429);
  assert.equal(result.headers.get("retry-after"), "42");
  assert(calls.quotas[0].includes(id));
  assert(calls.quotas[0].includes("192.0.2.1"));
  assert.equal(calls.reads, 0);
  assert.equal(calls.verify, 0);
});

test("no access when the secret or private database is unavailable", async () => {
  const { post, calls, get } = setup({});
  const result = await post();
  assert.equal(result.status, 503);
  assert.equal(result.headers.get("set-cookie"), null);
  calls.fail = true;
  const page = await get();
  assert.equal(page.status, 503);
  assert.doesNotMatch(await page.text(), /upstream failure/);
});
