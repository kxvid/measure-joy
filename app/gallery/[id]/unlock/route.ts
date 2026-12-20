import {
  isGalleryId,
  isLive,
  liveAlbum,
  readPassword,
  sameSiteForm,
  sessionRedirect,
  unlockQuota,
  type AlbumContext,
} from "@/lib/gallery-guest";
import { passwordPage, unavailable } from "@/lib/gallery-guest-html";
import { verifyGalleryPassword } from "@/lib/gallery-security";

export async function POST(request: Request, { params }: AlbumContext) {
  if (!sameSiteForm(request)) return unavailable(403);
  const { id } = await params;
  if (!isGalleryId(id)) return unavailable();
  try {
    const password = await readPassword(request);
    if (!password) return passwordPage(id, 400);
    const quota = await unlockQuota(request, id);
    if (!quota.allowed) return passwordPage(id, 429, Math.max(1, quota.retryAfter));
    const album = await liveAlbum(id);
    if (!album) return unavailable();
    if (!(await verifyGalleryPassword(password, album.passwordHash))) return passwordPage(id, 401);
    if (!isLive(album)) return unavailable();
    return sessionRedirect(id, album);
  } catch {
    return unavailable(503);
  }
}
