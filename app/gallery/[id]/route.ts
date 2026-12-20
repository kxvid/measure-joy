import { hasSession, liveAlbum, type AlbumContext } from "@/lib/gallery-guest";
import { albumPage, passwordPage, unavailable } from "@/lib/gallery-guest-html";

export async function GET(request: Request, { params }: AlbumContext) {
  const { id } = await params;
  try {
    const album = await liveAlbum(id);
    if (!album) return unavailable();
    if (!hasSession(request, album)) return passwordPage(id);
    return albumPage(album, new URL(request.url).searchParams.get("photo"));
  } catch {
    return unavailable(503);
  }
}
