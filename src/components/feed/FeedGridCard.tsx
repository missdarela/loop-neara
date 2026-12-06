"use client";

/**
 * Desktop/tablet grid card (screen 11) — poster-style tile. The video
 * plays muted on hover; the whole card links to the listing detail.
 */

import { useRef } from "react";
import Link from "next/link";
import { Images, MapPin, Play } from "@phosphor-icons/react";
import type { FeedCard as FeedCardData } from "@/lib/discovery-api";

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

export function FeedGridCard({ card }: { card: FeedCardData }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  return (
    <Link
      href={`/listings/${card.slug}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-border-strong"
      onMouseEnter={() => videoRef.current?.play().catch(() => {})}
      onMouseLeave={() => videoRef.current?.pause()}
    >
      <div className="relative aspect-[3/4] bg-black">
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
            <video
              ref={videoRef}
              src={card.video.url}
              poster={card.video.thumbnailUrl ?? undefined}
              className="h-full w-full object-cover"
              muted
              loop
              playsInline
              preload="metadata"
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
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h3 className="line-clamp-2 text-sm font-semibold text-foreground">
          {card.title}
        </h3>
        <p className="text-sm font-semibold text-accent">{priceLabel(card)}</p>
        <p className="mt-auto pt-1 text-xs text-muted">
          {card.store.name}
          {card.location?.city && ` · ${card.location.city}`}
        </p>
      </div>
    </Link>
  );
}
