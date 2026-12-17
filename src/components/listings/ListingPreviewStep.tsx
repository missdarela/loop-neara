"use client";

/**
 * Create Listing — Screen 7: "Ready to publish?"
 *
 * Final review of the accumulated wizard draft, then a single
 * PATCH /api/listings/:id carries every field plus status: PUBLISHED —
 * the backend runs the full publish gate (video, location, condition/
 * pricing-type rules) and is the source of truth.
 *
 * The draft listing row + its video are created earlier (Screen 3
 * uploads on select), so this step only sends fields, never media.
 */

import {
  CheckCircle,
  CurrencyNgn,
  Images,
  ListBullets,
  MapPin,
  NotePencil,
  Package,
  Play,
  Plus,
  Storefront,
  Tag,
  TextT,
  Warning,
  type Icon,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  MAX_IMAGES_PER_LISTING,
  MIN_IMAGES_PER_LISTING,
} from "@/lib/listing-image";
import {
  MAX_VIDEOS_PER_LISTING,
  MAX_VIDEO_SECONDS,
  MIN_VIDEO_SECONDS,
} from "@/lib/listing-video";
import {
  updateListing,
  type ListingDraft,
  type UpdateListingPayload,
} from "@/lib/listings-api";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 8;

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
};

const CONDITION_LABELS: Record<string, string> = {
  NEW: "New",
  PRE_OWNED: "Pre-owned",
  USED: "Used",
  LIKE_NEW: "Like new",
  FAIRLY_USED: "Fairly used",
  REFURBISHED: "Refurbished",
};

const GARMENT_CONDITION_LABELS: Record<string, string> = {
  LIKE_NEW: "Like new",
  GOOD: "Good",
  FAIR: "Fair",
};

const OFFER_TYPE_LABELS: Record<string, string> = {
  READY_TO_WEAR: "Ready-to-Wear",
  MADE_TO_FIT: "Made-to-Fit",
  FABRIC: "Fabric",
  CUSTOM_DESIGN: "Custom Design",
};

const PRICING_TYPE_LABELS: Record<string, string> = {
  FIXED_PRICE: "Fixed price",
  STARTING_PRICE: "Starting price",
};

const AVAILABILITY_LABELS: Record<string, string> = {
  AVAILABLE: "Available",
  ON_ORDER: "On order",
  LIMITED_AVAILABILITY: "Limited availability",
  OUT_OF_STOCK: "Out of stock",
};

const PRICING_LABELS: Record<string, string> = {
  FIXED: "Fixed price",
  STARTING_FROM: "Starting from",
};

function formatDisplayPrice(price: string, currency: string): string {
  const num = parseFloat(price);
  if (!Number.isFinite(num)) return "";
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);
  return `${symbol}${formatted}`;
}

