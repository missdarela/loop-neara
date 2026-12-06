/**
 * Listing media upload service.
 *
 * Wraps POST /api/listings/:listingId/videos (and the matching delete).
 * The backend streams the file to Cloudinary — this client never sees or
 * needs any Cloudinary credential.
 *
 * NOTE for the wizard: the draft listing row is POSTed lazily on the
 * first video upload (Screen 3) — the upload needs a real listing id
 * for its Cloudinary folder. Publish happens later via PATCH on Screen 7.
 */

import { API_URL, ApiError } from "./api";
import { getStoredToken } from "./token-storage";

export interface UploadedVideo {
  id: string;
  url: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
}

interface VideoResponse {
  video?: UploadedVideo;
  listing?: { videos?: UploadedVideo[] };
}

/**
 * Uploads a video file for an existing listing as multipart/form-data
 * (field name "video"). Uses XHR rather than fetch() because fetch()
 * can't report upload progress — the wizard shows a live percentage.
 */
export function uploadListingVideo(
  listingId: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<UploadedVideo> {
  const token = getStoredToken();
  const form = new FormData();
  form.append("video", file, file.name);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/listings/${listingId}/videos`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        // Cap at 95 — bytes reaching NestJS ≠ Cloudinary done.
        // The remaining 5% closes once the full server response lands below.
        onProgress(Math.round((e.loaded / e.total) * 95));
      }
    };

    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // Non-JSON response — handled via status code below.
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        const data = body as VideoResponse | null;
        const video = data?.video ?? data?.listing?.videos?.at(-1);
        if (!video) {
          reject(
            new ApiError(500, "Upload succeeded but no video was returned."),
          );
          return;
        }
        onProgress?.(100);
        resolve(video);
        return;
      }

      const errBody = body as { message?: string | string[] } | null;
      const message = Array.isArray(errBody?.message)
        ? errBody.message.join(". ")
        : errBody?.message;
      reject(
        new ApiError(xhr.status, message ?? `Upload failed (${xhr.status})`),
      );
    };

    xhr.onerror = () =>
      reject(
        new ApiError(
          0,
          "Unable to reach the server. Check your connection and try again.",
        ),
      );

    // The progress bar hits 100% when the body reaches the API — the
    // server then forwards the file to Cloudinary, which can take a
    // while for large videos. Without a timeout a stalled upstream leg
    // leaves the overlay spinning at 100% forever.
    xhr.timeout = 300_000;
    xhr.ontimeout = () =>
      reject(
        new ApiError(
          0,
          "The upload timed out. Check your connection and try again.",
        ),
      );

    xhr.send(form);
  });
}

export interface UploadedImage {
  id: string;
  url: string;
  altText?: string | null;
}

interface ImageResponse {
  image?: UploadedImage;
}

/**
 * Uploads an optional listing photo (multipart form-data, field "image",
 * optional "altText"). Images only — jpeg/png/webp, ≤10 MB server-side.
 */
export function uploadListingImage(
  listingId: string,
  file: File,
  altText?: string,
): Promise<UploadedImage> {
  const token = getStoredToken();
  const form = new FormData();
  form.append("image", file, file.name);
  if (altText) form.append("altText", altText);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_URL}/listings/${listingId}/images`);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);

    xhr.onload = () => {
      let body: ImageResponse & { message?: string | string[] } | null = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        // handled via status below
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.image) {
        resolve(body.image);
        return;
      }
      const message = Array.isArray(body?.message)
        ? body.message.join(". ")
        : body?.message;
      reject(new Error(message ?? `Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(form);
  });
}

/** Removes an uploaded listing video or image (DELETE /api/listings/:id/media/:mediaId). */
export async function deleteListingMedia(
  listingId: string,
  mediaId: string,
): Promise<void> {
  const token = getStoredToken();
  const response = await fetch(`${API_URL}/listings/${listingId}/media/${mediaId}`, {
    method: "DELETE",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    // The API explains failures (e.g. the published-listing minimum-media
    // guard) — surface it so the vendor sees the actual reason.
    let message = "Could not remove the media.";
    try {
      const body = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(body.message)) message = body.message.join(". ");
      else if (body.message) message = body.message;
    } catch {
      // Non-JSON error body — keep the generic message.
    }
    throw new ApiError(response.status, message);
  }
}
