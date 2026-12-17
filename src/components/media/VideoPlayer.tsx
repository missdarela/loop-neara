"use client";

/**
 * Shared video player — thin wrapper over native <video> used by every
 * playback surface (feed cards, carousels, grids, detail galleries,
 * permalinks). Presentation only: it never reads listing/creator business
 * rules.
 *
 * Playback modes:
 * - `coordinated` + `playbackId`: registers with the nearest
 *   <PlaybackCoordinator> (feed scope). Exactly one coordinated player
 *   per scope autoplays at a time; visibility is tracked with an
 *   IntersectionObserver at VIDEO_VISIBLE_THRESHOLD.
 * - `autoplayWhenVisible`: standalone muted autoplay gated by the same
 *   visibility rule — for single-player surfaces like post permalinks.
 * - Neither: manual playback (hover-play grids, native `controls`).
 *
 * Always: muted-by-default with user override, playsInline, loop,
 * poster-first lazy preload ("none" until ~400px from the viewport,
 * "none" forever under Save-Data), buffering spinner and error/retry
 * overlay, and reduced-motion/data-saving suppression of autoplay.
 *
 * Upload/recording previews (blob URLs, srcObject) intentionally do NOT
 * use this component.
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MouseEvent,
  type Ref,
  type SyntheticEvent,
} from "react";
import {
  ArrowsClockwise,
  CircleNotch,
  VideoCameraSlash,
} from "@phosphor-icons/react";
import { usePlaybackCoordinator } from "./PlaybackCoordinator";
import { usePlaybackPrefs } from "./playback-prefs";
import {
  PRELOAD_ROOT_MARGIN,
  VIDEO_VISIBLE_THRESHOLD,
  resolvePreload,
  type VideoPreload,
} from "./playback-utils";

export interface VideoPlayerHandle {
  play(): void;
  pause(): void;
  toggle(): void;
  toggleMute(): void;
  isMuted(): boolean;
  isPaused(): boolean;
}

export interface VideoPlayerProps {
  src?: string;
  poster?: string;
  /** Classes for the <video> itself (default: fill + cover). */
  className?: string;
  /** Classes for the positioning wrapper (e.g. aspect ratio). */
  containerClassName?: string;
  ariaLabel?: string;
  /** Native controls — detail surfaces only, never feed cards. */
  controls?: boolean;
  loop?: boolean;
  /** Controlled mute. Leave undefined for internal state (default muted). */
  muted?: boolean;
  defaultMuted?: boolean;
  preload?: VideoPreload;
  /** Skip the near-viewport preload gate (detail surfaces above the fold). */
  eagerPreload?: boolean;
  /** Register with the feed PlaybackCoordinator (requires playbackId). */
  coordinated?: boolean;
  /** Unique id within the coordinator scope. */
  playbackId?: string;
  /** Standalone muted autoplay when ≥60% visible (permalink surfaces). */
  autoplayWhenVisible?: boolean;
  onClick?: (e: MouseEvent<HTMLVideoElement>) => void;
  /** Fired on play/pause transitions — drives paused overlays. */
  onPlayingChange?: (playing: boolean) => void;
  onMutedChange?: (muted: boolean) => void;
  onTimeUpdate?: (e: SyntheticEvent<HTMLVideoElement>) => void;
  onError?: () => void;
  videoRef?: Ref<HTMLVideoElement>;
}

type PlayerStatus = "idle" | "buffering" | "error";

