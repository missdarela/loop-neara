"use client";

/**
 * Creator post composer — create a DRAFT post, upload one or more
 * media files (video and/or images → carousel or mixed post), then
 * publish or keep as draft. Media kind is decided server-side from
 * the file MIME type; the client only enforces count/size limits.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CaretLeft,
  CaretRight,
  FileVideo,
  Image as ImageIcon,
  MagnifyingGlass,
  MapPin,
  PaperPlaneTilt,
  Trash,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  createCreatorPost,
  deleteCreatorPostMedia,
  getMyCreatorProfile,
  getMyCreatorPost,
  publishCreatorPost,
  reorderCreatorPostMedia,
  updateCreatorPost,
  uploadCreatorPostMedia,
  type CreatorPost,
  type CreatorPostLocation,
  type CreatorPostMedia,
} from "@/lib/creators-api";
import {
  searchLocations,
  type GeoSearchResult,
} from "@/lib/geocoding";
import {
  CREATOR_CAPTION_MAX,
  CREATOR_MAX_MEDIA,
} from "@/lib/creator-constants";
import {
  CREATOR_MEDIA_ACCEPT,
  canAddMediaToPost,
  validateCreatorMedia,
} from "@/lib/creator-media";

interface PendingFile {
  file: File;
  previewUrl: string;
  kind: "VIDEO" | "IMAGE";
}

export function PostComposer({ postId }: { postId?: string }) {
  const router = useRouter();
  const [post, setPost] = useState<CreatorPost | null>(null);
  const [caption, setCaption] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  // Structured general area — powers Nearby matching. Coordinates
  // stay server-side; shoppers only see city/state.
  const [location, setLocation] = useState<CreatorPostLocation | null>(null);
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<GeoSearchResult[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [topics, setTopics] = useState("");
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [existingMedia, setExistingMedia] = useState<CreatorPostMedia[]>([]);
  const [uploading, setUploading] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [isCreator, setIsCreator] = useState<boolean | null>(null);
  const orderDirty = useRef(false);
  // Desired media order (existing + uploaded) — mirrored into
  // existingMedia state; used to persist reordering on save.
  const mediaOrderRef = useRef<CreatorPostMedia[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const setMedia = useCallback((next: CreatorPostMedia[]) => {
    mediaOrderRef.current = next;
    setExistingMedia(next);
  }, []);

  // Resolve creator status + (for edits) the draft post.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await getMyCreatorProfile();
        if (cancelled) return;
        setIsCreator(true);
        if (postId) {
          const { post: p } = await getMyCreatorPost(postId);
          if (cancelled) return;
          if (p.status !== "DRAFT") {
            setError("Only draft posts can be edited here.");
            setState("error");
            return;
          }
          setPost(p);
          setCaption(p.caption ?? "");
          setLocationLabel(p.locationLabel ?? "");
          setLocation(p.location ?? null);
          setTopics(p.topics.join(", "));
          setMedia(p.media);
        }
        setState("ready");
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 404) {
          setIsCreator(false);
          setState("ready");
        } else {
          setState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [postId]);

  // Revoke object URLs on unmount.
  useEffect(() => {
    return () => {
      pending.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFiles = useCallback(
    (files: FileList | null) => {
      if (!files) return;
      setError(null);
      const next: PendingFile[] = [];
      const total = existingMedia.length + pending.length;
      for (const file of Array.from(files)) {
        if (total + next.length >= CREATOR_MAX_MEDIA) {
          setError(`A post can have at most ${CREATOR_MAX_MEDIA} media items.`);
          break;
        }
        const result = validateCreatorMedia(file);
        if (!result.ok) {
          setError(result.error);
          continue;
        }
        // Composition rules match the backend publish gate — a video
        // post is standalone; image posts hold 1-10 images.
        const mix = canAddMediaToPost(
          [
            ...existingMedia.map((m) => m.type),
            ...pending.map((p) => p.kind),
            ...next.map((p) => p.kind),
          ],
          result.kind,
        );
        if (!mix.ok) {
          setError(mix.error);
          continue;
        }
        next.push({
          file,
          kind: result.kind,
          previewUrl: URL.createObjectURL(file),
        });
      }
      if (next.length) setPending((prev) => [...prev, ...next]);
    },
    [existingMedia, pending],
  );

  const removePending = (index: number) => {
    setPending((prev) => {
      URL.revokeObjectURL(prev[index].previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const removeExisting = async (media: CreatorPostMedia) => {
    if (!post) return;
    try {
      await deleteCreatorPostMedia(post.id, media.id);
      setMedia(mediaOrderRef.current.filter((m) => m.id !== media.id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not remove media.");
    }
  };

  const moveExisting = (index: number, dir: -1 | 1) => {
    const prev = mediaOrderRef.current;
    const j = index + dir;
    if (j < 0 || j >= prev.length) return;
    const copy = [...prev];
    [copy[index], copy[j]] = [copy[j], copy[index]];
    orderDirty.current = true;
    setMedia(copy);
  };

  const searchPlaces = useCallback(async (q: string) => {
    setPlaceQuery(q);
    if (q.trim().length < 2) {
      setPlaceResults([]);
      return;
    }
    setSearchingPlaces(true);
    setPlaceResults(await searchLocations(q));
    setSearchingPlaces(false);
  }, []);

  const pickPlace = (r: GeoSearchResult) => {
    setLocation({
      latitude: r.lat,
      longitude: r.lon,
      city: r.city ?? null,
      state: r.state ?? null,
      country: r.country ?? null,
    });
    if (!locationLabel.trim()) {
      const label = [r.city, r.state].filter(Boolean).join(", ");
      if (label) setLocationLabel(label);
    }
    setPlaceQuery("");
    setPlaceResults([]);
  };

  /** Create-or-update the draft, upload pending files, persist order. */
  async function saveDraft(): Promise<CreatorPost | null> {
    const topicsList = topics
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean)
      .slice(0, 10);
    const meta = {
      caption: caption.trim() || null,
      locationLabel: locationLabel.trim() || null,
      // null clears a previously-set area on update; posts without a
      // structured area simply never appear in Nearby.
      location,
      topics: topicsList,
    };

    let current = post;
    if (!current) {
      const { post: created } = await createCreatorPost(meta);
      current = created;
      setPost(created);
    } else {
      const { post: updated } = await updateCreatorPost(current.id, meta);
      current = updated;
      setPost(updated);
    }

    // Upload pending files sequentially (order = selection order).
    for (const p of pending) {
      setUploading(p.file.name);
      const { media } = await uploadCreatorPostMedia(current.id, p.file);
      setMedia([...mediaOrderRef.current, media as CreatorPostMedia]);
    }
    setPending([]);
    setUploading(null);

    // Refetch for authoritative media ids/order, then persist any
    // manual reordering the user applied to existing items.
    const { post: fresh } = await getMyCreatorPost(current.id);
    setPost(fresh);
    if (orderDirty.current && fresh.media.length > 1) {
      // mediaOrderRef holds the user's desired order; map it to the
      // fresh ids by matching url+type (ids are stable per upload).
      const desired = mediaOrderRef.current;
      const idByKey = new Map(
        fresh.media.map((m) => [`${m.type}:${m.url}`, m.id]),
      );
      const orderedIds = desired
        .map((m) => idByKey.get(`${m.type}:${m.url}`))
        .filter((x): x is string => Boolean(x));
      if (orderedIds.length === fresh.media.length) {
        const { post: reordered } = await reorderCreatorPostMedia(
          current.id,
          orderedIds,
        );
        setPost(reordered);
        setMedia(reordered.media);
      } else {
        setMedia(fresh.media);
      }
      orderDirty.current = false;
    } else {
      setMedia(fresh.media);
    }
    return fresh;
  }

  async function handlePublish() {
    setPublishing(true);
    setError(null);
    // Composition gate — mirrors the backend publish rule. A legacy
    // draft could still hold video+images; catch it locally first.
    const kinds = [
      ...existingMedia.map((m) => m.type),
      ...pending.map((p) => p.kind),
    ];
    if (kinds.includes("VIDEO") && kinds.includes("IMAGE")) {
      setError(
        "A video post can't contain photos — remove the video or the photos to publish.",
      );
      setPublishing(false);
      return;
    }
    try {
      const saved = await saveDraft();
      if (!saved) return;
      await publishCreatorPost(saved.id);
      router.push("/creator/posts");
      router.refresh();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Could not publish this post.",
      );
      setPublishing(false);
    }
  }

  async function handleSaveDraft() {
    setPublishing(true);
    setError(null);
    try {
      await saveDraft();
      router.push("/creator/posts");
      router.refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not save draft.");
      setPublishing(false);
    }
  }

  if (state === "loading") {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-surface-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-surface-muted" />
      </div>
    );
  }

  if (isCreator === false) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">
          You need a creator profile before publishing.
        </p>
        <Link
          href="/creator"
          className="mt-4 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Set up Creator Studio
        </Link>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">Couldn&rsquo;t load the composer.</p>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Try again
        </button>
      </div>
    );
  }

  const totalMedia = existingMedia.length + pending.length;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link
          href="/creator/posts"
          className="rounded-md p-1.5 text-muted transition-colors hover:text-foreground"
          aria-label="Back to posts"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <h1 className="text-xl font-bold text-foreground">
          {postId ? "Edit draft" : "New post"}
        </h1>
      </div>

      {/* Media picker */}
      <section className="rounded-xl border border-border bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Media</h2>
          <span className="text-xs text-muted">
            {totalMedia}/{CREATOR_MAX_MEDIA} · video or images
          </span>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-3 flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border py-8 text-sm text-muted transition-colors hover:border-accent hover:text-foreground"
        >
          <UploadSimple size={24} aria-hidden="true" />
          Add photos or a video
          <span className="text-xs">
            1 video alone or up to {CREATOR_MAX_MEDIA} photos · video 100 MB ·
            image 10 MB
          </span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={CREATOR_MEDIA_ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {/* Existing (already uploaded) media */}
        {existingMedia.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {existingMedia.map((m, i) => (
              <div
                key={m.id}
                className="group relative aspect-square overflow-hidden rounded-lg bg-black"
              >
                {m.type === "VIDEO" ? (
                  <video
                    src={m.url}
                    poster={m.thumbnailUrl ?? undefined}
                    className="h-full w-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.url}
                    alt={m.altText ?? ""}
                    className="h-full w-full object-cover"
                  />
                )}
                <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {i + 1}
                </span>
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent p-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => moveExisting(i, -1)}
                    disabled={i === 0}
                    className="rounded bg-black/50 p-1 text-white disabled:opacity-30"
                    aria-label="Move earlier"
                  >
                    <CaretLeft size={12} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveExisting(i, 1)}
                    disabled={i === existingMedia.length - 1}
                    className="rounded bg-black/50 p-1 text-white disabled:opacity-30"
                    aria-label="Move later"
                  >
                    <CaretRight size={12} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeExisting(m)}
                    className="rounded bg-black/50 p-1 text-white"
                    aria-label="Remove"
                  >
                    <Trash size={12} weight="bold" />
                  </button>
                </div>
                {m.type === "VIDEO" && (
                  <FileVideo
                    size={14}
                    className="absolute right-1 top-1 text-white drop-shadow"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Pending (not yet uploaded) media */}
        {pending.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {pending.map((p, i) => (
              <div
                key={`${p.file.name}-${i}`}
                className="group relative aspect-square overflow-hidden rounded-lg bg-black"
              >
                {p.kind === "VIDEO" ? (
                  <video
                    src={p.previewUrl}
                    className="h-full w-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.previewUrl}
                    alt={p.file.name}
                    className="h-full w-full object-cover"
                  />
                )}
                <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {existingMedia.length + i + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removePending(i)}
                  className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                  aria-label="Remove"
                >
                  <X size={12} weight="bold" />
                </button>
                {p.kind === "VIDEO" && (
                  <FileVideo
                    size={14}
                    className="absolute bottom-1 right-1 text-white drop-shadow"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {uploading && (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            Uploading {uploading}…
          </p>
        )}
      </section>

      {/* Caption & metadata */}
      <section className="space-y-4 rounded-xl border border-border bg-surface p-4">
        <div>
          <label
            htmlFor="post-caption"
            className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
          >
            Caption
          </label>
          <textarea
            id="post-caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Tell your audience about this post…"
            maxLength={CREATOR_CAPTION_MAX}
            rows={4}
            className="w-full resize-none rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
          />
          <p className="mt-1 text-right text-xs text-muted">
            {caption.length}/{CREATOR_CAPTION_MAX}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="post-location"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Location <span className="normal-case text-muted/70">(optional)</span>
            </label>
            <input
              id="post-location"
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder="e.g. Nairobi, Kenya"
              maxLength={120}
              className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
            />

            {/* Structured area — makes the post eligible for Nearby
                matching. City-level pick only; shoppers never see
                coordinates. */}
            <div className="relative mt-2">
              <MagnifyingGlass
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={placeQuery}
                onChange={(e) => void searchPlaces(e.target.value)}
                placeholder="Pick a city/area so Nearby shoppers find this post"
                aria-label="Search for the post's general area"
                className="w-full rounded-md border border-dashed border-border bg-background py-2 pl-8 pr-3 text-xs text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
              />
              {searchingPlaces && (
                <div className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              )}
              {placeResults.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-md border border-border bg-surface shadow-lg">
                  {placeResults.map((r) => (
                    <li key={`${r.lat},${r.lon}`}>
                      <button
                        type="button"
                        onClick={() => pickPlace(r)}
                        className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-surface-muted"
                      >
                        <MapPin size={13} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                        <span className="line-clamp-2 text-xs text-foreground">
                          {r.displayName}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {location ? (
              <p className="mt-2 flex items-center justify-between gap-2 rounded-md border border-accent/30 bg-accent-soft px-2.5 py-1.5 text-xs text-foreground">
                <span className="flex min-w-0 items-center gap-1.5">
                  <MapPin size={12} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
                  <span className="truncate">
                    {[location.city, location.state, location.country]
                      .filter(Boolean)
                      .join(", ") || "Area picked"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setLocation(null)}
                  aria-label="Remove location"
                  className="shrink-0 text-muted transition-colors hover:text-foreground"
                >
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-muted">
                Without a picked area this post only shows in Window Shop
                and Following — Nearby needs a general place.
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="post-topics"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted"
            >
              Topics <span className="normal-case text-muted/70">(optional)</span>
            </label>
            <input
              id="post-topics"
              type="text"
              value={topics}
              onChange={(e) => setTopics(e.target.value)}
              placeholder="food, travel, behind-the-scenes"
              className="w-full rounded-md border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </section>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-400">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => void handleSaveDraft()}
          disabled={publishing || totalMedia === 0}
          className="rounded-md border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save draft
        </button>
        <button
          type="button"
          onClick={() => void handlePublish()}
          disabled={publishing || totalMedia === 0}
          className="flex items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {publishing ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-foreground border-t-transparent" />
          ) : (
            <PaperPlaneTilt size={15} weight="fill" aria-hidden="true" />
          )}
          {publishing ? "Publishing…" : "Publish"}
        </button>
      </div>
      {totalMedia === 0 && (
        <p className="text-center text-xs text-muted">
          Add at least one photo or video to publish.
        </p>
      )}
    </div>
  );
}
