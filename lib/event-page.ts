// The hosted QR page only accepts our own generated album IDs. Never forward
// to an external CMS URL or fall back to a link embedded in the standalone file.
export function renderEventPage(template: string, galleryId: unknown): string {
  const html = template.replace(/<script>[\s\S]*?<\/script>/g, "");
  if (typeof galleryId !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(galleryId)) return html;
  return html
    .replace(/id="gallery" href="[^"]*"/, `id="gallery" href="/gallery/${galleryId}"`)
    .replace(/(<strong id="galleryTitle">)[^<]*/, "$1Get today's gallery")
    .replace(/(<span id="galleryText">)[^<]*/, "$1Use the password from your host to see the photos.");
}
