import { readGalleryPhoto } from "@/lib/galleries";
import { guestHeaders, hasSession, isLive, liveAlbum } from "@/lib/gallery-guest";

type PhotoContext = { params: Promise<{ id: string; photoId: string }> };

function blocked(status = 404) {
  return new Response(null, { status, headers: guestHeaders });
}

export async function GET(request: Request, { params }: PhotoContext) {
  const { id, photoId } = await params;
  try {
    const album = await liveAlbum(id, photoId);
    if (!album || !hasSession(request, album) || !album.photos.includes(photoId)) return blocked();
    const query = new URL(request.url).searchParams;
    const download = query.get("download") === "1";
    const thumb = !download && query.get("thumb") === "1";
    const bytes = await readGalleryPhoto(album, photoId, thumb);
    if (!bytes || !isLive(album)) return blocked();
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...guestHeaders,
        "Content-Type": "image/jpeg",
        "Content-Disposition": download ? `attachment; filename="measure-joy-${photoId}.jpg"` : "inline",
      },
    });
  } catch {
    return blocked(503);
  }
}
