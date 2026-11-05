/**
 * MediaRecorder utilities with cross-browser MIME type detection.
 *
 * iOS Safari doesn't support WebM — it records MP4/H.264. Desktop Chrome
 * prefers WebM. This module detects what the current browser supports and
 * provides a consistent API for the video recorder UI.
 */

/** Ordered preference list — first supported type wins. */
const MIME_CANDIDATES = [
  // iOS Safari (14.3+) — MP4 with H.264/AAC
  "video/mp4",
  // Modern Chrome/Firefox — VP9 with Opus audio
  "video/webm;codecs=vp9,opus",
  // Older Chrome/Firefox — VP8 with Opus
  "video/webm;codecs=vp8,opus",
  // Generic WebM fallback
  "video/webm",
] as const;

export interface RecorderSupport {
  /** True if MediaRecorder is available and at least one MIME type works. */
  supported: boolean;
  /** The best MIME type to use, or null if unsupported. */
  mimeType: string | null;
  /** Human-readable reason if unsupported. */
  reason: string | null;
}

/**
 * Detects whether the current browser supports MediaRecorder and which
 * MIME type to use. Call once on mount — the result is stable for the
 * session.
 */
export function detectRecorderSupport(): RecorderSupport {
  if (typeof window === "undefined") {
    return { supported: false, mimeType: null, reason: "Not in browser" };
  }

  if (typeof MediaRecorder === "undefined") {
    return {
      supported: false,
      mimeType: null,
      reason: "Video recording isn't supported on this browser.",
    };
  }

  for (const mime of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return { supported: true, mimeType: mime, reason: null };
      }
    } catch {
      // isTypeSupported can throw in some edge cases — skip this candidate
    }
  }

  return {
    supported: false,
    mimeType: null,
    reason:
      "Video recording isn't supported on this browser. You can upload a video instead.",
  };
}

/**
 * Requests camera + microphone access. Returns the MediaStream or throws
 * a user-friendly error.
 */
export async function requestCameraAccess(
  facingMode: "user" | "environment" = "environment",
): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      "Camera access isn't available on this browser. You can upload a video instead.",
    );
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: facingMode },
        // Prefer portrait dimensions for vertical video
        width: { ideal: 1080 },
        height: { ideal: 1920 },
      },
      audio: true,
    });
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        throw new Error(
          "Camera access was denied. You can allow camera access in your browser settings or upload a video instead.",
        );
      }
      if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        throw new Error(
          "No camera was found on this device. You can upload a video instead.",
        );
      }
      if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        throw new Error(
          "Your camera is in use by another app. Close other apps using the camera and try again.",
        );
      }
    }
    throw new Error(
      "We couldn't access your camera. You can upload a video instead.",
    );
  }
}

/**
 * Stops all tracks on a MediaStream — call when leaving the recorder or
 * after recording completes to release the camera.
 */
export function stopAllTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

/**
 * Creates a File from recorded Blob chunks with a sensible filename.
 * The extension is inferred from the MIME type.
 */
export function blobToFile(chunks: Blob[], mimeType: string): File {
  const blob = new Blob(chunks, { type: mimeType });
  const ext = mimeType.includes("mp4") ? "mp4" : "webm";
  const filename = `recording-${Date.now()}.${ext}`;
  return new File([blob], filename, { type: mimeType });
}
