"use client";

/**
 * Desktop/tablet grid card (screen 11) — poster-style tile. The video
 * plays muted on hover; the media + text link to the listing detail.
 * A compact engagement row (reaction / comments / save / share) sits
 * below the link so interactions never hijack navigation.
 */

import { useRef } from "react";
import Link from "next/link";
import { Images, MapPin, Play } from "@phosphor-icons/react";
import type { FeedCard as FeedCardData } from "@/lib/discovery-api";
import type { ReactionType } from "@/lib/engagement-api";
import { EngagementBar } from "@/components/engagement/EngagementBar";
import {
  VideoPlayer,
  type VideoPlayerHandle,
} from "@/components/media/VideoPlayer";
import { usePlaybackPrefs } from "@/components/media/playback-prefs";

function priceLabel(card: FeedCardData): string {
  if (card.type === "SERVICE" && card.servicePricingType === "STARTING_FROM") {
    return card.price
      ? `from ${card.currency} ${card.price}`
      : "Starting price on request";
  }
  if (card.price == null) return "Price on request";
  const base = `${card.currency} ${card.price}`;
  return card.negotiable ? `${base} · negotiable` : base;
}

export function FeedGridCard({
  card,
  viewer,
}: {
  card: FeedCardData;
  /** Batched viewer engagement state from /engagement/state. */
  viewer?: { reaction: ReactionType | null; saved: boolean } | null;
}) {
  const playerRef = useRef<VideoPlayerHandle>(null);
  const prefs = usePlaybackPrefs();

  return (
    <div
      className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-border-strong"
      onMouseEnter={() => {
        if (prefs.autoplayAllowed) playerRef.current?.play();
      }}
      onMouseLeave={() => playerRef.current?.pause()}
    >
      <Link
        href={`/listings/${card.slug}`}
        className="relative block aspect-[3/4] bg-black"
      >
        {card.mediaMode === "IMAGE" && card.images.length > 0 ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- hosted cover image */}
            <img
              src={card.images[0].url}
              alt={card.images[0].altText ?? card.title}
              className="h-full w-full object-cover"
            />
            <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
              <Images size={11} weight="fill" />
              {card.images.length}
            </span>
          </>
        ) : card.video ? (
          <>
            <VideoPlayer
              ref={playerRef}
              src={card.video.url}
              poster={card.video.thumbnailUrl ?? undefined}
              className="h-full w-full object-cover"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity group-hover:opacity-0">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur">
                <Play size={20} weight="fill" className="ml-0.5" />
              </span>
            </span>
          </>
        ) : null}
        {card.distanceKm !== undefined && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
            <MapPin size={11} weight="fill" />
            {card.distanceKm} km
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-1 p-3 pb-2">
        <Link href={`/listings/${card.slug}`} className="group/title">
          <h3 className="line-clamp-2 text-sm font-semibold text-foreground group-hover/title:text-accent">
            {card.title}
          </h3>
          <p className="text-sm font-semibold text-accent">
            {priceLabel(card)}
            {card.listingMode === "RENT" && (
              <span className="ml-1.5 rounded-full bg-accent-soft px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-accent">
                Rent
              </span>
            )}
          </p>
        </Link>
        <p className="text-xs text-muted">
          {card.store.name}
          {card.location?.city && ` · ${card.location.city}`}
        </p>
        <div className="mt-auto border-t border-border pt-2">
          <EngagementBar
            targetType="listing"
            targetId={card.id}
            shareUrl={`/listings/${card.slug}`}
            shareTitle={card.title}
            initialTotal={card.reactionCount}
            initialCommentCount={card.commentCount}
            viewer={viewer}
          />
        </div>
      </div>
    </div>
  );
}