/** One review row: icon + label + value + Edit link to its step. */
function ReviewRow({
  icon: IconComponent,
  label,
  value,
  sub,
  editHref,
  missing,
}: {
  icon: Icon;
  label: string;
  value: string;
  sub?: string;
  editHref: string;
  missing?: boolean;
}) {
  const router = useRouter();
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border p-4 transition-colors ${
        missing ? "border-danger/40 bg-danger/5" : "border-border bg-surface"
      }`}
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted/10"
      >
        <IconComponent size={18} className="text-muted" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          {label}
        </p>
        <p
          className={`mt-0.5 text-sm font-medium ${
            missing ? "text-danger" : "text-foreground"
          }`}
        >
          {value}
        </p>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      <button
        type="button"
        onClick={() => router.push(editHref)}
        aria-label={`Edit ${label}`}
        className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Edit
      </button>
    </div>
  );
}

export function ListingPreviewStep() {
  const router = useRouter();
  const { draft, resetDraft } = useCreateListing();
  const isProduct = draft.type === "PRODUCT";
  /** Live <video> elements keyed by draft video id — one preview at a time. */
  const videoEls = useRef(new Map<string, HTMLVideoElement>());

  const [playingId, setPlayingId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);
  const [published, setPublished] = useState<{
    slug: string;
    title: string;
    price: string;
    /** Cover media — video URL for VIDEO listings, image URL for IMAGE. */
    videoUrl: string | null;
    imageUrl: string | null;
    negotiable: boolean;
  } | null>(null);

  // ---------- validation ----------

  const priceNum = parseFloat(draft.price);
  const hasValidPrice = draft.price.trim() !== "" && Number.isFinite(priceNum) && priceNum > 0;
  const hasLocation =
    draft.location != null &&
    draft.location.latitude != null &&
    draft.location.longitude != null;
  const isImageListing = draft.mediaMode === "IMAGE";

  // Primary-format requirements (mediaMode) — the OTHER kind is
  // optional supplementary media on both formats.
  const videos = draft.videos;
  const images = draft.images;
  const allVideosUploaded =
    videos.length > 0 &&
    videos.every(
      (v) => v.uploadStatus === "uploaded" && v.uploadedVideoId && v.url,
    );
  const durationsValid = videos.every(
    (v) =>
      v.durationSeconds != null &&
      v.durationSeconds >= MIN_VIDEO_SECONDS &&
      v.durationSeconds <= MAX_VIDEO_SECONDS,
  );

  const allImagesUploaded =
    images.length >= MIN_IMAGES_PER_LISTING &&
    images.length <= MAX_IMAGES_PER_LISTING &&
    images.every(
      (i) => i.uploadStatus === "uploaded" && i.uploadedImageId && i.url,
    );
  // Supplementary photos on a VIDEO listing — any count 1–10, all uploaded.
  const supplementaryImagesOk =
    images.length <= MAX_IMAGES_PER_LISTING &&
    images.every(
      (i) => i.uploadStatus === "uploaded" && i.uploadedImageId && i.url,
    );

  /** Missing-field issues with the step that fixes them. */
  const missing: { label: string; href: string }[] = [];
  if (isImageListing) {
    if (images.length < MIN_IMAGES_PER_LISTING)
      missing.push({
        label: `at least ${MIN_IMAGES_PER_LISTING} images`,
        href: "/listings/new/images",
      });
    else if (images.length > MAX_IMAGES_PER_LISTING)
      missing.push({
        label: `no more than ${MAX_IMAGES_PER_LISTING} images`,
        href: "/listings/new/images",
      });
    else if (!allImagesUploaded)
      missing.push({
        label: "all images to finish uploading (fix or remove failures)",
        href: "/listings/new/images",
      });
    // Supplementary videos are optional but must satisfy the same rules.
    if (videos.length > MAX_VIDEOS_PER_LISTING || (videos.length > 0 && (!allVideosUploaded || !durationsValid)))
      missing.push({
        label: "supplementary videos to finish uploading or be removed",
        href: "/listings/new/images",
      });
  } else {
    if (videos.length === 0)
      missing.push({ label: "at least one video", href: "/listings/new/video" });
    else if (videos.length > MAX_VIDEOS_PER_LISTING)
      missing.push({
        label: `no more than ${MAX_VIDEOS_PER_LISTING} videos`,
        href: "/listings/new/video",
      });
    else if (!allVideosUploaded)
      missing.push({
        label: "all videos to finish uploading (fix or remove failures)",
        href: "/listings/new/video",
      });
    else if (!durationsValid)
      missing.push({
        label: "videos between 30 seconds and 3 minutes",
        href: "/listings/new/video",
      });
    // Supplementary photos are optional but must satisfy the same rules.
    if (images.length > 0 && !supplementaryImagesOk)
      missing.push({
        label: "supplementary photos to finish uploading or be removed",
        href: "/listings/new/video",
      });
  }
  if (!draft.categoryId) missing.push({ label: "a category", href: "/listings/new/category" });
  if (!draft.title.trim()) missing.push({ label: "a title", href: "/listings/new/details" });
  if (!draft.description.trim()) missing.push({ label: "a description", href: "/listings/new/details" });
  if (isProduct && !draft.offerType)
    missing.push({ label: "an offer type", href: "/listings/new/options" });
  if (!draft.attributes || Object.keys(draft.attributes).length === 0) {
    // Attributes are optional — but FABRIC needs a unit and
    // made-to-fit/custom need a fabric source to publish.
    if (isProduct && draft.offerType === "FABRIC" && !draft.attributes?.fabric?.unit)
      missing.push({ label: "a fabric price unit", href: "/listings/new/options" });
    if (
      isProduct &&
      (draft.offerType === "MADE_TO_FIT" || draft.offerType === "CUSTOM_DESIGN") &&
      !draft.attributes?.madeToFit?.fabricSource
    )
      missing.push({ label: "who supplies the fabric", href: "/listings/new/options" });
  }
  if (!hasValidPrice) missing.push({ label: "a price", href: "/listings/new/price" });
  if (isProduct && !draft.condition)
    missing.push({ label: "a condition", href: "/listings/new/price" });
  if (isProduct && !draft.pricingType)
    missing.push({ label: "a pricing type", href: "/listings/new/price" });
  if (!isProduct && !draft.servicePricingType)
    missing.push({ label: "a pricing type", href: "/listings/new/price" });
  if (!hasLocation) missing.push({ label: "a location", href: "/listings/new/location" });

  const canPublish = missing.length === 0 && !publishing;

  // ---------- publish ----------

  async function handlePublish() {
    if (publishing) return;
    setPublishError(null);

    if (missing.length > 0) {
      setShowMissing(true);
      return;
    }

    // listingId exists whenever media uploaded — guard anyway since the
    // PATCH targets it.
    if (!draft.listingId) {
      setPublishError(
        "This listing hasn't been saved yet. Go back to the media step and try again.",
      );
      return;
    }

    setPublishing(true);
    try {
      const payload: UpdateListingPayload = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        type: draft.type,
        price: priceNum,
        currency: draft.currency,
        negotiable: draft.negotiable,
        condition: isProduct ? draft.condition : null,
        garmentCondition:
          isProduct && draft.condition === "PRE_OWNED"
            ? draft.garmentCondition
            : null,
        offerType: isProduct ? (draft.offerType ?? null) : null,
        pricingType: isProduct ? (draft.pricingType ?? null) : null,
        availability: draft.availability,
        attributes: draft.attributes ?? null,
        servicePricingType: isProduct ? null : draft.servicePricingType,
        categoryId: draft.categoryId ?? undefined,
        listingMode: isProduct ? draft.listingMode : undefined,
        discoveryRadiusKm: draft.discoveryRadiusKm,
        // Persist the wizard order — index 0 becomes cover/primary media.
        // Both kinds may coexist: videos are primary on VIDEO listings,
        // images are primary on IMAGE listings.
        imageOrder: images
          .filter((i) => i.uploadedImageId)
          .map((i) => i.uploadedImageId!),
        videoOrder: videos
          .filter((v) => v.uploadedVideoId)
          .map((v) => v.uploadedVideoId!),
        status: "PUBLISHED",
      };
      if (draft.location) {
        payload.location = {
          addressLine: draft.location.addressLine,
          city: draft.location.city,
          state: draft.location.state,
          country: draft.location.country,
          latitude: draft.location.latitude ?? undefined,
          longitude: draft.location.longitude ?? undefined,
        };
      }

      const listing: ListingDraft = await updateListing(draft.listingId, payload);

      // Snapshot what the success panel needs before clearing the draft.
      // Media url is the hosted Cloudinary URL — survives resetDraft's
      // object-URL revocation.
      setPublished({
        slug: listing.slug,
        title: listing.title,
        price: formatDisplayPrice(draft.price, draft.currency),
        videoUrl: isImageListing ? null : (videos[0]?.url ?? null),
        imageUrl: isImageListing ? (images[0]?.url ?? null) : null,
        negotiable: draft.negotiable,
      });
      resetDraft();
    } catch (err) {
      // Draft stays intact — the vendor can fix and retry.
      if (err instanceof ApiError) {
        if (err.status === 401 || err.status === 403) {
          setPublishError("Your session expired. Sign in again, then retry.");
        } else {
          setPublishError(err.message);
        }
      } else {
        setPublishError("Something went wrong. Please try again.");
      }
    } finally {
      setPublishing(false);
    }
  }

  // ---------- success state ----------

  if (published) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center px-5 py-10 text-center">
        <span
          aria-hidden="true"
          className="flex h-20 w-20 items-center justify-center rounded-full bg-accent-soft"
        >
          <CheckCircle size={44} weight="fill" className="text-accent" />
        </span>
        <h1 className="mt-5 text-3xl font-bold tracking-tight">
          Your listing is live! <span aria-hidden="true">🎉</span>
        </h1>
        <p className="mt-2 text-sm text-muted">
          Your listing has been published successfully. It&apos;s now visible
          to nearby shoppers.
        </p>

        {/* Compact preview of the published listing */}
        <div className="mt-6 flex w-full items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left">
          {published.videoUrl && (
            <video
              src={published.videoUrl}
              muted
              playsInline
              preload="metadata"
              aria-label="Published listing video thumbnail"
              className="h-20 w-16 shrink-0 rounded-xl bg-black object-cover"
            />
          )}
          {published.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- small hosted thumbnail
            <img
              src={published.imageUrl}
              alt="Published listing cover image"
              className="h-20 w-16 shrink-0 rounded-xl bg-surface-muted object-cover"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {published.title}
            </p>
            <p className="mt-0.5 text-sm font-bold text-foreground">
              {published.price}
            </p>
            {published.negotiable && (
              <span className="mt-1 inline-block rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
                Negotiable
              </span>
            )}
          </div>
        </div>

        <div className="mt-8 flex w-full flex-col gap-3">
          <button
            type="button"
            onClick={() => router.push(`/listings/${published.slug}`)}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent py-3.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            View your listing
          </button>
          <button
            type="button"
            onClick={() => router.push("/listings/new")}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-border bg-surface py-3.5 text-sm font-bold text-foreground transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Plus size={16} weight="bold" aria-hidden="true" />
            Create another listing
          </button>
          <button
            type="button"
            onClick={() => router.push("/sell")}
            className="flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Storefront size={16} aria-hidden="true" />
            Go to my listings
          </button>
        </div>
      </div>
    );
  }

  // ---------- review state ----------

  const locationText = draft.location
    ? [draft.location.city, draft.location.state, draft.location.country]
        .filter(Boolean)
        .join(", ") ||
      draft.location.addressLine ||
      "Location set"
    : "Not set";
  const radiusText =
    draft.discoveryRadiusKm === null || draft.discoveryRadiusKm === undefined
      ? "Anywhere"
      : `Within ${draft.discoveryRadiusKm} km`;

  function togglePlay(videoId: string) {
    const el = videoEls.current.get(videoId);
    if (!el) return;
    if (el.paused) {
      for (const [id, other] of videoEls.current) {
        if (id !== videoId && !other.paused) other.pause();
      }
      void el.play();
    } else {
      el.pause();
    }
  }

  return (
    <ListingWizardShell
      step={STEP}
      title="Ready to publish?"
      subtitle="Review your listing before it goes live."
      backHref="/listings/new/location"
      backLabel="Back to location"
      onNext={handlePublish}
      nextDisabled={!canPublish}
      nextDisabledHint={
        publishing
          ? "Publishing your listing..."
          : "Complete the missing items before publishing."
      }
      nextLabel={publishing ? "Publishing..." : "Publish listing"}
      wide
    >
      {/* Missing-data callout */}
      {showMissing && missing.length > 0 && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4"
        >
          <Warning
            size={20}
            weight="fill"
            className="mt-0.5 shrink-0 text-danger"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-danger">
              Almost there. Your listing still needs:{" "}
              {missing.map((m) => m.label).join(", ")}.
            </p>
            <p className="mt-1 text-xs text-muted">
              Use the Edit actions below to fill in what&apos;s missing.
            </p>
          </div>
        </div>
      )}

      {/* Publish error */}
      {publishError && (
        <p
          role="alert"
          className="mt-5 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm font-medium text-danger"
        >
          {publishError}
        </p>
      )}

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,300px)_1fr]">
        {/* Left column — media + price. Both kinds may coexist:
            images are primary on IMAGE listings, videos on VIDEO ones. */}
        <div className="flex flex-col gap-4">
          {(isImageListing || images.length > 0) && (
            /* Images card — 2–10, first is Cover */
            <div className="rounded-2xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  <Images size={14} weight="fill" aria-hidden="true" />
                  Images · {images.length} of {MAX_IMAGES_PER_LISTING}
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/listings/new/images")}
                  aria-label="Edit images"
                  className="rounded-full px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  Edit
                </button>
              </div>
              {images.length > 0 ? (
                <ul className="mt-3 grid grid-cols-2 gap-2">
                  {images.map((image, index) => (
                    <li
                      key={image.id}
                      className={`relative overflow-hidden rounded-xl bg-surface-muted ${
                        index === 0 && images.length === 1 ? "col-span-2" : ""
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- local preview URLs need a plain img */}
                      <img
                        src={image.url || image.previewUrl || undefined}
                        alt={`Image ${index + 1}`}
                        className="aspect-square w-full object-cover"
                      />
                      {index === 0 && (
                        <span className="absolute left-2 top-2 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-foreground">
                          Cover
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-xl border border-danger/30 bg-danger/5 px-3 py-4 text-center text-xs font-medium text-danger">
                  No images added
                </p>
              )}
            </div>
          )}
          {(!isImageListing || videos.length > 0) && (
          /* Videos card — 1–3, first is Primary */
          <div className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                <Play size={14} weight="fill" aria-hidden="true" />
                Videos · {videos.length} of {MAX_VIDEOS_PER_LISTING}
              </p>
              <button
                type="button"
                onClick={() => router.push("/listings/new/video")}
                aria-label="Edit videos"
                className="rounded-full px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Edit
              </button>
            </div>
            {videos.length > 0 ? (
              <ul className="mt-3 grid grid-cols-2 gap-2">
                {videos.map((video, index) => {
                  const isPlaying = playingId === video.id;
                  return (
                    <li
                      key={video.id}
                      className={`relative overflow-hidden rounded-xl bg-black ${
                        index === 0 && videos.length === 1 ? "col-span-2" : ""
                      }`}
                    >
                      <video
                        ref={(el) => {
                          if (el) videoEls.current.set(video.id, el);
                          else videoEls.current.delete(video.id);
                        }}
                        src={video.url || video.previewUrl || undefined}
                        playsInline
                        preload="metadata"
                        onEnded={() =>
                          setPlayingId((p) => (p === video.id ? null : p))
                        }
                        onClick={() => togglePlay(video.id)}
                        aria-label={`Video ${index + 1} preview`}
                        className="aspect-[9/16] w-full cursor-pointer object-cover"
                      />
                      {!isPlaying && (
                        <button
                          type="button"
                          onClick={() => togglePlay(video.id)}
                          aria-label={`Play video ${index + 1}`}
                          className="absolute inset-0 flex items-center justify-center bg-black/20"
                        >
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/60">
                            <Play size={18} weight="fill" color="#ffffff" />
                          </span>
                        </button>
                      )}
                      {index === 0 && (
                        <span className="absolute left-2 top-2 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-foreground">
                          Primary
                        </span>
                      )}
                      {video.durationSeconds != null && (
                        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
                          {Math.floor(video.durationSeconds / 60)}:
                          {String(Math.floor(video.durationSeconds % 60)).padStart(2, "0")}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-danger/30 bg-danger/5 px-3 py-4 text-center text-xs font-medium text-danger">
                No videos added
              </p>
            )}
          </div>
          )}

          {/* Price card */}
          <ReviewRow
            icon={CurrencyNgn}
            label="Price"
            value={
              hasValidPrice
                ? formatDisplayPrice(draft.price, draft.currency)
                : "Not set"
            }
            sub={draft.negotiable ? "Negotiable" : undefined}
            editHref="/listings/new/price"
            missing={!hasValidPrice}
          />
        </div>

        {/* Right column — details */}
        <div className="flex flex-col gap-3">
          <ReviewRow
            icon={Package}
            label="What are you offering?"
            value={
              isProduct
                ? (OFFER_TYPE_LABELS[draft.offerType ?? ""] ?? "Product")
                : "Fashion service"
            }
            sub={
              isProduct
                ? draft.offerType === "FABRIC"
                  ? "Fabric sold by unit."
                  : draft.offerType === "MADE_TO_FIT" ||
                      draft.offerType === "CUSTOM_DESIGN"
                    ? "Made or customised for the customer."
                    : "Finished pieces sold as they are."
                : "A service that can be booked."
            }
            editHref="/listings/new/options"
          />
          <ReviewRow
            icon={Tag}
            label="Details & availability"
            value={AVAILABILITY_LABELS[draft.availability] ?? draft.availability}
            sub={
              draft.attributes && Object.keys(draft.attributes).length > 0
                ? "Custom details added"
                : "Availability only"
            }
            editHref="/listings/new/options"
          />
          <ReviewRow
            icon={Tag}
            label="Category"
            value={draft.categoryName ?? "Not set"}
            editHref="/listings/new/category"
            missing={!draft.categoryId}
          />
          <ReviewRow
            icon={TextT}
            label="Title"
            value={draft.title.trim() || "Not set"}
            editHref="/listings/new/details"
            missing={!draft.title.trim()}
          />
          <ReviewRow
            icon={ListBullets}
            label="Description"
            value={draft.description.trim() || "Not set"}
            editHref="/listings/new/details"
            missing={!draft.description.trim()}
          />
          {isProduct ? (
            <ReviewRow
              icon={NotePencil}
              label="Condition"
              value={
                draft.condition
                  ? (CONDITION_LABELS[draft.condition] ?? draft.condition) +
                    (draft.garmentCondition
                      ? ` · ${GARMENT_CONDITION_LABELS[draft.garmentCondition] ?? draft.garmentCondition}`
                      : "")
                  : "Not set"
              }
              sub={
                draft.pricingType
                  ? (PRICING_TYPE_LABELS[draft.pricingType] ?? draft.pricingType)
                  : undefined
              }
              editHref="/listings/new/price"
              missing={!draft.condition || !draft.pricingType}
            />
          ) : (
            <ReviewRow
              icon={NotePencil}
              label="Pricing"
              value={
                draft.servicePricingType
                  ? (PRICING_LABELS[draft.servicePricingType] ??
                    draft.servicePricingType)
                  : "Not set"
              }
              editHref="/listings/new/price"
              missing={!draft.servicePricingType}
            />
          )}
          <ReviewRow
            icon={MapPin}
            label="Location"
            value={locationText}
            sub={radiusText}
            editHref="/listings/new/location"
            missing={!hasLocation}
          />
        </div>
      </div>
    </ListingWizardShell>
  );
}
