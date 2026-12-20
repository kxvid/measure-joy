import { galleryUrl } from "./event-gallery";

// Christian's HTML also works as a standalone file. On the storefront the QR
// response must work without JavaScript, even under the strict document CSP.
export function renderEventPage(template: string, publishedUrl: unknown): string {
  const standaloneUrl = template.match(/const GALLERY_URL = "([^"]*)";/)?.[1];
  const url = galleryUrl(publishedUrl ?? standaloneUrl);
  const html = template.replace(/<script>[\s\S]*?<\/script>/g, "");
  if (!url) return html;
  const href = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  return html
    .replace(/id="gallery" href="[^"]*"/, () => `id="gallery" href="${href}"`)
    .replace(/(<strong id="galleryTitle">)[^<]*/, "$1Get today's gallery")
    .replace(/(<span id="galleryText">)[^<]*/, "$1See the photos your guests took.");
}
