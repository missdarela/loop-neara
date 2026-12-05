"use client";

/**
 * Swipeable media carousel for creator posts — scroll-snap slides with
 * dot indicators and optional arrow controls. Used by both the mobile
 * feed card and the desktop grid card.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { CreatorFeedMedia } from "@/lib/creators-api";
import { sortCreatorMedia } from "@/lib/unified-feed";

export function MediaCarousel({
  media: rawMedia,
  className = "",
  showArrows = false,
}: {
  media: CreatorFeedMedia[];
  className?: string;
  showArrows?: boolean;
}) {
  const media = useMemo(() => sortCreatorMedia(rawMedia), [rawMedia]);
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);

  const goTo = useCallback((i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(i, media.length - 1));
    track.scrollTo({ left: clamped * track.clientWidth, behavior: "smooth" });
  }, [media.length]);

  // Track the active slide from scroll position.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const onScroll = () => {
      const i = Math.round(track.scrollLeft / track.clientWidth);
      setIndex((prev) => (prev === i ? prev : i));
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => track.removeEventListener("scroll", onScroll);
  }, []);

  if (media.length === 0) return null;

  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      <div
        ref={trackRef}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto no-scrollbar"
      >
        {media.map((m, i) => (
          <div
            key={`${m.url}-${i}`}
            className="relative h-full w-full shrink-0 snap-start"
          >
            {m.type === "VIDEO" ? (
              <video
                src={m.url}
                poster={m.thumbnailUrl ?? undefined}
                className="h-full w-full object-cover"
                muted
                loop
                playsInline
                preload="metadata"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={m.url}
                alt={m.altText ?? ""}
                className="h-full w-full object-cover"
                loading={i === 0 ? "eager" : "lazy"}
              />
            )}
          </div>
        ))}
      </div>

      {/* Slide indicators */}
      {media.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {media.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? "w-4 bg-white" : "w-1.5 bg-white/50"
              }`}
            />
          ))}
        </div>
      )}

      {/* Arrow controls (desktop grid) */}
      {showArrows && media.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={(e) => {
              e.preventDefault();
              goTo(index - 1);
            }}
            className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white backdrop-blur transition-opacity hover:bg-black/70 md:block"
          >
            <CaretLeft size={16} weight="bold" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={(e) => {
              e.preventDefault();
              goTo(index + 1);
            }}
            className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white backdrop-blur transition-opacity hover:bg-black/70 md:block"
          >
            <CaretRight size={16} weight="bold" />
          </button>
        </>
      )}
    </div>
  );
}
