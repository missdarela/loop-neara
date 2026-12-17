"use client";

/**
 * Swipeable media carousel for creator posts — scroll-snap slides with
 * dot indicators and optional arrow controls.
 *
 * Playback modes (video slides only; images are unaffected):
 * - `coordinated` + `coordinatorId`: the ACTIVE slide's video registers
 *   with the feed PlaybackCoordinator — it plays (muted) only while its
 *   slide is active AND the card is the coordinator's active player.
 *   Slide changes re-register, so playback follows the swipe.
 * - `autoPlayActive`: standalone muted autoplay of the active slide when
 *   the carousel is ≥60% visible (post permalink).
 * - `hoverPlay`: the active slide plays on hover, pauses on leave
 *   (desktop grid tiles).
 *
 * A mute toggle is rendered whenever the carousel contains a video and
 * any playback mode is enabled; the muted state is shared across slides.
 * Tap toggles play/pause on the active slide for coordinated /
 * autoPlayActive carousels.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CaretLeft, CaretRight, Play, SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import type { CreatorFeedMedia } from "@/lib/creators-api";
import { sortCreatorMedia } from "@/lib/unified-feed";
import {
  VideoPlayer,
  type VideoPlayerHandle,
} from "@/components/media/VideoPlayer";

interface SlideState {
  playing: boolean;
  started: boolean;
}

export function MediaCarousel({
  media: rawMedia,
  className = "",
  showArrows = false,
  coordinated = false,
  coordinatorId,
  autoPlayActive = false,
  hoverPlay = false,
  muted: mutedProp,
  onMutedChange,
}: {
  media: CreatorFeedMedia[];
  className?: string;
  showArrows?: boolean;
  /** Feed coordination — only the active slide registers/plays. */
  coordinated?: boolean;
  /** Base id for slide playbackIds inside the coordinator scope. */
  coordinatorId?: string;
  /** Standalone muted autoplay of the active slide when visible. */
  autoPlayActive?: boolean;
  /** Play active slide on hover, pause on leave (grid tiles). */
  hoverPlay?: boolean;
  /** Controlled mute (desktop theatre). Absent → internal state. */
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
}) {
  const media = useMemo(() => sortCreatorMedia(rawMedia), [rawMedia]);
  const trackRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef(new Map<number, VideoPlayerHandle>());
  const [index, setIndex] = useState(0);
  const [internalMuted, setInternalMuted] = useState(true);
  const muted = mutedProp ?? internalMuted;
  const handleMutedChange = useCallback(
    (m: boolean) => {
      setInternalMuted(m);
      onMutedChange?.(m);
    },
    [onMutedChange],
  );
  const [slideStates, setSlideStates] = useState<Record<number, SlideState>>({});

  const hasVideo = media.some((m) => m.type === "VIDEO");
  const interactive = coordinated || autoPlayActive;
  const playbackEnabled = interactive || hoverPlay;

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

  const updateSlide = useCallback((i: number, playing: boolean) => {
    setSlideStates((prev) => {
      const cur = prev[i] ?? { playing: false, started: false };
      const next = { playing, started: cur.started || playing };
      if (cur.playing === next.playing && cur.started === next.started) {
        return prev;
      }
      return { ...prev, [i]: next };
    });
  }, []);

  const activeState = slideStates[index] ?? { playing: false, started: false };

  const toggleActive = useCallback(() => {
    slideRefs.current.get(index)?.toggle();
  }, [index]);

  const hoverEnter = useCallback(() => {
    if (hoverPlay) slideRefs.current.get(index)?.play();
  }, [hoverPlay, index]);
  const hoverLeave = useCallback(() => {
    if (hoverPlay) slideRefs.current.get(index)?.pause();
  }, [hoverPlay, index]);

  if (media.length === 0) return null;

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${className}`}
      onMouseEnter={hoverEnter}
      onMouseLeave={hoverLeave}
    >
      <div
        ref={trackRef}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto no-scrollbar"
      >
        {media.map((m, i) => {
          const isActiveSlide = i === index;
          return (
            <div
              key={`${m.url}-${i}`}
              className="relative h-full w-full shrink-0 snap-start"
            >
              {m.type === "VIDEO" ? (
                <VideoPlayer
                  ref={(h) => {
                    if (h) slideRefs.current.set(i, h);
                    else slideRefs.current.delete(i);
                  }}
                  src={m.url}
                  poster={m.thumbnailUrl ?? undefined}
                  className="h-full w-full object-cover"
                  muted={muted}
                  onMutedChange={handleMutedChange}
                  coordinated={coordinated && isActiveSlide}
                  playbackId={
                    coordinatorId ? `${coordinatorId}-s${i}` : undefined
                  }
                  autoplayWhenVisible={autoPlayActive && isActiveSlide}
                  onClick={interactive ? toggleActive : undefined}
                  onPlayingChange={(playing) => updateSlide(i, playing)}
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
          );
        })}
      </div>

      {/* Paused indicator on the active slide (coordinated/permalink). */}
      {interactive && activeState.started && !activeState.playing && (
        <button
          type="button"
          aria-label="Play video"
          onClick={toggleActive}
          className="absolute inset-0 z-10 flex items-center justify-center"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-transform hover:scale-105">
            <Play size={26} weight="fill" className="ml-0.5" />
          </span>
        </button>
      )}

      {/* Mute toggle — shared across all video slides. */}
      {hasVideo && playbackEnabled && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            handleMutedChange(!muted);
          }}
          aria-label={muted ? "Unmute video" : "Mute video"}
          className="absolute left-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
        >
          {muted ? <SpeakerSlash size={18} /> : <SpeakerHigh size={18} />}
        </button>
      )}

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
