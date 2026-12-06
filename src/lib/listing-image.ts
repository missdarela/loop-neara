/**
 * Client-side validation for listing images (Create Listing media step,
 * IMAGE mode).
 *
 * All limits live here so copy/UI never hard-codes numbers. Keep the size
 * cap aligned with the backend multer limit (MAX_IMAGE_BYTES = 10 MB) and
 * the count window with the product rule (2–10 images).
 */

/** Max image size in bytes — mirrors the backend upload limit. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Min images per image listing (product requirement). */
export const MIN_IMAGES_PER_LISTING = 2;

/** Max images per image listing — the first is the cover image. */
export const MAX_IMAGES_PER_LISTING = 10;

/** MIME types accepted by the backend FileTypeValidator. */
export const ACCEPTED_IMAGE_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

/** Value for the <input accept="..."> attribute — images only. */
export const IMAGE_ACCEPT = ACCEPTED_IMAGE_MIME.join(",");

export interface ImageValidation {
  valid: boolean;
  /** Human-readable problems; empty when valid. */
  errors: string[];
}

const MB = 1024 * 1024;
const formatMb = (bytes: number) => Math.round(bytes / MB * 10) / 10;

/**
 * Validates a picked image file: type then size.
 * No duration/orientation probing needed — an <img> tag can't fail to render.
 */
export function validateListingImage(file: File): ImageValidation {
  const errors: string[] = [];

  // 1. Type — must be an image the backend accepts
  const looksLikeImage =
    ACCEPTED_IMAGE_MIME.includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!looksLikeImage) {
    errors.push("That file isn't a supported image. Choose a JPEG, PNG, or WebP.");
    return { valid: false, errors };
  }

  // 2. Size
  if (file.size > MAX_IMAGE_BYTES) {
    errors.push(
      `Image is too large. This image is ${formatMb(file.size)} MB. ` +
        `Please choose an image that's ${formatMb(MAX_IMAGE_BYTES)} MB or smaller.`,
    );
  }

  return { valid: errors.length === 0, errors };
}
