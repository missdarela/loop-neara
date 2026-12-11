/**
 * Client-side media validation for the Creator post composer.
 *
 * Mirrors the backend contract (creators.controller.ts CREATOR_MEDIA_MIME
 * and creator-posts.service.ts media rules): JPEG/PNG/WebP images and
 * MP4/QuickTime/WebM video only — GIF is not supported and is rejected
 * here, before a draft post or any upload can be created.
 */

/** Max video size in bytes — mirrors the backend upload limit. */
export const MAX_CREATOR_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

/** Max image size in bytes — mirrors the backend upload limit. */
export const MAX_CREATOR_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

/** Video MIME types accepted by the backend FileTypeValidator. */
export const CREATOR_VIDEO_MIMES: ReadonlySet<string> = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
]);

/** Image MIME types accepted by the backend FileTypeValidator. */
export const CREATOR_IMAGE_MIMES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

/** Value for the composer <input accept="..."> attribute. */
export const CREATOR_MEDIA_ACCEPT = [
  ...CREATOR_IMAGE_MIMES,
  ...CREATOR_VIDEO_MIMES,
].join(",");

/**
 * Post-level composition rule — mirrors the backend publish gate:
 * a video post is standalone (no video+image mixing, no multi-video
 * carousels); image posts may hold 1–10 images. `existing` is the kind
 * list already attached (uploaded + pending).
 */
export function canAddMediaToPost(
  existing: CreatorMediaKind[],
  next: CreatorMediaKind,
): { ok: true } | { ok: false; error: string } {
  if (next === "VIDEO" && existing.length > 0) {
    return {
      ok: false,
      error: "A video post can't contain photos — remove them first, or post photos only.",
    };
  }
  if (next === "IMAGE" && existing.includes("VIDEO")) {
    return {
      ok: false,
      error: "A video post can't contain photos — remove the video first, or post photos only.",
    };
  }
  return { ok: true };
}

export type CreatorMediaKind = "VIDEO" | "IMAGE";

export type CreatorMediaValidation =
  | { ok: true; kind: CreatorMediaKind }
  | { ok: false; error: string };

/**
 * Validates a picked file for a Creator post: type first, then size.
 * GIF gets a dedicated message — it is a recognisable image format that
 * the backend deliberately does not accept.
 */
export function validateCreatorMedia(
  file: Pick<File, "type" | "size" | "name">,
): CreatorMediaValidation {
  if (file.type === "image/gif") {
    return {
      ok: false,
      error: "GIF files aren't supported. Please upload JPEG, PNG or WebP images.",
    };
  }

  const kind: CreatorMediaKind | null = CREATOR_VIDEO_MIMES.has(file.type)
    ? "VIDEO"
    : CREATOR_IMAGE_MIMES.has(file.type)
      ? "IMAGE"
      : null;
  if (!kind) {
    return { ok: false, error: `Unsupported file type: ${file.type || file.name}` };
  }

  const max = kind === "VIDEO" ? MAX_CREATOR_VIDEO_BYTES : MAX_CREATOR_IMAGE_BYTES;
  if (file.size > max) {
    return {
      ok: false,
      error: `${file.name} is too large (${kind === "VIDEO" ? "100 MB" : "10 MB"} max).`,
    };
  }

  return { ok: true, kind };
}
