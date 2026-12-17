"use client";

/**
 * Create Listing — Screen 3 (IMAGE mode): "Show it in photos"
 *
 * Multi-image upload (2–10) with per-image progress, remove/replace and
 * left/right reordering. Position in the list IS the display order —
 * index 0 is the cover image. Next is enabled once at least two images
 * have finished uploading and nothing is pending or failed.
 *
 * Like the video step, the backend listing row is created lazily on the
 * first upload — mediaMode: "IMAGE" is sent with it.
 */

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Images,
  VideoCamera,
  Warning,
  X,
  XCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  IMAGE_ACCEPT,
  MAX_IMAGES_PER_LISTING,
  MIN_IMAGES_PER_LISTING,
  validateListingImage,
} from "@/lib/listing-image";
import {
  MAX_VIDEOS_PER_LISTING,
  VIDEO_ACCEPT,
  validateListingVideo,
} from "@/lib/listing-video";
import { getActiveStoreId, toStoreSelectionError } from "@/lib/active-store";
import { createListingDraft } from "@/lib/listings-api";
import {
  uploadListingImage,
  uploadListingVideo,
  deleteListingMedia,
} from "@/lib/listing-media";
import type { ListingImageDraft, ListingVideoDraft } from "@/types/listing";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 4;

export function ListingImageStep() {
  const router = useRouter();
  const {
    draft,
    addImage,
    updateImage,
    removeImage,
    moveImage,
    addVideo,
    updateVideo,
    removeVideo,
    setListingId,
  } = useCreateListing();

  const images = draft.images;
  // Supplementary videos — optional on photo-first listings.
  const videos = draft.videos;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  /** Image id being replaced via the file picker; null for fresh picks. */
  const replaceTargetRef = useRef<string | null>(null);
  /**
   * Draft-creation lock — concurrent uploads share one POST /listings
   * instead of racing to create duplicate listing rows.
   */
  const listingIdPromiseRef = useRef<Promise<string> | null>(null);

  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    // Drafts created in VIDEO mode belong on the video step.
    if (draft.mediaMode === "VIDEO") {
      router.replace("/listings/new/video");
    }
  }, [draft.mediaMode, router]);

  const openPicker = useCallback(() => fileInputRef.current?.click(), []);

  const deleteUploaded = useCallback(
    async (mediaId: string | undefined) => {
      if (!mediaId || !draft.listingId) return;
      try {
        await deleteListingMedia(draft.listingId, mediaId);
      } catch {
        // Best-effort — draft stays source of truth.
      }
    },
    [draft.listingId],
  );

  /** Resolves the listing id, creating the draft row exactly once. */
  const ensureListingId = useCallback(async (): Promise<string | null> => {
    if (draft.listingId) return draft.listingId;
    if (!draft.categoryId) return null;
    if (!listingIdPromiseRef.current) {
      listingIdPromiseRef.current = createListingDraft({
        title: draft.title || "Draft Listing",
        type: draft.type,
        categoryId: draft.categoryId,
        description: draft.description || undefined,
        mediaMode: "IMAGE",
        listingMode:
          draft.type === "PRODUCT" ? draft.listingMode : undefined,
        // Read at call time — a dashboard store switch before this draft
        // is created must pick the new store, not a stale one.
        storeId: getActiveStoreId() ?? undefined,
      }).then((listing) => {
        setListingId(listing.id);
        return listing.id;
      });
    }
    try {
      return await listingIdPromiseRef.current;
    } catch (err) {
      listingIdPromiseRef.current = null;
      // Surface the real failure (e.g. stale store selection) instead of
      // swallowing it behind a generic draft error.
      throw toStoreSelectionError(err) ?? err;
    }
  }, [draft.listingId, draft.categoryId, draft.title, draft.type, draft.description, draft.listingMode, setListingId]);

  const doUpload = useCallback(
    async (imageId: string, file: File) => {
      if (!draft.categoryId) {
        updateImage(imageId, {
          uploadStatus: "error",
          uploadError: "Please select a category first.",
        });
        return;
      }

      updateImage(imageId, { uploadStatus: "uploading", uploadError: undefined });

      try {
        const listingId = await ensureListingId();
        if (!listingId) {
          throw new Error("Could not create the listing draft. Please try again.");
        }

        const uploaded = await uploadListingImage(listingId, file);

        updateImage(imageId, {
          uploadStatus: "uploaded",
          uploadedImageId: uploaded.id,
          url: uploaded.url,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Upload failed. Please try again.";
        updateImage(imageId, { uploadStatus: "error", uploadError: message });
      }
    },
    [draft.categoryId, ensureListingId, updateImage],
  );

  function pickFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;

    const replaceId = replaceTargetRef.current;
    replaceTargetRef.current = null;

    const pickedErrors: string[] = [];
    const capacity = MAX_IMAGES_PER_LISTING - images.length;
    const valid: File[] = [];

    for (const file of list) {
      const result = validateListingImage(file);
      if (!result.valid) {
        pickedErrors.push(`${file.name}: ${result.errors[0]}`);
        continue;
      }
      valid.push(file);
    }

    // Replace targets the existing image — doesn't consume capacity.
    const adds = replaceId ? valid : valid.slice(0, Math.max(0, capacity));
    if (!replaceId && valid.length > adds.length) {
      pickedErrors.push(
        `Only ${MAX_IMAGES_PER_LISTING} images are allowed. ${valid.length - adds.length} skipped.`,
      );
    }
    setErrors(pickedErrors);

    if (replaceId && valid.length > 0) {
      const file = valid[0];
      const target = images.find((i) => i.id === replaceId);
      // The old backend row is deleted only after the replacement lands.
      if (target?.uploadedImageId) {
        void deleteUploaded(target.uploadedImageId);
      }
      updateImage(replaceId, {
        file,
        previewUrl: URL.createObjectURL(file),
        uploadStatus: "uploading",
        uploadError: undefined,
        uploadedImageId: undefined,
        url: undefined,
      });
      void doUpload(replaceId, file);
      return;
    }

    for (const file of adds) {
      const imageId = crypto.randomUUID();
      addImage({
        id: imageId,
        file,
        previewUrl: URL.createObjectURL(file),
        uploadStatus: "idle",
      });
      void doUpload(imageId, file);
    }
  }

  const uploadClip = useCallback(
    async (videoId: string, file: File) => {
      updateVideo(videoId, { uploadStatus: "uploading", uploadError: undefined });
      try {
        const listingId = await ensureListingId();
        if (!listingId) {
          throw new Error("Could not create the listing draft. Please try again.");
        }
        const uploaded = await uploadListingVideo(listingId, file);
        updateVideo(videoId, {
          uploadStatus: "uploaded",
          uploadedVideoId: uploaded.id,
          url: uploaded.url,
        });
      } catch (err) {
        updateVideo(videoId, {
          uploadStatus: "error",
          uploadError:
            err instanceof Error ? err.message : "Upload failed. Please try again.",
        });
      }
    },
    [ensureListingId, updateVideo],
  );

  async function pickVideos(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    const capacity = MAX_VIDEOS_PER_LISTING - videos.length;
    const pickedErrors: string[] = [];
    const valid: { file: File; durationSeconds: number | null }[] = [];
    for (const file of list) {
      const result = await validateListingVideo(file);
      if (!result.valid) {
        pickedErrors.push(`${file.name}: ${result.errors[0]}`);
        continue;
      }
      valid.push({
        file,
        durationSeconds: result.probe?.durationSeconds ?? null,
      });
    }
    const adds = valid.slice(0, Math.max(0, capacity));
    if (valid.length > adds.length) {
      pickedErrors.push(
        `Only ${MAX_VIDEOS_PER_LISTING} videos are allowed. ${valid.length - adds.length} skipped.`,
      );
    }
    setErrors(pickedErrors);
    for (const { file, durationSeconds } of adds) {
      const videoId = crypto.randomUUID();
      addVideo({
        id: videoId,
        file,
        previewUrl: URL.createObjectURL(file),
        durationSeconds,
        uploadStatus: "idle",
      });
      void uploadClip(videoId, file);
    }
  }

  function handleVideoPicked(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    void pickVideos(files);
  }

  async function handleRemoveVideo(video: ListingVideoDraft) {
    removeVideo(video.id);
    setErrors([]);
    await deleteUploaded(video.uploadedVideoId);
  }

  function handleFilePicked(event: ChangeEvent<HTMLInputElement>) {
    // Snapshot first — input.files is a live FileList that empties the
    // moment value is reset, so copying must precede the reset.
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    pickFiles(files);
  }

  function startReplace(imageId: string) {
    replaceTargetRef.current = imageId;
    openPicker();
  }

  async function handleRemove(image: ListingImageDraft) {
    removeImage(image.id);
    setErrors([]);
    await deleteUploaded(image.uploadedImageId);
  }

  // ── Derived state ──────────────────────────────────────────────────────

  const uploadedCount = images.filter((i) => i.uploadStatus === "uploaded").length;
  const anyPending = images.some(
    (i) => i.uploadStatus === "idle" || i.uploadStatus === "uploading",
  );
  const anyFailed = images.some((i) => i.uploadStatus === "error");
  const canContinue =
    uploadedCount >= MIN_IMAGES_PER_LISTING && !anyPending && !anyFailed;
  const atMax = images.length >= MAX_IMAGES_PER_LISTING;

  function handleNext() {
    if (!canContinue) return;
    router.push("/listings/new/details");
  }

  return (
    <ListingWizardShell
      step={STEP}
      title="Show it in photos"
      subtitle={`Add ${MIN_IMAGES_PER_LISTING}–${MAX_IMAGES_PER_LISTING} images so shoppers can see what you're offering.`}
      backHref="/listings/new/options"
      backLabel="Back to details"
      onNext={handleNext}
      nextDisabled={!canContinue}
      nextDisabledHint={
        uploadedCount < MIN_IMAGES_PER_LISTING
          ? `Upload at least ${MIN_IMAGES_PER_LISTING} images to continue`
          : "Wait for uploads to finish or fix failures"
      }
      loading={anyPending}
      loadingLabel="Uploading…"
    >
      {/* Hidden file inputs — images (multiple) and supplementary videos */}
      <input
        ref={fileInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        onChange={handleFilePicked}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept={VIDEO_ACCEPT}
        multiple
        onChange={handleVideoPicked}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      <div className="mt-6 flex flex-col">
        {/* Validation errors */}
        {errors.length > 0 && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4"
          >
            <Warning size={20} weight="fill" className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              {errors.map((e) => (
                <p key={e} className="text-sm font-medium text-danger">{e}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setErrors([])}
              aria-label="Dismiss errors"
              className="shrink-0 text-danger/70 transition-colors hover:text-danger"
            >
              <X size={16} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Image grid — index 0 is the cover */}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Listing images">
          {images.map((image, index) => {
            const isPending =
              image.uploadStatus === "idle" || image.uploadStatus === "uploading";
            const isUploaded = image.uploadStatus === "uploaded";
            const isFailed = image.uploadStatus === "error";
            const src = image.url || image.previewUrl || undefined;
            return (
              <li
                key={image.id}
                className="group relative aspect-square overflow-hidden rounded-2xl border-2 border-border bg-surface-muted"
              >
                {src && (
                  // eslint-disable-next-line @next/next/no-img-element -- local object URLs need a plain img
                  <img
                    src={src}
                    alt={image.file?.name ?? `Listing image ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                )}

                {/* Cover badge */}
                {index === 0 && isUploaded && (
                  <span className="absolute left-2 top-2 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-foreground">
                    Cover
                  </span>
                )}

                {/* Pending overlay */}
                {isPending && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 backdrop-blur-sm">
                    <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-accent-foreground/30 border-t-accent" />
                    <p className="text-xs font-semibold text-white">Uploading…</p>
                  </div>
                )}

                {/* Failed overlay */}
                {isFailed && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 px-3 text-center backdrop-blur-sm">
                    <XCircle size={26} weight="fill" className="text-danger" aria-hidden="true" />
                    <p className="text-xs font-medium text-white/80">
                      {image.uploadError ?? "Upload failed"}
                    </p>
                    <div className="flex gap-2">
                      {image.file && (
                        <button
                          type="button"
                          onClick={() => void doUpload(image.id, image.file!)}
                          className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
                        >
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRemove(image)}
                        className="rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-white/40"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}

                {/* Hover controls — uploaded only */}
                {isUploaded && (
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => moveImage(image.id, "left")}
                        disabled={index === 0}
                        aria-label={`Move image ${index + 1} earlier`}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 disabled:opacity-30"
                      >
                        <ArrowLeft size={13} weight="bold" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveImage(image.id, "right")}
                        disabled={index === images.length - 1}
                        aria-label={`Move image ${index + 1} later`}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 disabled:opacity-30"
                      >
                        <ArrowRight size={13} weight="bold" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => startReplace(image.id)}
                        aria-label={`Replace image ${index + 1}`}
                        className="rounded-full bg-black/50 px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-black/70"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemove(image)}
                        aria-label={`Remove image ${index + 1}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-danger/70 text-white transition-colors hover:bg-danger"
                      >
                        <X size={13} weight="bold" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Uploaded check */}
                {isUploaded && (
                  <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 backdrop-blur-sm">
                    <CheckCircle size={11} weight="fill" className="text-green-400" aria-hidden="true" />
                    <span className="text-[10px] font-semibold text-white">Uploaded</span>
                  </span>
                )}
              </li>
            );
          })}

          {/* Add tile */}
          {!atMax && (
            <li>
              <button
                type="button"
                onClick={openPicker}
                aria-label="Add images"
                className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-surface/60 transition-colors hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent shadow-md shadow-accent/30">
                  <Images size={20} weight="fill" className="text-accent-foreground" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-foreground">Add images</span>
                <span className="text-[10px] text-muted">
                  {images.length}/{MAX_IMAGES_PER_LISTING}
                </span>
              </button>
            </li>
          )}
        </ul>

        {/* Constraint chips */}
        <div className="mt-4 flex items-center justify-center gap-2">
          <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground">
            {MIN_IMAGES_PER_LISTING}–{MAX_IMAGES_PER_LISTING} images
          </span>
          <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground">
            JPEG · PNG · WebP
          </span>
          <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground">
            Max 10 MB each
          </span>
        </div>

        {/* Upload summary */}
        {images.length > 0 && (
          <p className="mt-3 text-center text-xs text-muted" aria-live="polite">
            {uploadedCount} of {images.length} uploaded
            {uploadedCount < MIN_IMAGES_PER_LISTING &&
              `, ${MIN_IMAGES_PER_LISTING - uploadedCount} more needed`}
          </p>
        )}
      </div>

      {/* Supplementary videos — optional on photo-first listings */}
      <section className="mx-auto mt-8 w-full max-w-lg" aria-label="Videos">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <VideoCamera size={16} weight="duotone" className="text-muted" aria-hidden="true" />
              Videos
              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                Optional
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Add up to {MAX_VIDEOS_PER_LISTING} videos — 30 sec to 3 min each.
            </p>
          </div>
          {videos.length < MAX_VIDEOS_PER_LISTING && (
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              className="shrink-0 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Add videos
            </button>
          )}
        </div>

        {videos.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2">
            {videos.map((video, index) => {
              const isPending =
                video.uploadStatus === "idle" || video.uploadStatus === "uploading";
              const isFailed = video.uploadStatus === "error";
              return (
                <li
                  key={video.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2"
                >
                  <div className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg bg-black">
                    <video
                      src={video.url || video.previewUrl || undefined}
                      playsInline
                      preload="metadata"
                      muted
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">
                      Video {index + 1}
                      {video.durationSeconds != null &&
                        ` · ${Math.floor(video.durationSeconds / 60)}:${String(Math.floor(video.durationSeconds % 60)).padStart(2, "0")}`}
                    </p>
                    <p
                      className={`text-[11px] ${
                        isFailed ? "font-medium text-danger" : "text-muted"
                      }`}
                    >
                      {isPending
                        ? "Uploading…"
                        : isFailed
                          ? (video.uploadError ?? "Upload failed")
                          : "Uploaded"}
                    </p>
                  </div>
                  {isFailed && video.file && (
                    <button
                      type="button"
                      onClick={() => void uploadClip(video.id, video.file!)}
                      className="shrink-0 rounded-full bg-accent px-3 py-1 text-[11px] font-semibold text-accent-foreground"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRemoveVideo(video)}
                    aria-label={`Remove video ${index + 1}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                  >
                    <X size={14} weight="bold" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </ListingWizardShell>
  );
}
