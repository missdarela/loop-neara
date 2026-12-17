"use client";

/**
 * Public creator-post permalink view — media left, creator identity +
 * caption + engagement right. Mirrors the listing detail layout so the
 * two content kinds stay visually parallel.
 */

import Link from "next/link";
import { MapPin } from "@phosphor-icons/react";
import type { CreatorFeedPost } from "@/lib/creators-api";
import { MediaCarousel } from "@/components/feed/MediaCarousel";
import { FollowButton } from "@/components/feed/FollowButton";
import { EngagementBar } from "@/components/engagement/EngagementBar";
import { ReportButton } from "@/components/safety/ReportButton";
import { VideoPlayer } from "@/components/media/VideoPlayer";

export function PublicPostView({ post }: { post: CreatorFeedPost }) {
  const creatorName = post.creator.displayName || `@${post.creator.username}`;
  const singleVideo =
    post.media.length === 1 && post.media[0].type === "VIDEO"
      ? post.media[0]
      : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-6">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[280px_1fr] lg:grid-cols-[320px_1fr]">
        {/* Media — single video plays inline; multi-media uses the carousel. */}
        <div className="overflow-hidden rounded-2xl bg-black">
          {singleVideo ? (
            <VideoPlayer
              src={singleVideo.url}
              poster={singleVideo.thumbnailUrl ?? undefined}
              controls
              eagerPreload
              containerClassName="aspect-[3/4]"
              className="h-full w-full object-cover"
            />
          ) : (
            <MediaCarousel
              media={post.media}
              className="aspect-[3/4]"
              autoPlayActive
            />
          )}
        </div>

        {/* Details */}
        <div className="flex min-w-0 flex-col">
          <div className="flex items-center gap-3">
            <Link
              href={`/creators/${post.creator.username}`}
              className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-80"
            >
              {post.creator.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={post.creator.avatarUrl}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                  {creatorName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {creatorName}
                </span>
                <span className="block truncate text-xs text-muted">
                  @{post.creator.username}
                </span>
              </span>
            </Link>
            <FollowButton
              username={post.creator.username}
              className="ml-auto"
            />
          </div>

          {post.caption && (
            <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-foreground">
              {post.caption}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {post.topics.length > 0 && (
              <span className="truncate">
                {post.topics.slice(0, 5).map((t) => `#${t}`).join(" ")}
              </span>
            )}
            {post.locationLabel && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} weight="fill" />
                {post.locationLabel}
              </span>
            )}
          </div>

          {/* Engagement — reactions, comments, save, share. */}
          <div className="mt-6 border-t border-border pt-4">
            <EngagementBar
              targetType="creator_post"
              targetId={post.id}
              shareUrl={`/creators/${post.creator.username}/posts/${post.id}`}
              shareTitle={post.caption?.slice(0, 80) || `Post by ${creatorName}`}
              initialTotal={post.reactionCount}
              initialCommentCount={post.commentCount}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <ReportButton
                targetType="CREATOR_POST"
                targetId={post.id}
                targetLabel="this post"
              />
              <ReportButton
                targetType="USER"
                targetId={post.creator.username}
                targetLabel={`@${post.creator.username}`}
                label="Report creator"
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
