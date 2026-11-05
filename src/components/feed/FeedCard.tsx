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
import {
  MapPin,
  SpeakerHigh,
  SpeakerSlash,
  ArrowRight,
  Tag,
  Heart,
  ChatCircle,
  ShareFat,
  Play,
  Check,
} from "@phosphor-icons/react";
import type { FeedCard as FeedCardData } from "@/lib/discovery-api";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";

function priceLabel(card: FeedCardData): string {
  if (card.type === "SERVICE" && card.servicePricingType === "STARTING_FROM") {
    return card.price ? `from ${card.currency} ${card.price}` : "Starting price on request";
  }
  if (card.price == null) return "Price on request";
  const base = `${card.currency} ${card.price}`;
  return card.negotiable ? `${base} · negotiable` : base;
}

export function FeedCard({ card }: { card: FeedCardData }) {
  const { status } = useAuth();
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [shared, setShared] = useState(false);

  // Autoplay/pause on visibility — browser allows muted autoplay only.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          video.play().catch(() => setPaused(true));
        } else {
          video.pause();
          setPaused(true);
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setPaused(false);
    } else {
      video.pause();
      setPaused(true);
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/listings/${card.slug}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: card.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShared(true);
      setTimeout(() => setShared(false), 1600);
    } catch {
      /* user dismissed the share sheet */
    }
  };

  const locationLabel = card.location?.city ?? null;
  const distanceBadge =
    card.distanceKm !== undefined ? `${card.distanceKm} km away` : null;

  return (
    <article
      className="relative flex h-full w-full snap-start items-center justify-center overflow-hidden bg-black"
      aria-label={`${card.title} — ${card.store.name}`}
    >
      {/* Primary video — full-bleed; tap toggles play/pause. */}
      <video
        ref={videoRef}
        src={card.video.url}
        poster={card.video.thumbnailUrl ?? undefined}
        className="h-full w-full object-cover"
        muted={muted}
        loop
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.duration) setProgress(v.currentTime / v.duration);
        }}
      />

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

      {/* Distance badge — top-left. */}
      {distanceBadge && (
        <span className="absolute left-4 top-4 z-10 inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
          <MapPin size={12} weight="fill" />
          {distanceBadge}
        </span>
      )}

      {/* Right action rail — like/comment/more are Phase 3 placeholders;
          share is functional today. */}
      <div className="absolute bottom-28 right-3 z-10 flex flex-col items-center gap-5">
        <button
          type="button"
          aria-label="Like listing"
          onClick={() => {
            if (status !== "authenticated") setAuthPrompt("like listings");
          }}
          className="flex flex-col items-center gap-1 text-white transition-opacity hover:opacity-80"
        >
          <Heart size={26} />
        </button>
        <button
          type="button"
          aria-label="Comment on listing"
          onClick={() => {
            if (status !== "authenticated") setAuthPrompt("comment on listings");
          }}
          className="flex flex-col items-center gap-1 text-white transition-opacity hover:opacity-80"
        >
          <ChatCircle size={26} />
        </button>
        <button
          type="button"
          aria-label="Share listing"
          onClick={share}
          className="flex flex-col items-center gap-1 text-white transition-opacity hover:opacity-80"
        >
          {shared ? (
            <Check size={26} weight="bold" />
          ) : (
            <ShareFat size={26} />
          )}
          <span className="text-[11px] font-medium">
            {shared ? "Copied" : "Share"}
          </span>
        </button>
      </div>

      {/* Mute toggle — minimal control, stays out of the way */}
      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        aria-label={muted ? "Unmute video" : "Mute video"}
        className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
      >
        {muted ? <SpeakerSlash size={20} /> : <SpeakerHigh size={20} />}
      </button>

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
      </div>

      {/* Progress bar — bottom edge (screen 7 style). */}
      <div className="absolute inset-x-0 bottom-0 z-10 h-1 bg-progress-inactive">
        <div
          className="h-full bg-accent transition-[width] duration-150"
          style={{ width: `${Math.min(progress, 1) * 100}%` }}
        />
      </div>

      <AuthPromptSheet
        open={authPrompt !== null}
        onClose={() => setAuthPrompt(null)}
        action={authPrompt ?? undefined}
      />
    </article>
  );
}
