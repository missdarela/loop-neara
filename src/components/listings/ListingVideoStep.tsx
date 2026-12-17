"use client";

/**
 * Create Listing — Screen 3: "Show it in action"
 *
 * Single-video upload with inline validation errors, animated upload
 * progress and a clean success preview. One video per listing.
 * Next is enabled once the video has finished uploading.
 */

import {
  ArrowsOut,
  CheckCircle,
  Images,
  Pause,
  Play,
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
  MIN_VIDEO_SECONDS,
  VIDEO_ACCEPT,
  validateListingVideo,
} from "@/lib/listing-video";
import {
  IMAGE_ACCEPT,
  MAX_IMAGES_PER_LISTING,
  validateListingImage,
} from "@/lib/listing-image";
import { getActiveStoreId, toStoreSelectionError } from "@/lib/active-store";
import { createListingDraft } from "@/lib/listings-api";
import {
  uploadListingVideo,
  uploadListingImage,
  deleteListingMedia,
} from "@/lib/listing-media";
import { detectRecorderSupport } from "@/lib/media-recorder";
import type { ListingImageDraft, ListingVideoDraft } from "@/types/listing";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";
import { VideoRecorder } from "./VideoRecorder";

const STEP = 4;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return "0:00";
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parseError(err: string): { title: string; body: string | null } {
  const dot = err.indexOf(". ");
  if (dot > 0) return { title: err.slice(0, dot), body: err.slice(dot + 2) };
  return { title: err.replace(/\.$/, ""), body: null };
}

