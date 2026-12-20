import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getContent } from "@/lib/content";
import { renderEventPage } from "@/lib/event-page";

export async function GET() {
  const [template, gallery] = await Promise.all([
    readFile(join(process.cwd(), "app/event/index.html"), "utf8"),
    getContent("event", "gallery_url", null, { cache: false }),
  ]);
  return new Response(renderEventPage(template, gallery), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