export const VideoPlayer = forwardRef<VideoPlayerHandle, VideoPlayerProps>(
  function VideoPlayer(props, ref) {
    const {
      src,
      poster,
      className = "h-full w-full object-cover",
      containerClassName,
      ariaLabel,
      controls = false,
      loop = true,
      muted: mutedProp,
      defaultMuted,
      preload = "metadata",
      eagerPreload = false,
      coordinated = false,
      playbackId,
      autoplayWhenVisible = false,
      onClick,
      onPlayingChange,
      onMutedChange,
      onTimeUpdate,
      onError,
      videoRef,
    } = props;

    const videoEl = useRef<HTMLVideoElement | null>(null);
    const setVideoEl = useCallback(
      (el: HTMLVideoElement | null) => {
        videoEl.current = el;
        if (typeof videoRef === "function") videoRef(el);
        else if (videoRef) (videoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
      },
      [videoRef],
    );

    // ---- mute (controlled or internal, always defaulting to muted) ----
    const [innerMuted, setInnerMuted] = useState(defaultMuted ?? true);
    const isControlled = mutedProp !== undefined;
    const muted = isControlled ? mutedProp : innerMuted;
    const mutedRef = useRef(muted);
    mutedRef.current = muted;
    const applyMuted = useCallback(
      (next: boolean) => {
        if (!isControlled) setInnerMuted(next);
        onMutedChange?.(next);
      },
      [isControlled, onMutedChange],
    );

    // React's `muted` prop does not reliably set the IDL property — sync it.
    useEffect(() => {
      const v = videoEl.current;
      if (v) v.muted = muted;
    }, [muted]);

    // ---- preferences + coordinator wiring ----
    const prefs = usePlaybackPrefs();
    const coordinator = usePlaybackCoordinator();
    const wantsCoordination =
      coordinated &&
      !!coordinator &&
      !!playbackId &&
      prefs.autoplayAllowed;
    const wantsVisibilityPlayback =
      autoplayWhenVisible && prefs.autoplayAllowed;
    const observeVisibility = wantsCoordination || wantsVisibilityPlayback;

    const [visible, setVisible] = useState(false);
    useEffect(() => {
      const el = videoEl.current;
      if (!observeVisibility || !el || typeof IntersectionObserver === "undefined") {
        return;
      }
      const observer = new IntersectionObserver(
        ([entry]) => setVisible(entry.isIntersecting),
        { threshold: VIDEO_VISIBLE_THRESHOLD },
      );
      observer.observe(el);
      return () => observer.disconnect();
    }, [observeVisibility]);

    // Lazy metadata: nothing downloads until the element is within
    // ~400px of the viewport; Save-Data pins preload to "none".
    const [nearViewport, setNearViewport] = useState(false);
    useEffect(() => {
      if (eagerPreload) return;
      const el = videoEl.current;
      if (!el || typeof IntersectionObserver === "undefined") return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setNearViewport(true);
            observer.disconnect();
          }
        },
        { rootMargin: PRELOAD_ROOT_MARGIN },
      );
      observer.observe(el);
      return () => observer.disconnect();
    }, [eagerPreload]);
    const effectivePreload = resolvePreload({
      dataSaving: prefs.dataSaving,
      nearViewport: eagerPreload || nearViewport,
      requested: preload,
    });

    // Coordinator registration — the imperative handle lets the
    // coordinator pause this player when another card takes over.
    useEffect(() => {
      if (!wantsCoordination || !coordinator || !playbackId) return;
      const unregister = coordinator.register(playbackId, {
        play: () => {
          videoEl.current?.play().catch(() => {});
        },
        pause: () => {
          videoEl.current?.pause();
        },
        element: () => videoEl.current,
      });
      return () => {
        coordinator.setVisible(playbackId, false);
        unregister();
      };
    }, [wantsCoordination, coordinator, playbackId]);

    useEffect(() => {
      if (!wantsCoordination || !coordinator || !playbackId) return;
      coordinator.setVisible(playbackId, visible);
    }, [wantsCoordination, coordinator, playbackId, visible]);

    // Standalone visibility autoplay (permalink-style surfaces).
    const [playing, setPlaying] = useState(false);
    useEffect(() => {
      if (!wantsVisibilityPlayback) return;
      const v = videoEl.current;
      if (!v) return;
      if (visible) v.play().catch(() => {});
      else v.pause();
    }, [wantsVisibilityPlayback, visible]);

    // ---- playback status for buffering/error overlays ----
    const [status, setStatus] = useState<PlayerStatus>("idle");

    const handleResume = useCallback(() => {
      setPlaying(true);
      setStatus("idle");
      onPlayingChange?.(true);
    }, [onPlayingChange]);
    const handlePauseEvent = useCallback(() => {
      setPlaying(false);
      onPlayingChange?.(false);
    }, [onPlayingChange]);
    const handleStall = useCallback(() => {
      setStatus((s) => (s === "error" ? s : "buffering"));
    }, []);
    const handleCanPlay = useCallback(() => {
      setStatus((s) => (s === "buffering" ? "idle" : s));
    }, []);
    const handleErrorEvent = useCallback(() => {
      setPlaying(false);
      setStatus("error");
      onPlayingChange?.(false);
      onError?.();
    }, [onPlayingChange, onError]);

    useImperativeHandle(
      ref,
      () => ({
        play: () => {
          videoEl.current?.play().catch(() => {});
        },
        pause: () => {
          videoEl.current?.pause();
        },
        toggle: () => {
          const v = videoEl.current;
          if (!v) return;
          if (v.paused) v.play().catch(() => {});
          else v.pause();
        },
        toggleMute: () => applyMuted(!mutedRef.current),
        isMuted: () => mutedRef.current,
        isPaused: () => videoEl.current?.paused ?? true,
      }),
      [applyMuted],
    );

    const retry = (e: MouseEvent) => {
      e.stopPropagation();
      setStatus("idle");
      videoEl.current?.load();
    };

    return (
      <div
        className={`relative h-full w-full overflow-hidden bg-black ${containerClassName ?? ""}`}
      >
        <video
          ref={setVideoEl}
          src={src}
          poster={poster}
          className={className}
          controls={controls}
          loop={loop}
          playsInline
          muted={muted}
          preload={effectivePreload}
          aria-label={ariaLabel}
          onClick={onClick}
          onPlay={handleResume}
          onPlaying={handleResume}
          onPause={handlePauseEvent}
          onWaiting={handleStall}
          onStalled={handleStall}
          onCanPlay={handleCanPlay}
          onError={handleErrorEvent}
          onTimeUpdate={onTimeUpdate}
        />

        {status === "buffering" && playing && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <CircleNotch size={30} className="animate-spin text-white/80" />
          </div>
        )}

        {status === "error" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/60 px-4 text-center text-white">
            <VideoCameraSlash size={28} weight="duotone" />
            <span className="text-xs font-medium">Video unavailable</span>
            <button
              type="button"
              onClick={retry}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur transition-colors hover:bg-white/25"
            >
              <ArrowsClockwise size={12} weight="bold" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  },
);

