"use client";

/**
 * Overlapping media composition for Create Listing Screen 1.
 * The dominant element is a real video (the demo mp4) — LOOP NEARA is
 * video-first, so the lead visual autoplays muted/looped like social
 * content. Two stills tilt behind it on either side. Click toggles
 * play/pause; the `playing` state is synced to real media events.
 */

import { Play } from "@phosphor-icons/react";
import Image from "next/image";
import { useRef, useState } from "react";

const ASSETS = "/assets/create-listings";
const VIDEO_SRC = `${ASSETS}/Woman_showcasing_caramel_handbag_20261006030206.mp4`;
const SECONDARY_SRC = `${ASSETS}/Chic%20Braids%20and%20Brown%20Handbag.png`;
const DETAIL_SRC = `${ASSETS}/Leather%20Handbag%20Strap%20Showcase.png`;

export function ListingMediaStack() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        /* autoplay/policy failures leave the paused state intact */
      });
    } else {
      video.pause();
    }
  }

  return (
    <div className="relative mx-auto w-full max-w-[280px] sm:w-[min(320px,36vh)] sm:max-w-[320px] lg:w-[min(360px,42vh)] lg:max-w-[360px]">
      {/* Secondary visual — tilted behind, right */}
      <div className="absolute -right-16 bottom-6 w-[56%] rotate-[8deg] overflow-hidden rounded-2xl border border-border shadow-2xl shadow-black/60 sm:-right-24">
        <Image
          src={SECONDARY_SRC}
          alt="Woman with chic braids holding a brown handbag"
          width={340}
          height={430}
          className="h-auto w-full object-cover"
        />
      </div>

      {/* Detail visual — tilted behind, left */}
      <div className="absolute -left-16 bottom-2 w-[54%] -rotate-[7deg] overflow-hidden rounded-2xl border border-border shadow-2xl shadow-black/60 sm:-left-24">
        <Image
          src={DETAIL_SRC}
          alt="Close-up of a woven leather handbag strap"
          width={330}
          height={420}
          className="h-auto w-full object-cover"
        />
      </div>

      {/* Primary video — dominant, front */}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause demo video" : "Play demo video"}
        aria-pressed={playing}
        className="relative z-10 block w-full -translate-y-4 overflow-hidden rounded-3xl border border-border-strong bg-surface shadow-2xl shadow-black/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <video
          ref={videoRef}
          src={VIDEO_SRC}
          muted
          loop
          autoPlay
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) =>
            setDuration((e.target as HTMLVideoElement).duration)
          }
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          className="aspect-[3/4] w-full object-cover"
          aria-label="Demo video: a vendor showcasing a caramel leather handbag"
        />

        {/* Play affordance — shown while paused */}
        {!playing && (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center bg-black/25 transition-opacity"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
              <Play size={26} weight="fill" color="#ffffff" />
            </span>
          </span>
        )}

        {/* Duration badge */}
        {duration !== null && (
          <span className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-medium text-white">
            {formatDuration(duration)}
          </span>
        )}
      </button>
    </div>
  );
}

function formatDuration(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
