import { timingSafeEqual } from "node:crypto";
import { cleanGalleries } from "@/lib/galleries";
import { logServerError } from "@/lib/security-logging";

export const maxDuration = 120;
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (
    !secret ||
    secret.length < 32 ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return new Response(null, { status: 401, headers });
  try {
    return Response.json(await cleanGalleries(), { headers });
  } catch (error) {
    logServerError("[Event] Photo cleanup failed", error);
    return Response.json({ error: "Cleanup will retry." }, { status: 503, headers });
  }
}
