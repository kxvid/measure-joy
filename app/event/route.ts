import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { featuredGallery } from "@/lib/galleries";
import { renderEventPage } from "@/lib/event-page";

export async function GET() {
  const [template, gallery] = await Promise.all([
    readFile(join(process.cwd(), "app/event/index.html"), "utf8"),
    featuredGallery(),
  ]);
  return new Response(renderEventPage(template, gallery), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
