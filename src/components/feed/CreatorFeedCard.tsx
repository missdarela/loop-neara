"use client";

/**
 * Creator post card for the mobile Window Shop snap feed — media
 * (video or swipeable carousel), creator identity, caption, topics,
 * general location, follow action and a link to the public profile.
 * No price, no store, no listing affordances.
 *
 * Playback goes through the shared VideoPlayer/MediaCarousel: single
 * videos and the active carousel slide register with the feed
 * PlaybackCoordinator, so exactly one feed video plays at a time and
 * scroll-away pauses. Tap toggles play/pause; mute + progress match
 * the listing FeedCard.
 */

import { useRef, useState } from "react";
import Link from "next/link";
import { MapPin, Play, SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import type { CreatorFeedPost } from "@/lib/creators-api";
import type { ReactionType } from "@/lib/engagement-api";
import { EngagementBar } from "@/components/engagement/EngagementBar";
import {
  VideoPlayer,
  type VideoPlayerHandle,
} from "@/components/media/VideoPlayer";
import { MediaCarousel } from "./MediaCarousel";
import { FollowButton } from "./FollowButton";

export function CreatorFeedCard({
  post,
  viewer,
  muted: mutedProp,
  onMutedChange,
}: {
  post: CreatorFeedPost;
  /** Batched viewer engagement state from /engagement/state. */
  viewer?: { reaction: ReactionType | null; saved: boolean } | null;
  /** Controlled mute (theatre). Forwarded to both the single-video
      path and MediaCarousel so multi-slide posts share the feed-level
      mute state; absent → each player keeps its own internal mute. */
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
}) {
  const creatorName = post.creator.displayName || `@${post.creator.username}`;
  const singleVideo =
    post.media.length === 1 && post.media[0].type === "VIDEO"
      ? post.media[0]
      : null;

  const playerRef = useRef<VideoPlayerHandle>(null);
  const [internalMuted, setInternalMuted] = useState(true);
  const muted = mutedProp ?? internalMuted;
  const handleMutedChange = (m: boolean) => {
    setInternalMuted(m);
    onMutedChange?.(m);
  };
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isPaused()) player.play();
    else player.pause();
  };

  return (
    <article
      className="relative flex h-full w-full snap-start flex-col overflow-hidden bg-black"
      aria-label={`Post by ${creatorName}`}
    >
      {/* Media — full-bleed video or carousel */}
      <div className="relative min-h-0 flex-1">
        {singleVideo ? (
          <>
            <VideoPlayer
              ref={playerRef}
              src={singleVideo.url}
              poster={singleVideo.thumbnailUrl ?? undefined}
              playbackId={`feed-creator-${post.id}`}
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

            {/* Mute toggle — single-video posts only (the carousel
                renders its own). */}
            <button
              type="button"
              onClick={() => playerRef.current?.toggleMute()}
              aria-label={muted ? "Unmute video" : "Mute video"}
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-black/70"
            >
              {muted ? <SpeakerSlash size={20} /> : <SpeakerHigh size={20} />}
            </button>

            {/* Progress bar — bottom edge of the media area. */}
            <div className="absolute inset-x-0 bottom-0 z-10 h-1 bg-progress-inactive">
              <div
                className="h-full bg-accent transition-[width] duration-150"
                style={{ width: `${Math.min(progress, 1) * 100}%` }}
              />
            </div>
          </>
        ) : (
          <MediaCarousel
            media={post.media}
            className="h-full"
            coordinated
            coordinatorId={`feed-creator-${post.id}`}
            muted={mutedProp}
            onMutedChange={onMutedChange}
          />
        )}
      </div>

      {/* Right action rail — reaction / comments / save / share. */}
      <div className="absolute bottom-32 right-3 z-10">
        <EngagementBar
          targetType="creator_post"
          targetId={post.id}
          shareUrl={`/creators/${post.creator.username}/posts/${post.id}`}
          shareTitle={
            post.caption?.slice(0, 80) || `Post by ${creatorName}`
          }
          initialTotal={post.reactionCount}
          initialCommentCount={post.commentCount}
          viewer={viewer}
          variant="rail"
        />
      </div>

      {/* Bottom overlay — creator identity + caption + actions */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 pb-6 pt-20">
        <div className="pointer-events-auto">
          <div className="flex items-center gap-3">
            <Link
              href={`/creators/${post.creator.username}`}
              className="flex min-w-0 items-center gap-2.5"
            >
              {post.creator.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={post.creator.avatarUrl}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                  {creatorName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-white">
                  {creatorName}
                </span>
                <span className="block truncate text-xs text-white/60">
                  @{post.creator.username}
                </span>
              </span>
            </Link>
            <FollowButton
              username={post.creator.username}
              className="ml-auto !px-3 !py-1 text-xs"
            />
          </div>

          {post.caption && (
            <p className="mt-2.5 line-clamp-2 text-sm text-white/90">
              {post.caption}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
            {post.topics.length > 0 && (
              <span className="truncate">
                {post.topics.slice(0, 3).map((t) => `#${t}`).join(" ")}
              </span>
            )}
            {post.locationLabel && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} weight="fill" />
                {post.locationLabel}
              </span>
            )}
          </div>

          <Link
            href={`/creators/${post.creator.username}`}
            className="mt-2 inline-block text-xs font-medium text-white/70 underline-offset-2 hover:text-white hover:underline"
          >
            View creator profile
          </Link>
        </div>
      </div>
    </article>
  );
}