export function ListingVideoStep() {
  const router = useRouter();
  const { draft, addVideo, updateVideo, removeVideo, addImage, updateImage, removeImage, setListingId } =
    useCreateListing();

  // Single video — only draft.videos[0] is used in this step.
  const video = draft.videos[0] ?? null;
  // Supplementary photos — optional on video-first listings.
  const images = draft.images;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const theaterEl = useRef<HTMLVideoElement | null>(null);
  const theaterRootRef = useRef<HTMLDivElement | null>(null);
  const theaterSeekRef = useRef(0);
  const theaterResumeRef = useRef(false);
  /** Id of the video being replaced; null when picking a fresh video. */
  const replaceTargetRef = useRef<string | null>(null);
  /**
   * Snapshot of the replaced video's upload state — keeps the old Cloudinary
   * row alive until the replacement lands, and restores it on failure.
   */
  const replaceSnapshot = useRef<Pick<
    ListingVideoDraft,
    "uploadStatus" | "uploadError" | "uploadedVideoId" | "url"
  > | null>(null);
  /**
   * Draft-creation lock for supplementary photos — concurrent uploads
   * share one POST /listings instead of racing to create duplicates.
   */
  const listingIdPromiseRef = useRef<Promise<string> | null>(null);

  const [errors, setErrors] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [validating, setValidating] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [theaterFor, setTheaterFor] = useState<string | null>(null);
  const [theaterTime, setTheaterTime] = useState(0);
  const [theaterDur, setTheaterDur] = useState(0);
  const [theaterPlaying, setTheaterPlaying] = useState(false);
  const [showRecorder, setShowRecorder] = useState(false);
  const [recorderSupported, setRecorderSupported] = useState<boolean | null>(null);

  useEffect(() => {
    // Drafts created in IMAGE mode belong on the images step.
    if (draft.mediaMode === "IMAGE") {
      router.replace("/listings/new/images");
    }
  }, [draft.mediaMode, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRecorderSupported(detectRecorderSupport().supported);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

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

  const doUpload = useCallback(
    async (videoId: string, file: File) => {
      if (!draft.categoryId) {
        updateVideo(videoId, {
          uploadStatus: "error",
          uploadError: "Please select a category first.",
        });
        return;
      }

      updateVideo(videoId, { uploadStatus: "uploading", uploadError: undefined });
      setUploadProgress(0);

      try {
        let listingId = draft.listingId;
        if (!listingId) {
          const listing = await createListingDraft({
            title: draft.title || "Draft Listing",
            type: draft.type,
            categoryId: draft.categoryId,
            description: draft.description || undefined,
            mediaMode: "VIDEO",
            listingMode:
              draft.type === "PRODUCT" ? draft.listingMode : undefined,
            // Read at call time — a dashboard store switch before this
            // draft is created must pick the new store, not a stale one.
            storeId: getActiveStoreId() ?? undefined,
          }).catch((err: unknown) => {
            throw toStoreSelectionError(err) ?? err;
          });
          listingId = listing.id;
          setListingId(listingId);
        }

        const uploaded = await uploadListingVideo(listingId, file, (pct) => {
          setUploadProgress(pct);
        });

        if (
          replaceSnapshot.current?.uploadedVideoId &&
          replaceSnapshot.current.uploadedVideoId !== uploaded.id
        ) {
          await deleteUploaded(replaceSnapshot.current.uploadedVideoId);
        }
        replaceSnapshot.current = null;

        updateVideo(videoId, {
          uploadStatus: "uploaded",
          uploadedVideoId: uploaded.id,
          url: uploaded.url,
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Upload failed. Please try again.";
        if (replaceSnapshot.current) {
          updateVideo(videoId, {
            uploadStatus: replaceSnapshot.current.uploadStatus ?? "error",
            uploadError: message,
            uploadedVideoId: replaceSnapshot.current.uploadedVideoId,
            url: replaceSnapshot.current.url,
          });
          replaceSnapshot.current = null;
        } else {
          updateVideo(videoId, { uploadStatus: "error", uploadError: message });
        }
      }
    },
    [draft.categoryId, draft.listingId, draft.title, draft.type, draft.description, draft.listingMode, setListingId, updateVideo, deleteUploaded],
  );

  /** Resolves the listing id for photo uploads, creating the draft once. */
  const ensureListingId = useCallback(async (): Promise<string | null> => {
    if (draft.listingId) return draft.listingId;
    if (!draft.categoryId) return null;
    if (!listingIdPromiseRef.current) {
      listingIdPromiseRef.current = createListingDraft({
        title: draft.title || "Draft Listing",
        type: draft.type,
        categoryId: draft.categoryId,
        description: draft.description || undefined,
        mediaMode: "VIDEO",
        listingMode:
          draft.type === "PRODUCT" ? draft.listingMode : undefined,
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
      throw toStoreSelectionError(err) ?? err;
    }
  }, [draft.listingId, draft.categoryId, draft.title, draft.type, draft.description, draft.listingMode, setListingId]);

  const uploadPhoto = useCallback(
    async (imageId: string, file: File) => {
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
        updateImage(imageId, {
          uploadStatus: "error",
          uploadError:
            err instanceof Error ? err.message : "Upload failed. Please try again.",
        });
      }
    },
    [ensureListingId, updateImage],
  );

  function pickPhotos(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;
    const capacity = MAX_IMAGES_PER_LISTING - images.length;
    const valid: File[] = [];
    const pickedErrors: string[] = [];
    for (const file of list) {
      const result = validateListingImage(file);
      if (!result.valid) {
        pickedErrors.push(`${file.name}: ${result.errors[0]}`);
        continue;
      }
      valid.push(file);
    }
    const adds = valid.slice(0, Math.max(0, capacity));
    if (valid.length > adds.length) {
      pickedErrors.push(
        `Only ${MAX_IMAGES_PER_LISTING} photos are allowed. ${valid.length - adds.length} skipped.`,
      );
    }
    setErrors(pickedErrors);
    for (const file of adds) {
      const imageId = crypto.randomUUID();
      addImage({
        id: imageId,
        file,
        previewUrl: URL.createObjectURL(file),
        uploadStatus: "idle",
      });
      void uploadPhoto(imageId, file);
    }
  }

  function handlePhotoPicked(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = "";
    pickPhotos(files);
  }

  async function handleRemovePhoto(image: ListingImageDraft) {
    removeImage(image.id);
    await deleteUploaded(image.uploadedImageId);
  }

  async function handleFilePicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const replaceId = replaceTargetRef.current;
    replaceTargetRef.current = null;
    if (!file) return;

    setValidating(true);
    setErrors([]);
    const result = await validateListingVideo(file);
    setValidating(false);

    if (!result.valid) {
      setErrors(result.errors);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    const durationSeconds = result.probe?.durationSeconds ?? null;

    if (replaceId && video) {
      replaceSnapshot.current = {
        uploadStatus: video.uploadStatus,
        uploadError: video.uploadError,
        uploadedVideoId: video.uploadedVideoId,
        url: video.url,
      };
      updateVideo(replaceId, {
        file,
        previewUrl,
        durationSeconds,
        uploadStatus: "uploading",
        uploadError: undefined,
      });
      void doUpload(replaceId, file);
      return;
    }

    const videoId = crypto.randomUUID();
    addVideo({ id: videoId, file, previewUrl, durationSeconds, uploadStatus: "idle" });
    void doUpload(videoId, file);
  }

  function handleRecorded(file: File, previewUrl: string, durationSeconds: number) {
    setShowRecorder(false);
    setErrors([]);

    if (durationSeconds < MIN_VIDEO_SECONDS) {
      URL.revokeObjectURL(previewUrl);
      setErrors([
        `Video is too short. This video is ${Math.round(durationSeconds)} seconds. ` +
          `Please choose a video that's at least ${MIN_VIDEO_SECONDS} seconds.`,
      ]);
      return;
    }

    const videoId = crypto.randomUUID();
    addVideo({ id: videoId, file, previewUrl, durationSeconds, uploadStatus: "idle" });
    void doUpload(videoId, file);
  }

  async function handleRemove(v: ListingVideoDraft) {
    videoRef.current?.pause();
    setPlaying(false);
    replaceSnapshot.current = null;
    removeVideo(v.id);
    setErrors([]);
    await deleteUploaded(v.uploadedVideoId);
  }

  function startReplace() {
    if (!video) return;
    replaceTargetRef.current = video.id;
    openPicker();
  }

  function handleRetry() {
    if (!video?.file) return;
    setErrors([]);
    void doUpload(video.id, video.file);
  }

  function togglePlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  }

  function openTheater() {
    if (!video) return;
    const el = videoRef.current;
    theaterSeekRef.current = el?.currentTime ?? 0;
    theaterResumeRef.current = !!el && !el.paused;
    if (el && !el.paused) el.pause();
    setPlaying(false);
    setTheaterTime(theaterSeekRef.current);
    setTheaterDur(el?.duration && Number.isFinite(el.duration) ? el.duration : 0);
    setTheaterFor(video.id);
  }

  function closeTheater() {
    const el = theaterEl.current;
    if (el) {
      el.pause();
      const slide = videoRef.current;
      if (slide) {
        slide.currentTime = el.currentTime;
        if (theaterResumeRef.current) void slide.play().catch(() => {});
      }
    }
    theaterResumeRef.current = false;
    setTheaterFor(null);
  }

  function toggleTheaterPlay() {
    const el = theaterEl.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  }

  function scrubTo(fraction: number) {
    const el = theaterEl.current;
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.max(0, Math.min(1, fraction)) * el.duration;
    setTheaterTime(el.currentTime);
  }

  function expandTheater() {
    const root = theaterRootRef.current;
    if (root?.requestFullscreen && !document.fullscreenElement) {
      void root.requestFullscreen().catch(() => {});
    }
  }

  useEffect(() => {
    if (!theaterFor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) closeTheater();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // ── Derived state ──────────────────────────────────────────────────────

  const isUploading =
    video?.uploadStatus === "idle" || video?.uploadStatus === "uploading";
  const isUploaded = video?.uploadStatus === "uploaded";
  const isFailed = video?.uploadStatus === "error";
  const canContinue = isUploaded === true;
  const pct = uploadProgress;
  const isProcessing = pct >= 95;

  function handleNext() {
    if (!canContinue) return;
    router.push("/listings/new/details");
  }

  return (
    <>
      <ListingWizardShell
        step={STEP}
        title="Show it in action"
        subtitle="Add a video so shoppers can see what you're offering."
        backHref="/listings/new/options"
        backLabel="Back to details"
        onNext={handleNext}
        nextDisabled={!canContinue}
        nextDisabledHint="Upload a video to continue"
        loading={isUploading}
        loadingLabel="Uploading…"
      >
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept={VIDEO_ACCEPT}
        onChange={handleFilePicked}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        onChange={handlePhotoPicked}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Recorder mode */}
      {showRecorder && (
        <div className="mt-6">
          <VideoRecorder
            onRecorded={handleRecorded}
            onCancel={() => setShowRecorder(false)}
          />
        </div>
      )}

      {!showRecorder && (
        <div className="mt-6 flex flex-col items-center">
          {/* Main upload box — all states render inside this fixed 9:16 frame */}
          <div className="relative aspect-[9/16] max-h-[58dvh] w-full max-w-[300px] overflow-hidden rounded-3xl border-2 border-border bg-surface-muted">

            {/* Empty state */}
            {!video && !validating && errors.length === 0 && (
              <button
                type="button"
                onClick={openPicker}
                aria-label="Upload your product video"
                className="group flex h-full w-full flex-col items-center justify-center px-6 text-center transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent shadow-lg shadow-accent/30 transition-transform group-hover:scale-105">
                <VideoCamera size={28} weight="fill" className="text-accent-foreground" aria-hidden="true" />
              </span>
              <p className="mt-5 text-base font-semibold text-foreground">Upload your product video</p>
              <p className="mt-1.5 text-sm text-muted">Show your product or service in action</p>
              <p className="mt-3 text-xs text-muted">MP4 or supported video · 30–180 seconds · Max 100 MB</p>
              <span className="mt-6 rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-foreground transition-colors group-hover:bg-accent-hover">Choose video</span>
            </button>
            )}

            {/* Validating */}
            {validating && (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent shadow-lg shadow-accent/30">
                  <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-accent-foreground/30 border-t-accent-foreground" />
                </span>
                <p className="text-sm font-semibold text-foreground">Checking your video…</p>
                <p className="text-xs text-muted">This only takes a moment</p>
              </div>
            )}

            {/* Validation error — inline, no floating modal */}
            {errors.length > 0 && !video && !validating && (
              <>
                <button type="button" onClick={() => setErrors([])} aria-label="Dismiss error"
                  className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-sm transition-colors hover:bg-black/50">
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-6 text-center">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-danger/10">
                    <Warning size={28} weight="fill" className="text-danger" aria-hidden="true" />
                  </span>
                  {(() => {
                    const { title, body } = parseError(errors[0]);
                    return (
                      <>
                        <p className="mt-3 text-base font-bold text-foreground">{title}</p>
                        {body && <p className="mt-1.5 text-sm text-muted">{body}</p>}
                        {errors.slice(1).map((e) => (<p key={e} className="mt-1 text-sm text-muted">{e}</p>))}
                      </>
                    );
                  })()}
                  <button type="button" onClick={() => { setErrors([]); openPicker(); }}
                    className="mt-5 flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover">
                    <VideoCamera size={16} weight="bold" aria-hidden="true" />
                    Choose another video
                  </button>
                </div>
              </>
            )}

            {/* Video states */}
            {video && (
              <>
                <video ref={videoRef} src={video.url || video.previewUrl || undefined}
                  playsInline preload="metadata"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  className="h-full w-full object-cover"
                  aria-label={video.file?.name ?? "Listing video"} />

                {isUploaded && (
                  <>
                    <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 backdrop-blur-sm">
                      <CheckCircle size={14} weight="fill" className="text-green-400" aria-hidden="true" />
                      <span className="text-[11px] font-semibold text-white">Uploaded</span>
                    </div>
                    <div className="absolute right-3 top-3 flex items-center gap-2">
                      {playing && (
                        <button type="button" onClick={togglePlay} aria-label="Pause"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm">
                          <Pause size={16} weight="fill" aria-hidden="true" />
                        </button>
                      )}
                      <button type="button" onClick={openTheater} aria-label="Fullscreen"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80">
                        <ArrowsOut size={16} weight="bold" aria-hidden="true" />
                      </button>
                    </div>
                    {!playing && (
                      <button type="button" onClick={togglePlay} aria-label="Play video"
                        className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-transform hover:scale-105">
                          <Play size={22} weight="fill" className="ml-0.5" aria-hidden="true" />
                        </span>
                      </button>
                    )}
                  </>
                )}

                {isUploading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/70 px-6 text-center backdrop-blur-sm">
                    <div className="relative flex h-20 w-20 items-center justify-center">
                      <span className="absolute inset-0 animate-ping rounded-full bg-accent/25" />
                      <span className="absolute inset-2 animate-ping rounded-full bg-accent/15" style={{ animationDelay: "0.35s" }} />
                      <span className="relative flex h-full w-full items-center justify-center rounded-full bg-accent shadow-xl shadow-accent/40">
                        <VideoCamera size={30} weight="fill" className="animate-bounce text-accent-foreground" style={{ animationDuration: "1.4s" }} aria-hidden="true" />
                      </span>
                    </div>
                    <div>
                      <p className="text-base font-bold text-white">Getting your video ready ✨</p>
                      <p className="mt-1 text-sm text-white/70">
                        {isProcessing ? "Processing…" : pct > 0 ? `Uploading… ${pct}%` : "Starting upload…"}
                      </p>
                    </div>
                    <div className="w-full">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                        <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <p className="text-xs text-white/50">Please keep this window open.</p>
                  </div>
                )}

                {isFailed && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center backdrop-blur-sm">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-danger/15">
                      <XCircle size={36} weight="fill" className="text-danger" aria-hidden="true" />
                    </span>
                    <p className="text-base font-bold text-white">Upload failed</p>
                    <p className="text-sm text-white/70">{video.uploadError ?? "Something went wrong. Please try again."}</p>
                    <div className="mt-1 flex w-full flex-col gap-2">
                      {video.file && (
                        <button type="button" onClick={handleRetry}
                          className="w-full rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover">
                          Try again
                        </button>
                      )}
                      <button type="button" onClick={startReplace}
                        className="w-full rounded-full border border-white/20 py-2.5 text-sm font-semibold text-white transition-colors hover:border-white/40">
                        Choose another video
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Below-box: file info + Replace / Remove */}
          {isUploaded && video && (
            <div className="mt-3 w-full max-w-[300px]">
              <div className="flex items-center gap-1.5 overflow-hidden text-xs text-muted">
                <span className="truncate font-medium text-foreground">{video.file?.name ?? "video"}</span>
                {video.file && (<><span aria-hidden="true">·</span><span className="shrink-0">{formatFileSize(video.file.size)}</span></>)}
                {video.durationSeconds != null && (<><span aria-hidden="true">·</span><span className="shrink-0">{formatTime(video.durationSeconds)}</span></>)}
              </div>
              <div className="mt-2.5 flex gap-2">
                <button type="button" onClick={startReplace}
                  className="flex-1 rounded-2xl border border-border bg-surface-muted py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong">
                  Replace video
                </button>
                <button type="button" onClick={() => void handleRemove(video)}
                  className="flex-1 rounded-2xl border border-danger/30 bg-danger/5 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-danger/10">
                  Remove
                </button>
              </div>
            </div>
          )}

          {/* Constraint chips + recorder — empty state only */}
          {!video && !validating && errors.length === 0 && (
            <>
              <div className="mt-3 flex items-center justify-center gap-2">
                <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground">30 sec – 3 min</span>
                <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground">Max 100 MB</span>
              </div>
              {recorderSupported && (
                <button type="button" onClick={() => setShowRecorder(true)}
                  className="mt-4 flex items-center gap-2 rounded-full border border-border bg-surface px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  <VideoCamera size={18} weight="bold" aria-hidden="true" />
                  Record a video instead
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Supplementary photos — optional on video-first listings */}
      {!showRecorder && (
        <section className="mx-auto mt-8 w-full max-w-lg" aria-label="Photos">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Images size={16} weight="duotone" className="text-muted" aria-hidden="true" />
                Photos
                <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Optional
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Add up to {MAX_IMAGES_PER_LISTING} photos — JPEG, PNG or WebP, 10 MB each.
              </p>
            </div>
            {images.length < MAX_IMAGES_PER_LISTING && (
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="shrink-0 rounded-full border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Add photos
              </button>
            )}
          </div>

          {images.length > 0 && (
            <ul className="mt-3 grid grid-cols-4 gap-2">
              {images.map((image, index) => {
                const isPending =
                  image.uploadStatus === "idle" || image.uploadStatus === "uploading";
                const isFailed = image.uploadStatus === "error";
                const src = image.url || image.previewUrl || undefined;
                return (
                  <li
                    key={image.id}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-surface-muted"
                  >
                    {src && (
                      // eslint-disable-next-line @next/next/no-img-element -- local object URLs need a plain img
                      <img
                        src={src}
                        alt={image.file?.name ?? `Photo ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {isPending && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      </div>
                    )}
                    {isFailed && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/70 px-1 text-center">
                        <button
                          type="button"
                          onClick={() => image.file && void uploadPhoto(image.id, image.file)}
                          className="rounded-full bg-accent px-2 py-1 text-[10px] font-semibold text-accent-foreground"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRemovePhoto(image)}
                      aria-label={`Remove photo ${index + 1}`}
                      className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                    >
                      <X size={12} weight="bold" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {images.length > 0 && (
            <p className="mt-2 text-xs text-muted" aria-live="polite">
              {images.filter((i) => i.uploadStatus === "uploaded").length} of{" "}
              {images.length} uploaded
            </p>
          )}
        </section>
      )}

      </ListingWizardShell>

      {/*
        Custom fullscreen player — fixed overlay instead of the Fullscreen API
        so the UI is identical on iOS Safari. Shares the slide's src; playback
        position syncs in on open and out on close.
      */}
      {theaterFor && video && (
        <div
          ref={theaterRootRef}
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen video player"
          className="fixed inset-0 z-50 flex flex-col bg-black"
        >
          {/* Top bar — close left, expand right */}
          <div className="flex items-center justify-between p-4">
            <button
              type="button"
              onClick={closeTheater}
              aria-label="Close fullscreen"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={expandTheater}
              aria-label="Enter native fullscreen"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              <ArrowsOut size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>

          {/* Video — tap toggles play */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <video
              ref={(el) => {
                theaterEl.current = el;
              }}
              src={video.url || video.previewUrl || undefined}
              playsInline
              onClick={toggleTheaterPlay}
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                el.currentTime = theaterSeekRef.current;
                setTheaterDur(
                  Number.isFinite(el.duration) ? el.duration : 0,
                );
                void el.play().catch(() => {});
              }}
              onTimeUpdate={(e) => setTheaterTime(e.currentTarget.currentTime)}
              onPlay={() => setTheaterPlaying(true)}
              onPause={() => setTheaterPlaying(false)}
              onEnded={() => setTheaterPlaying(false)}
              className="h-full w-full cursor-pointer object-contain"
              aria-label={`Fullscreen playback of ${video.file?.name ?? "listing video"}`}
            />
            {!theaterPlaying && (
              <button
                type="button"
                onClick={toggleTheaterPlay}
                aria-label="Play"
                className="absolute inset-0 flex items-center justify-center"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-accent shadow-lg shadow-accent/40">
                  <Play size={26} weight="fill" color="#ffffff" />
                </span>
              </button>
            )}
          </div>

          {/* Controls — coral pause, elapsed, scrubber, expand, elapsed/total */}
          <div className="flex items-center gap-3 px-5 pb-8">
            <button
              type="button"
              onClick={toggleTheaterPlay}
              aria-label={theaterPlaying ? "Pause" : "Play"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg shadow-accent/40"
            >
              {theaterPlaying ? (
                <Pause size={18} weight="fill" aria-hidden="true" />
              ) : (
                <Play size={18} weight="fill" aria-hidden="true" />
              )}
            </button>
            <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums text-white/80">
              {formatTime(theaterTime)}
            </span>
            {/* Scrubber — pointer down/drag seeks */}
            <div
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(theaterDur)}
              aria-valuenow={Math.round(theaterTime)}
              aria-valuetext={`${formatTime(theaterTime)} of ${formatTime(theaterDur)}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const rect = e.currentTarget.getBoundingClientRect();
                scrubTo((e.clientX - rect.left) / rect.width);
              }}
              onPointerMove={(e) => {
                if (e.buttons !== 1) return;
                const rect = e.currentTarget.getBoundingClientRect();
                scrubTo((e.clientX - rect.left) / rect.width);
              }}
              className="relative h-6 flex-1 cursor-pointer touch-none"
            >
              <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25" />
              <div
                className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
                style={{
                  width: `${theaterDur > 0 ? (theaterTime / theaterDur) * 100 : 0}%`,
                }}
              />
              <div
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow"
                style={{
                  left: `${theaterDur > 0 ? (theaterTime / theaterDur) * 100 : 0}%`,
                }}
              />
            </div>
            <span className="shrink-0 text-xs font-medium tabular-nums text-white/80">
              {formatTime(theaterTime)} / {formatTime(theaterDur)}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
