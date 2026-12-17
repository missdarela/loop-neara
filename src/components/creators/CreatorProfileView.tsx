"use client";

/**
 * Public creator profile — avatar, display name, handle, bio, general
 * location, topics, follower/following/post counts, follow action and
 * a paginated grid of published posts. Anonymous-safe; the follow
 * button prompts sign-in for guests.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MapPin, ArrowClockwise, Images } from "@phosphor-icons/react";
import {
  getPublicCreatorPosts,
  getPublicCreatorProfile,
  type CreatorProfilePublic,
  type PublicCreatorPost,
} from "@/lib/creators-api";
import { FollowButton } from "@/components/feed/FollowButton";
import { MediaCarousel } from "@/components/feed/MediaCarousel";
import { ReportButton } from "@/components/safety/ReportButton";
import { VideoPlayer } from "@/components/media/VideoPlayer";

interface PostsPage {
  posts: PublicCreatorPost[];
  nextCursor: string | null;
}

export function CreatorProfileView({
  username,
  initialProfile,
  initialPosts,
}: {
  username: string;
  initialProfile: CreatorProfilePublic | null;
  initialPosts: PostsPage | null;
}) {
  const [profile, setProfile] = useState<CreatorProfilePublic | null>(
    initialProfile,
  );
  const [posts, setPosts] = useState<PublicCreatorPost[]>(
    initialPosts?.posts ?? [],
  );
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialPosts?.nextCursor ?? null,
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [profileError, setProfileError] = useState(initialProfile === null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const inflight = useRef(false);

  const loadProfile = useCallback(async () => {
    try {
      const { profile: p } = await getPublicCreatorProfile(username);
      setProfile(p);
      setProfileError(false);
    } catch {
      setProfileError(true);
    }
  }, [username]);

  useEffect(() => {
    // Defer so loadProfile's state updates don't run synchronously
    // inside the effect body.
    if (initialProfile !== null) return;
    const timer = window.setTimeout(() => void loadProfile(), 0);
    return () => window.clearTimeout(timer);
  }, [initialProfile, loadProfile]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || inflight.current) return;
    inflight.current = true;
    setLoadingMore(true);
    try {
      const page = await getPublicCreatorPosts(username, nextCursor);
      setPosts((prev) => [...prev, ...page.posts]);
      setNextCursor(page.nextCursor);
    } catch {
      // Sentinel retries on next intersection.
    } finally {
      inflight.current = false;
      setLoadingMore(false);
    }
  }, [username, nextCursor]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !nextCursor) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { rootMargin: "600px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [nextCursor, loadMore]);

  if (profileError && !profile) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <p className="text-lg font-semibold text-foreground">
          Couldn&rsquo;t load this creator
        </p>
        <button
          type="button"
          onClick={() => void loadProfile()}
          className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          <ArrowClockwise size={16} weight="bold" />
          Try again
        </button>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex-1">
        <div className="mx-auto max-w-3xl animate-pulse px-4 py-10 md:px-6">
          <div className="h-24 w-24 rounded-full bg-surface-muted" />
          <div className="mt-4 h-6 w-48 rounded bg-surface-muted" />
          <div className="mt-2 h-4 w-32 rounded bg-surface-muted" />
        </div>
      </main>
    );
  }

  const displayName = profile.displayName || profile.fallbackName;

  return (
    <main className="flex-1">
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-8 md:px-6">
        {/* Header */}
        <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatarUrl}
              alt={displayName}
              className="h-24 w-24 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-accent text-3xl font-bold text-accent-foreground">
              {displayName.charAt(0).toUpperCase()}
            </span>
          )}

          <div className="mt-4 min-w-0 flex-1 sm:ml-5 sm:mt-1">
            <h1 className="truncate text-2xl font-bold text-foreground">
              {displayName}
            </h1>
            <p className="text-sm text-muted">@{profile.username}</p>

            {profile.bio && (
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-foreground/90">
                {profile.bio}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-muted sm:justify-start">
              {profile.locationLabel && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} weight="fill" />
                  {profile.locationLabel}
                </span>
              )}
              <span>
                <strong className="text-foreground">
                  {profile.followersCount}
                </strong>{" "}
                followers
              </span>
              <span>
                <strong className="text-foreground">
                  {profile.followingCount}
                </strong>{" "}
                following
              </span>
              <span>
                <strong className="text-foreground">{profile.postsCount}</strong>{" "}
                posts
              </span>
            </div>

            {profile.topics.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-center gap-1.5 sm:justify-start">
                {profile.topics.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-muted"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 shrink-0 sm:mt-1">
            {profile.isOwner ? (
              <Link
                href="/creator"
                className="inline-flex items-center justify-center rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
              >
                Creator Studio
              </Link>
            ) : (
              <div className="flex flex-col items-center gap-2 sm:items-end">
                <FollowButton
                  username={profile.username}
                  initialFollowing={profile.isFollowing}
                />
                <ReportButton
                  targetType="USER"
                  targetId={profile.username}
                  targetLabel={`@${profile.username}`}
                  label="Report creator"
                />
              </div>
            )}
          </div>
        </div>

        {/* Posts grid */}
        <div className="mt-10">
          {posts.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-16 text-center">
              <p className="text-base font-semibold text-foreground">
                No posts yet
              </p>
              <p className="text-sm text-muted">
                {profile.isOwner
                  ? "Publish your first post from Creator Studio."
                  : "This creator hasn’t published anything yet."}
              </p>
              {profile.isOwner && (
                <Link
                  href="/creator"
                  className="mt-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
                >
                  Open Creator Studio
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-4">
              {posts.map((post) => (
                <PostTile
                  key={post.id}
                  post={post}
                  username={profile.username}
                />
              ))}
            </div>
          )}

          {nextCursor && (
            <div
              ref={sentinelRef}
              className="flex h-20 items-center justify-center"
              aria-hidden
            >
              <p className="text-xs text-muted">
                {loadingMore ? "Loading more…" : ""}
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function PostTile({
  post,
  username,
}: {
  post: PublicCreatorPost;
  username: string;
}) {
  const cover = post.media[0];
  return (
    <Link
      href={`/creators/${username}/posts/${post.id}`}
      className="group relative block aspect-square overflow-hidden rounded-xl bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      aria-label={post.caption ? post.caption.slice(0, 80) : "View post"}
    >
      {cover?.type === "VIDEO" ? (
        <VideoPlayer
          src={cover.url}
          poster={cover.thumbnailUrl ?? undefined}
          className="h-full w-full object-cover"
        />
      ) : post.media.length > 1 ? (
        <MediaCarousel media={post.media} className="h-full" />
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
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
          <Images size={11} weight="fill" />
          {post.media.length}
        </span>
      )}

      {post.caption && (
        <p className="absolute inset-x-0 bottom-0 line-clamp-2 bg-gradient-to-t from-black/80 to-transparent p-2.5 pt-8 text-xs text-white">
          {post.caption}
        </p>
      )}
    </Link>
  );
}
