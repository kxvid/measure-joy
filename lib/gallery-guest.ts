import "server-only";
import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";
import { URLSearchParams } from "node:url";
import { getGallery } from "@/lib/galleries";
import { consumeRateLimit } from "@/lib/rate-limit";

export type Album = NonNullable<Awaited<ReturnType<typeof getGallery>>>;
export type AlbumContext = { params: Promise<{ id: string }> };

export const guestHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive, noimageindex",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
};

export const isGalleryId = (id: string) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);

export function isLive(album: Album) {
  return album.published && Date.parse(album.expiresAt) > Date.now();
}

export async function liveAlbum(id: string, photoId?: string) {
  if (!isGalleryId(id) || (photoId !== undefined && !isGalleryId(photoId))) return null;
  const album = await getGallery(id, photoId);
  return album && album.id === id && isLive(album) && album.photos.every(isGalleryId) ? album : null;
}

const maxAge = 12 * 60 * 60;
const cookieName = "mj_gallery";

function signature(album: Album, until: number) {
  const secret = process.env.GALLERY_SESSION_SECRET;
  if (!secret || secret.trim().length < 32 || !album.passwordHash) {
    throw new Error("Gallery access is unavailable");
  }
  return createHmac("sha256", secret)
    .update(JSON.stringify(["gallery-v1", album.id, until, album.passwordHash]))
    .digest("base64url");
}

export function hasSession(request: Request, album: Album) {
  const pair = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(cookieName + "="));
  const match = pair?.match(/^mj_gallery=([0-9]{10})\.([a-zA-Z0-9_-]{43})$/);
  if (!match || !isLive(album)) return false;
  const until = Number(match[1]);
  if (until * 1000 <= Date.now() || until * 1000 > Date.parse(album.expiresAt)) return false;
  return timingSafeEqual(Buffer.from(match[2]), Buffer.from(signature(album, until)));
}

// Each album has its own path. The browser never sends this cookie to the
// storefront, another album, or an external storage service.
export function sessionRedirect(id: string, album?: Album) {
  const location = "/gallery/" + id;
  const now = Math.floor(Date.now() / 1000);
  const until = album ? Math.min(now + maxAge, Math.floor(Date.parse(album.expiresAt) / 1000)) : now;
  const value = album && until > now ? until + "." + signature(album, until) : "";
  const cookie =
    cookieName +
    "=" +
    value +
    "; Path=" +
    location +
    "; Max-Age=" +
    Math.max(0, until - now) +
    "; Secure; HttpOnly; SameSite=Lax";
  return new Response(null, {
    status: 303,
    headers: { ...guestHeaders, Location: location, "Set-Cookie": cookie },
  });
}

export function sameSiteForm(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  // The no-referrer policy causes browsers to replace the Origin with
  // "null" on native POST navigations. Require same-origin Fetch Metadata.
  return (
    origin === new URL(request.url).origin ||
    (origin === "null" &&
      site === "same-origin" &&
      request.headers.get("sec-fetch-mode") === "navigate" &&
      request.headers.get("sec-fetch-dest") === "document")
  );
}

export async function readPassword(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (
    type !== "application/x-www-form-urlencoded" ||
    !request.body ||
    Number(request.headers.get("content-length")) > 1024
  )
    return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const fields = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
  const password = fields.get("password")?.trim();
  return fields.size === 1 && password && password.length <= 128 ? password : null;
}

export async function unlockQuota(request: Request, id: string) {
  const ip =
    process.env.VERCEL === "1"
      ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim()
      : "local";
  if (!ip) throw new Error("Gallery quota unavailable");
  // Allow a burst of guests sharing the same venue Wi-Fi, but bound both
  // repeated guesses and total work before invoking the password verifier.
  const visitor = await consumeRateLimit("gallery:visitor:" + id + ":" + ip, 30, 60);
  return visitor.allowed ? consumeRateLimit("gallery:album:" + id, 180, 60) : visitor;
}
