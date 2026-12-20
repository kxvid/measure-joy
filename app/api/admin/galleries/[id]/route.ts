import { adminErrorResponse, requireAdminRequest, AdminRequestError } from "@/lib/admin-auth";
import { saveGalleryPhoto, validId } from "@/lib/galleries";
import { prepareUpload } from "@/lib/gallery-upload";

export const maxDuration = 60;
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdminRequest(request);
    const { id } = await context.params;
    if (!validId(id)) throw new AdminRequestError(404, "Unknown gallery.");
    const { full, thumb } = await prepareUpload(request);
    return Response.json(await saveGalleryPhoto(id, full, thumb), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
