import { getAdminStatus } from "@/app/actions/auth-admin";
import { AdminRequestError, adminErrorResponse } from "@/lib/admin-auth";
import { getGallery, readGalleryPhoto } from "@/lib/galleries";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  try {
    const user = await getAdminStatus();
    if (!user.isAdmin)
      throw new AdminRequestError(user.isSignedIn ? 403 : 401, "Administrator access required.");
    const { id, photoId } = await context.params;
    const gallery = await getGallery(id, photoId);
    const photo = gallery && (await readGalleryPhoto(gallery, photoId, true));
    if (!photo) throw new AdminRequestError(404, "Photo unavailable.");
    return new Response(new Uint8Array(photo), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
