import { getAdminStatus } from "@/app/actions/auth-admin";
import {
  adminErrorResponse,
  AdminRequestError,
  readAdminJson,
  requireAdminRequest,
} from "@/lib/admin-auth";
import { changeGallery, listGalleries } from "@/lib/galleries";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  try {
    const user = await getAdminStatus();
    if (!user.isAdmin)
      throw new AdminRequestError(user.isSignedIn ? 403 : 401, "Administrator access required.");
    return Response.json({ galleries: await listGalleries() }, { headers });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireAdminRequest(request);
    const input = (await readAdminJson(request)) as Record<string, unknown>;
    if (
      ["create", "publish", "reset"].includes(String(input.action)) &&
      (process.env.GALLERY_SESSION_SECRET?.trim().length ?? 0) < 32
    )
      throw new AdminRequestError(503, "Private gallery access is not configured.");
    return Response.json(await changeGallery(input), { headers });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
