import "server-only";
import sharp from "sharp";
import { AdminRequestError } from "@/lib/admin-auth";

const limit = 3_900_000;
const tooLarge = () => new AdminRequestError(413, "This photo is too large. Try a smaller copy.");
const invalid = () => new AdminRequestError(415, "Choose a valid JPEG photo.");

export async function prepareUpload(request: Request) {
  if (request.headers.get("content-type") !== "image/jpeg" || !request.body) throw invalid();
  if (Number(request.headers.get("content-length")) > limit) throw tooLarge();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = Buffer.concat(chunks);
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw invalid();
  // Decode the pixels on the server and strip all EXIF, including coordinates.
  // Storage only receives our new JPEGs, never the source bytes or filename.
  try {
    const image = sharp(bytes, { limitInputPixels: 12_000_000, failOn: "warning" }).rotate();
    const full = await image
      .resize(3000, 3000, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer();
    const thumb = await sharp(full)
      .resize(600, 600, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 76 })
      .toBuffer();
    if (full.length > limit) throw tooLarge();
    return { full, thumb };
  } catch (e) {
    if (e instanceof AdminRequestError) throw e;
    throw invalid();
  }
}
