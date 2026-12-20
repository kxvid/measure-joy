import { isGalleryId, sameSiteForm, sessionRedirect, type AlbumContext } from "@/lib/gallery-guest";
import { unavailable } from "@/lib/gallery-guest-html";

export async function POST(request: Request, { params }: AlbumContext) {
  if (!sameSiteForm(request)) return unavailable(403);
  const { id } = await params;
  return isGalleryId(id) ? sessionRedirect(id) : unavailable();
}
