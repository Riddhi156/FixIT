/**
 * Ported 1:1 from the proven FIXIT_2/backend/app.py `resize_image()` —
 * downscale to fit within 512x512 (preserving aspect ratio, no upscaling)
 * and re-encode as JPEG q75, to keep the vision-model payload small.
 * Falls back to the original buffer if resizing fails for any reason.
 */
export async function resizeForDiagnosis(imageBuffer: Buffer): Promise<Buffer> {
  try {
    const sharp = (await import("sharp")).default || (await import("sharp"));
    return await sharp(imageBuffer)
      .rotate() // respect EXIF orientation, like PIL's default handling
      .resize(512, 512, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 75 })
      .toBuffer();
  } catch (err) {
    console.error("Image resize or sharp load failed, utilizing original buffer:", err);
    return imageBuffer;
  }
}
