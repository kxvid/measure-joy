// Decode one file at a time so a long selection never creates a full batch
// of uncompressed camera images in memory. Safari can decode native HEIC
// selections on supported devices. Re-encoding also removes EXIF location data.
export async function preparePhoto(file: File): Promise<Blob> {
  if (
    !/^(image\/(jpeg|png|webp|heic|heif))$/i.test(file.type) &&
    !(file.type === "" && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))
  ) {
    throw new Error("Choose a JPEG, PNG, WebP or supported HEIC photo.");
  }
  const url = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement("canvas");
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("This browser can’t open the photo. Try a JPEG copy.");
    }
    const scale = Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn’t prepare the photo. Try a smaller copy.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.91, 0.82, 0.7, 0.56]) {
      const jpeg = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (jpeg && jpeg.size > 0 && jpeg.size < 3_900_000 && jpeg.type === "image/jpeg") {
        return jpeg;
      }
    }
    throw new Error("The photo is too large. Try a smaller copy.");
  } finally {
    canvas.width = canvas.height = 0;
    image.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
