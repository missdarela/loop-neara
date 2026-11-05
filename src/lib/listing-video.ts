/**
 * Client-side validation for the listing video (Create Listing Screen 3).
 *
 * All limits live here so copy/UI never hard-codes numbers. Keep the size
 * cap aligned with the backend multer limit (MAX_VIDEO_BYTES = 100 MB) and
 * the duration window with the product rule (30 s – 3 min).
 */

/** Max video size in bytes — mirrors the backend upload limit. */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

/** Min video duration in seconds (product requirement). */
export const MIN_VIDEO_SECONDS = 30;

/** Max video duration in seconds — 3 minutes (product requirement). */
export const MAX_VIDEO_SECONDS = 180;

/** Max videos per listing — the first is the primary/cover video. */
export const MAX_VIDEOS_PER_LISTING = 3;

/** MIME types accepted by the backend FileTypeValidator. */
export const ACCEPTED_VIDEO_MIME = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska",
  "video/x-msvideo",
  "video/mpeg",
  "video/3gpp",
];

/** Value for the <input accept="..."> attribute — video only, no images. */
export const VIDEO_ACCEPT = ACCEPTED_VIDEO_MIME.join(",");

export interface VideoProbeResult {
  durationSeconds: number;
  width: number;
  height: number;
  /** True if the video is portrait (height > width). */
  isPortrait: boolean;
}

export interface VideoValidation {
  valid: boolean;
  /** Human-readable problems; empty when valid. */
  errors: string[];
  /** Non-blocking warnings (e.g., landscape video). */
  warnings: string[];
  probe: VideoProbeResult | null;
}

const MB = 1024 * 1024;
const formatMb = (bytes: number) => Math.round(bytes / MB);

/**
 * Loads a video into a detached <video> element to read its metadata.
 * Orientation/duration are only judged when metadata loads — if the browser
 * cannot decode it we report "unknown" and let the caller decide.
 *
 * iOS videos often have rotation metadata that makes the raw encoded
 * dimensions (videoWidth/videoHeight) appear landscape even when the
 * displayed video is portrait. We detect this by checking if the browser
 * has already applied the rotation (videoWidth < videoHeight after decode).
 */
function probeVideo(file: File, url: string): Promise<VideoProbeResult | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.src = "";
    };

    const timeout = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 10_000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      // videoWidth/videoHeight reflect the displayed dimensions after
      // the browser applies any rotation metadata — this handles iOS
      // videos correctly without needing to parse MP4 atoms ourselves.
      const width = video.videoWidth;
      const height = video.videoHeight;
      const result: VideoProbeResult = {
        durationSeconds: video.duration,
        width,
        height,
        isPortrait: height > width,
      };
      cleanup();
      resolve(result);
    };
    video.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      resolve(null);
    };
    video.src = url;
  });
}

/**
 * Validates a picked file: type → size → duration.
 * Orientation is checked but only produces a warning, not a blocking error.
 */
export async function validateListingVideo(
  file: File,
): Promise<VideoValidation> {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Type — must be a video (accept attr limits picking, not pasting/DnD)
  const looksLikeVideo =
    file.type.startsWith("video/") ||
    ACCEPTED_VIDEO_MIME.includes(file.type) ||
    /\.(mp4|mov|webm|mkv|avi|mpeg|3gp)$/i.test(file.name);
  if (!looksLikeVideo) {
    errors.push("That file isn't a video. Choose an MP4, MOV, or WebM.");
    return { valid: false, errors, warnings, probe: null };
  }

  // 2. Size
  if (file.size > MAX_VIDEO_BYTES) {
    errors.push(
      `Video is too large. This video is ${formatMb(file.size)} MB. ` +
        `Please choose a video that's ${formatMb(MAX_VIDEO_BYTES)} MB or smaller.`,
    );
  }

  // 3. Duration + orientation — need decoded metadata
  const url = URL.createObjectURL(file);
  const probe = await probeVideo(file, url);
  URL.revokeObjectURL(url); // Clean up probe URL — preview URL created separately

  if (probe) {
    if (probe.durationSeconds < MIN_VIDEO_SECONDS - 0.5) {
      errors.push(
        `Video is too short. This video is ${Math.round(probe.durationSeconds)} seconds. ` +
          `Please choose a video that's at least ${MIN_VIDEO_SECONDS} seconds.`,
      );
    }
    if (probe.durationSeconds > MAX_VIDEO_SECONDS + 0.5) {
      const m = Math.floor(probe.durationSeconds / 60);
      const s = String(Math.round(probe.durationSeconds % 60)).padStart(2, "0");
      errors.push(
        `Video is too long. This video is ${m}:${s}. ` +
          `Please choose a video that's 3 minutes or less.`,
      );
    }
    // Orientation is a soft warning, not a blocking error
    if (!probe.isPortrait && probe.width > 0 && probe.height > 0) {
      warnings.push("Vertical videos work best on LOOP NEARA.");
    }
  }

  return { valid: errors.length === 0, errors, warnings, probe };
}
