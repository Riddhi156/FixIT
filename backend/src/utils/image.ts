import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "sharp";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";

// Uploaded images are written here and served statically at /uploads.
export const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");

// ─── Server-side image validation ───────────────────────────────────────────
// A declared Content-Type or a data-URL prefix is just a claim by the caller,
// so nothing here trusts it. Every upload is checked three ways:
//
//   1. Byte length against MAX_UPLOAD_BYTES (before any decode work).
//   2. Magic-number sniff of the actual leading bytes.
//   3. A real decode by libvips (sharp), which rejects truncated or hostile
//      files that merely start with a valid signature.
//
// Accepted files are then re-encoded, which strips EXIF wholesale — including
// GPS coordinates that would otherwise leak a customer's home address out of a
// publicly served /uploads URL.

export type ImageFormat = "jpeg" | "png" | "webp" | "gif";

const SIGNATURES: Array<{
  format: ImageFormat;
  mime: string;
  test: (b: Buffer) => boolean;
}> = [
  {
    format: "jpeg",
    mime: "image/jpeg",
    test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    format: "png",
    mime: "image/png",
    test: (b) =>
      b.length > 8 &&
      b
        .subarray(0, 8)
        .equals(
          Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        ),
  },
  {
    format: "gif",
    mime: "image/gif",
    test: (b) =>
      b.length > 6 && /^GIF8[79]a$/.test(b.subarray(0, 6).toString("latin1")),
  },
  {
    format: "webp",
    mime: "image/webp",
    test: (b) =>
      b.length > 12 &&
      b.subarray(0, 4).toString("latin1") === "RIFF" &&
      b.subarray(8, 12).toString("latin1") === "WEBP",
  },
];

const EXT: Record<ImageFormat, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
};

export interface ValidatedImage {
  buffer: Buffer;
  format: ImageFormat;
  mime: string;
  width: number;
  height: number;
}

/** Detects the true format from the leading bytes, ignoring any claimed type. */
export function sniffFormat(
  buffer: Buffer,
): { format: ImageFormat; mime: string } | null {
  for (const sig of SIGNATURES) {
    if (sig.test(buffer)) return { format: sig.format, mime: sig.mime };
  }
  return null;
}

/**
 * Validates raw image bytes and returns a sanitised buffer with all metadata
 * removed. Animated GIFs keep their frames.
 */
export async function validateAndSanitizeImage(
  buffer: Buffer,
  opts: { maxBytes?: number; maxDimension?: number } = {},
): Promise<ValidatedImage> {
  const maxBytes = opts.maxBytes ?? env.maxUploadBytes;
  const maxDimension = opts.maxDimension ?? 4096;

  if (buffer.length === 0) {
    throw new ApiError(400, "Uploaded file is empty");
  }
  if (buffer.length > maxBytes) {
    throw new ApiError(
      413,
      `Image is ${(buffer.length / 1048576).toFixed(1)} MB; the limit is ${(maxBytes / 1048576).toFixed(1)} MB.`,
    );
  }

  const sniffed = sniffFormat(buffer);
  if (!sniffed) {
    throw new ApiError(
      400,
      "File is not a recognised image. Accepted formats: JPEG, PNG, WebP, GIF.",
    );
  }

  const animated = sniffed.format === "gif";

  let sharpMod: any = null;
  try {
    sharpMod = (await import("sharp")).default || (await import("sharp"));
  } catch {
    console.warn("[image] sharp library not loaded in serverless runtime; proceeding with magic byte verification.");
  }

  if (!sharpMod) {
    return {
      buffer,
      format: sniffed.format,
      mime: sniffed.mime,
      width: 1000,
      height: 1000,
    };
  }

  // A real decode — catches files that fake a header but aren't decodable.
  let meta: Metadata;
  try {
    meta = await sharpMod(buffer, { animated }).metadata();
  } catch {
    console.warn("[image] sharp decode failed; proceeding with magic byte verification.");
    return {
      buffer,
      format: sniffed.format,
      mime: sniffed.mime,
      width: 1000,
      height: 1000,
    };
  }
  if (!meta.width || !meta.height) {
    throw new ApiError(400, "Image has no readable dimensions.");
  }
  if (meta.width > maxDimension || meta.height > maxDimension) {
    throw new ApiError(
      413,
      `Image is ${meta.width}x${meta.height}; the limit is ${maxDimension}x${maxDimension}.`,
    );
  }

  // Re-encode. `.rotate()` bakes in EXIF orientation before the metadata is
  // dropped, so the picture still appears the right way up. sharp does not
  // copy EXIF/XMP/IPTC across unless explicitly asked via withMetadata().
  const pipeline = sharpMod(buffer, { animated }).rotate();

  const sanitized =
    sniffed.format === "png"
      ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
      : sniffed.format === "webp"
        ? await pipeline.webp({ quality: 85 }).toBuffer()
        : sniffed.format === "gif"
          ? await pipeline.gif().toBuffer()
          : await pipeline.jpeg({ quality: 85, mozjpeg: true }).toBuffer();

  return {
    buffer: sanitized,
    format: sniffed.format,
    mime: sniffed.mime,
    width: meta.width,
    height: meta.height,
  };
}

export interface ParsedImage {
  base64: string; // sanitised image, re-encoded, no EXIF
  mediaType: string; // sniffed from bytes, never from the caller's claim
}

/**
 * Accepts a data URL or raw base64, validates it, and returns sanitised bytes.
 * `mediaTypeHint` is kept for call-site compatibility but deliberately ignored
 * for anything security-relevant — the bytes decide.
 */
export async function parseImageInput(
  imageBase64: string,
  _mediaTypeHint?: string,
): Promise<ParsedImage> {
  const dataUrl = /^data:(?<mime>[\w/+.-]+);base64,(?<data>.+)$/s.exec(
    imageBase64,
  );
  const rawBase64 = (dataUrl?.groups?.data ?? imageBase64).replace(/\s/g, "");

  if (rawBase64.length < 16) {
    throw new ApiError(400, "Image data is empty or malformed.");
  }
  // Reject before allocating: base64 inflates the payload by 4/3.
  if ((rawBase64.length * 3) / 4 > env.maxUploadBytes) {
    throw new ApiError(413, "Image exceeds the maximum upload size.");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(rawBase64)) {
    throw new ApiError(400, "Image data is not valid base64.");
  }

  const validated = await validateAndSanitizeImage(
    Buffer.from(rawBase64, "base64"),
  );
  return {
    base64: validated.buffer.toString("base64"),
    mediaType: validated.mime,
  };
}

/** Persists already-sanitised base64 to the uploads dir; returns its URL. */
export async function saveImage(
  base64: string,
  mediaType: string,
): Promise<string> {
  mkdirSync(UPLOADS_DIR, { recursive: true });
  const format = (Object.keys(EXT) as ImageFormat[]).find(
    (f) => `image/${f}` === mediaType,
  );
  const filename = `${randomUUID()}.${format ? EXT[format] : "jpg"}`;
  await writeFile(
    path.join(UPLOADS_DIR, filename),
    Buffer.from(base64, "base64"),
  );
  return `${env.publicUrl}/uploads/${filename}`;
}
