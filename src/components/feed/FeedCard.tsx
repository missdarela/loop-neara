"use client";

/**
 * Window Shop feed card — one published listing's primary video, playable
 * in place (screens 1–2 / 7 of the design flow):
 *
 * - Full-bleed video; autoplays muted when ≥60% visible, pauses on exit.
 * - Tap toggles play/pause; a thin progress bar tracks position.
 * - Right action rail: like/comment/more are Phase 3 — visible but
 *   disabled placeholders; share works via navigator.share → clipboard.
 * - Bottom overlay links to /listings/[slug].
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MapPin,
  SpeakerHigh,
  SpeakerSlash,
  ArrowRight,
  CaretLeft,
  CaretRight,
  Tag,
  Play,
  ChatCircle,
} from "@phosphor-icons/react";
import type { FeedCard as FeedCardData } from "@/lib/discovery-api";
import type { ReactionType } from "@/lib/engagement-api";
import { EngagementBar } from "@/components/engagement/EngagementBar";
import {
  VideoPlayer,
  type VideoPlayerHandle,
} from "@/components/media/VideoPlayer";
import { useVisibleMedia } from "@/components/media/use-visible-media";
import { getStoredToken } from "@/lib/token-storage";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";

function priceLabel(card: FeedCardData): string {
  if (card.type === "SERVICE" && card.servicePricingType === "STARTING_FROM") {
    return card.price ? `from ${card.currency} ${card.price}` : "Starting price on request";
  }
  if (card.price == null) return "Price on request";
  const base = `${card.currency} ${card.price}`;
  return card.negotiable ? `${base} · negotiable` : base;
}

export function FeedCard({
  card,
  viewer,
  muted: mutedProp,
  onMutedChange,
}: {
  card: FeedCardData;
  /** Batched viewer engagement state from /engagement/state. */
  viewer?: { reaction: ReactionType | null; saved: boolean } | null;
  /** Controlled mute — when provided (theatre), the parent owns state
      so mute survives item changes. Uncontrolled elsewhere. */
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
}) {
  const router = useRouter();
  const [chatAuthPrompt, setChatAuthPrompt] = useState(false);
  const playerRef = useRef<VideoPlayerHandle>(null);
  const [internalMuted, setInternalMuted] = useState(true);
  const muted = mutedProp ?? internalMuted;
  const handleMutedChange = (m: boolean) => {
    setInternalMuted(m);
    onMutedChange?.(m);
  };
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const isImageCard = card.mediaMode === "IMAGE";
  const [imageIndex, setImageIndex] = useState(0);
  // Image cards: track visibility to drive the auto-advance slideshow.
  const [articleRef, cardVisible] = useVisibleMedia<HTMLElement>({
    threshold: 0.6,
    disabled: !isImageCard,
  });

  // Auto-advance every 4s while the card is on screen.
  useEffect(() => {
    if (!isImageCard || !cardVisible || card.images.length <= 1) return;
    const timer = window.setInterval(() => {
      setImageIndex((i) => (i + 1) % card.images.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isImageCard, cardVisible, card.images.length]);

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isPaused()) player.play();
    else player.pause();
  };

  const locationLabel = card.location?.city ?? null;
  const distanceBadge =
    card.distanceKm !== undefined ? `${card.distanceKm} km away` : null;

  return (
    <article
      ref={articleRef}
      className="relative flex h-full w-full snap-start items-center justify-center overflow-hidden bg-black"
      aria-label={`${card.title}, ${card.store.name}`}
    >
      {isImageCard ? (
        <>
          {/* Image slideshow — full-bleed; tap left/right thirds to navigate. */}
          {card.images.map((img, i) => (
            // eslint-disable-next-line @next/next/no-img-element -- hosted URLs, full-bleed cover
            <img
              key={img.url}
              src={img.url}
              alt={img.altText ?? `${card.title}, photo ${i + 1}`}
              aria-hidden={i !== imageIndex}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                i === imageIndex ? "opacity-100" : "opacity-0"
              }`}
            />
          ))}
          {card.images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() =>
                  setImageIndex((i) => (i - 1 + card.images.length) % card.images.length)
                }
                className="absolute inset-y-0 left-0 z-10 flex w-1/4 items-center justify-start pl-3"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur transition-opacity hover:opacity-100 focus-visible:opacity-100">
                  <CaretLeft size={18} weight="bold" />
                </span>
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() =>
                  setImageIndex((i) => (i + 1) % card.images.length)
                }
                className="absolute inset-y-0 right-0 z-10 flex w-1/4 items-center justify-end pr-3"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur transition-opacity hover:opacity-100 focus-visible:opacity-100">
                  <CaretRight size={18} weight="bold" />
                </span>
              </button>
              {/* Position dots — top-centre. */}
              <div className="absolute left-1/2 top-4 z-10 flex -translate-x-1/2 items-center gap-1.5">
                {card.images.map((_, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className={`h-1.5 rounded-full transition-all ${
                      i === imageIndex ? "w-4 bg-white" : "w-1.5 bg-white/50"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          {/* Primary video — full-bleed; tap toggles play/pause. Feed
              coordinator guarantees this is the only playing card. */}
          {card.video && (
            <VideoPlayer
              ref={playerRef}
              src={card.video.url}
              poster={card.video.thumbnailUrl ?? undefined}
              playbackId={`feed-listing-${card.id}`}
              coordinated
              className="h-full w-full object-cover"
              onClick={togglePlay}
              onPlayingChange={(playing) => setPaused(!playing)}
              onMutedChange={handleMutedChange}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration) setProgress(v.currentTime / v.duration);
              }}
            />
          )}

          {/* Paused indicator — centred play button. */}
          {paused && (
            <button
              type="button"
              aria-label="Play video"
              onClick={togglePlay}
              className="absolute inset-0 z-10 flex items-center justify-center"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-transform hover:scale-105">
                <Play size={28} weight="fill" className="ml-0.5" />
              </span>
            </button>
          )}
        </>
      )}

      {/* Distance badge — top-left. */}
      {distanceBadge && (
        <span className="absolute left-4 top-4 z-10 inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          <MapPin size={12} weight="fill" />
          {distanceBadge}
        </span>
      )}

      {/* Right action rail — reaction / comments / save / share. */}
      <div className="absolute bottom-28 right-3 z-10">
        <EngagementBar
          targetType="listing"
          targetId={card.id}
          shareUrl={`/listings/${card.slug}`}
          shareTitle={card.title}
          initialTotal={card.reactionCount}
          initialCommentCount={card.commentCount}
          viewer={viewer}
          variant="rail"
        />
      </div>

      {/* Mute toggle — video cards only */}
      {!isImageCard && (
        <button
          type="button"
          onClick={() => playerRef.current?.toggleMute()}
          aria-label={muted ? "Unmute video" : "Mute video"}
          className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
        >
          {muted ? <SpeakerSlash size={20} /> : <SpeakerHigh size={20} />}
        </button>
      )}

      {/* Bottom info overlay — tap to open listing detail */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 pb-6 pt-16 md:p-6 md:pb-8">
        <Link
          href={`/listings/${card.slug}`}
          className="pointer-events-auto group block max-w-lg"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
            {card.category.name}
            {card.type === "SERVICE" ? " · Service" : " · Product"}
          </p>
          <h2 className="mt-1 text-xl font-semibold leading-snug text-white md:text-2xl">
            {card.title}
          </h2>
          <p className="mt-1.5 flex items-center gap-1.5 text-base font-semibold text-accent md:text-lg">
            <Tag size={16} weight="fill" className="shrink-0" />
            {priceLabel(card)}
            {card.listingMode === "RENT" && (
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">
                For rent
              </span>
            )}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-white/75">
            <span className="font-medium text-white/90">{card.store.name}</span>
            {locationLabel && (
              <>
                <span aria-hidden>·</span>
                <MapPin size={14} className="shrink-0" />
                {locationLabel}
                {card.distanceKm !== undefined && (
                  <span className="text-white/60">· {card.distanceKm} km</span>
                )}
              </>
            )}
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-white/80 transition-colors group-hover:text-accent">
            View listing
            <ArrowRight
              size={16}
              className="transition-transform group-hover:translate-x-0.5"
            />
          </span>
        </Link>
        {/* Chat Vendor — reuses existing conversation via /messages/new. */}
        {card.store.canMessage && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!getStoredToken()) {
                setChatAuthPrompt(true);
                return;
              }
              router.push(
                `/messages/new?storeId=${encodeURIComponent(card.store.id)}&listingId=${encodeURIComponent(card.id)}`,
              );
            }}
            className="pointer-events-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/25"
          >
            <ChatCircle size={16} weight="fill" />
            Chat Vendor
          </button>
        )}
      </div>

      {/* Auth gate — anonymous shoppers prompted to sign in before
          messaging; returns them to this listing afterwards. */}
      <AuthPromptSheet
        open={chatAuthPrompt}
        onClose={() => setChatAuthPrompt(false)}
        action="message this shop"
        next={`/messages/new?storeId=${encodeURIComponent(card.store.id)}&listingId=${encodeURIComponent(card.id)}`}
      />

      {/* Progress bar — bottom edge (video cards only). */}
      {!isImageCard && (
        <div className="absolute inset-x-0 bottom-0 z-10 h-1 bg-progress-inactive">
          <div
            className="h-full bg-accent transition-[width] duration-150"
            style={{ width: `${Math.min(progress, 1) * 100}%` }}
          />
        </div>
      )}

    </article>
  );
}
