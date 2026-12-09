/** Decode local references before upload. Browser decoding applies EXIF orientation.
 * JPEG re-encoding removes the orientation tag after baking it into the pixels.
 * Other raster formats retain their original bytes (including transparency/animation).
 */
export async function prepareReferenceImage(file: File): Promise<File> {
  if (!file.size || file.size > 50 * 1024 * 1024)
    throw new Error("Reference image must be between 1 byte and 50 MB.");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255;
  const png =
    header[0] === 137 &&
    header[1] === 80 &&
    header[2] === 78 &&
    header[3] === 71;
  const gif = String.fromCharCode(...header.slice(0, 3)) === "GIF";
  const webp =
    String.fromCharCode(...header.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...header.slice(8, 12)) === "WEBP";
  if (!jpeg && !png && !gif && !webp)
    throw new Error("Choose a PNG, JPEG, WebP or GIF reference image.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      "The reference image could not be decoded. Export it as PNG or JPEG and try again.",
    );
  }
  try {
    if (bitmap.width * bitmap.height > 40_000_000)
      throw new Error(
        "Reference image exceeds 40 megapixels. Resize it before uploading.",
      );
    if (!jpeg)
      return new File([file], file.name, {
        type: png ? "image/png" : gif ? "image/gif" : "image/webp",
      });
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the reference image.");
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.95),
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error("Could not prepare the reference image.");
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } finally {
    bitmap.close();
  }
}
