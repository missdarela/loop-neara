"use client";

/**
 * Desktop/tablet grid tile for a creator post — media preview (video
 * poster or first image / carousel), creator identity, caption excerpt,
 * topics and a follow action. Links through to the creator profile.
 */

import { useRef } from "react";
import Link from "next/link";
import { MapPin, Images, Play } from "@phosphor-icons/react";
import type { CreatorFeedPost } from "@/lib/creators-api";
import type { ReactionType } from "@/lib/engagement-api";
import { EngagementBar } from "@/components/engagement/EngagementBar";
import {
  VideoPlayer,
  type VideoPlayerHandle,
} from "@/components/media/VideoPlayer";
import { usePlaybackPrefs } from "@/components/media/playback-prefs";
import { MediaCarousel } from "./MediaCarousel";
import { FollowButton } from "./FollowButton";

export function CreatorGridCard({
  post,
  viewer,
}: {
  post: CreatorFeedPost;
  /** Batched viewer engagement state from /engagement/state. */
  viewer?: { reaction: ReactionType | null; saved: boolean } | null;
}) {
  const creatorName = post.creator.displayName || `@${post.creator.username}`;
  const cover = post.media[0];
  const playerRef = useRef<VideoPlayerHandle>(null);
  const prefs = usePlaybackPrefs();
  const isVideoCover = cover?.type === "VIDEO";

  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors hover:border-border-strong">
      <Link
        href={`/creators/${post.creator.username}/posts/${post.id}`}
        className="relative block aspect-[3/4] bg-black"
        onMouseEnter={() => {
          if (prefs.autoplayAllowed) playerRef.current?.play();
        }}
        onMouseLeave={() => playerRef.current?.pause()}
      >
        {isVideoCover ? (
          <>
            <VideoPlayer
              ref={playerRef}
              src={cover.url}
              poster={cover.thumbnailUrl ?? undefined}
              className="h-full w-full object-cover"
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity group-hover:opacity-0">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur">
                <Play size={20} weight="fill" className="ml-0.5" />
              </span>
            </span>
          </>
        ) : post.media.length > 1 ? (
          <MediaCarousel
            media={post.media}
            className="h-full"
            showArrows
            hoverPlay
          />
        ) : cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover.url}
            alt={cover.altText ?? ""}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : null}

        {post.media.length > 1 && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
            <Images size={11} weight="fill" />
            {post.media.length}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-center gap-2">
          {post.creator.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.creator.avatarUrl}
              alt=""
              className="h-7 w-7 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
              {creatorName.charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {creatorName}
            </p>
            <p className="truncate text-xs text-muted">
              @{post.creator.username}
            </p>
          </div>
          <FollowButton username={post.creator.username} className="!px-3 !py-1 text-xs" />
        </div>

        {post.caption && (
          <p className="line-clamp-2 text-sm text-foreground/90">
            {post.caption}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-muted">
          {post.topics.length > 0 && (
            <span className="truncate">
              {post.topics.slice(0, 2).map((t) => `#${t}`).join(" ")}
            </span>
          )}
          {post.locationLabel && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={11} weight="fill" />
              {post.locationLabel}
            </span>
          )}
        </div>
        <div className="mt-auto border-t border-border pt-2">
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
          />
        </div>
      </div>
    </div>
  );
}
