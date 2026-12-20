/** Links on the shared QR page are public. Never use an unvalidated CMS value as an href. */
export function galleryUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  // URL() repairs missing slashes and backslashes in web URLs. Reject those typos
  // and embedded credentials instead of publishing an unexpected destination.
  if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(raw) || /[\s\\]/.test(raw)) return "";
  try {
    const url = new URL(raw);
    if (url.username || url.password || !url.hostname) return "";
    return url.href;
  } catch {
    return "";
  }
}

export function validGalleryInput(value: unknown): boolean {
  return typeof value === "string" && (!value.trim() || Boolean(galleryUrl(value)));
}

export const galleryError = "Enter an HTTPS gallery link without a username or password, or clear the field.";
