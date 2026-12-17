"use client";

/**
 * Creator posts manager — lists all posts (published, drafts,
 * archived) with status filters and actions: edit draft, publish,
 * archive, delete.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowClockwise,
  FilmSlate,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  archiveCreatorPost,
  deleteCreatorPost,
  getMyCreatorPosts,
  getMyCreatorProfile,
  publishCreatorPost,
  type CreatorPost,
} from "@/lib/creators-api";
import { VideoPlayer } from "@/components/media/VideoPlayer";

type Filter = "ALL" | "PUBLISHED" | "DRAFT" | "ARCHIVED";

export function CreatorPostsManager() {
  const [posts, setPosts] = useState<CreatorPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [state, setState] = useState<"loading" | "ready" | "error" | "not-creator">(
    "loading",
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (f: Filter) => {
    setState("loading");
    try {
      await getMyCreatorProfile();
      const page = await getMyCreatorPosts({
        status: f === "ALL" ? undefined : f,
      });
      setPosts(page.posts);
      setNextCursor(page.nextCursor);
      setState("ready");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setState("not-creator");
      } else {
        setState("error");
      }
    }
  }, []);

  useEffect(() => {
    // Defer so load's loading-state update doesn't run synchronously
    // inside the effect body.
    const timer = window.setTimeout(() => void load(filter), 0);
    return () => window.clearTimeout(timer);
  }, [filter, load]);

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await getMyCreatorPosts({
        cursor: nextCursor,
        status: filter === "ALL" ? undefined : filter,
      });
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.posts.filter((p) => !seen.has(p.id))];
      });
      setNextCursor(page.nextCursor);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load more posts.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await load(filter);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  if (state === "loading") {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="aspect-square animate-pulse rounded-xl bg-surface-muted"
          />
        ))}
      </div>
    );
  }

  if (state === "not-creator") {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">
          You don&rsquo;t have a creator profile yet.
        </p>
        <Link
          href="/creator"
          className="mt-4 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Become a creator
        </Link>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">Couldn&rsquo;t load your posts.</p>
        <button
          type="button"
          onClick={() => void load(filter)}
          className="mt-4 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Posts</h1>
        <Link
          href="/creator/new"
          className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          New post
        </Link>
      </div>

      <div className="flex gap-1.5 overflow-x-auto">
        {(["ALL", "PUBLISHED", "DRAFT", "ARCHIVED"] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              filter === f
                ? "bg-accent text-accent-foreground"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            {f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-400">
          {error}
        </p>
      )}

      {posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-16 text-center">
          <FilmSlate
            size={28}
            className="mx-auto text-muted"
            aria-hidden="true"
          />
          <p className="mt-2 text-sm font-semibold text-foreground">
            {filter === "ALL" ? "No posts yet" : `No ${filter.toLowerCase()} posts`}
          </p>
          <Link
            href="/creator/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Plus size={14} weight="bold" aria-hidden="true" />
            Create a post
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              busy={busyId === post.id}
              onPublish={() =>
                void act(post.id, () => publishCreatorPost(post.id))
              }
              onArchive={() =>
                void act(post.id, () => archiveCreatorPost(post.id))
              }
              onDelete={() => {
                if (window.confirm("Delete this post permanently?")) {
                  void act(post.id, () => deleteCreatorPost(post.id));
                }
              }}
            />
          ))}
        </div>
      )}

      {nextCursor && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="rounded-full border border-border px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
          >
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}

function PostCard({
  post,
  busy,
  onPublish,
  onArchive,
  onDelete,
}: {
  post: CreatorPost;
  busy: boolean;
  onPublish: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const cover = post.media[0];
  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl bg-black">
      {cover?.type === "VIDEO" ? (
        <VideoPlayer
          src={cover.url}
          poster={cover.thumbnailUrl ?? undefined}
          className="h-full w-full object-cover"
        />
      ) : cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={cover.url}
          alt={cover.altText ?? ""}
          className="h-full w-full object-cover"
          loading="lazy"
        />
      ) : (
        <div className="flex h-full items-center justify-center bg-surface-muted">
          <FilmSlate size={24} className="text-muted" aria-hidden="true" />
        </div>
      )}

      <span
        className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
          post.status === "PUBLISHED"
            ? "bg-green-600/90 text-white"
            : post.status === "DRAFT"
              ? "bg-amber-500/90 text-white"
              : "bg-neutral-600/90 text-white"
        }`}
      >
        {post.status}
      </span>
      {post.media.length > 1 && (
        <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
          {post.media.length}
        </span>
      )}

      {/* Actions */}
      <div className="absolute inset-0 flex items-end justify-center gap-1.5 bg-black/50 p-2 opacity-0 transition-opacity group-hover:opacity-100">
        {post.status === "DRAFT" && (
          <>
            <Link
              href={`/creator/new?post=${post.id}`}
              className="rounded-md bg-white/90 p-2 text-black"
              aria-label="Edit draft"
              title="Edit draft"
            >
              <PencilSimple size={14} weight="bold" />
            </Link>
            <button
              type="button"
              onClick={onPublish}
              disabled={busy}
              className="rounded-md bg-accent p-2 text-accent-foreground disabled:opacity-50"
              aria-label="Publish"
              title="Publish"
            >
              <ArrowClockwise size={14} weight="bold" />
            </button>
          </>
        )}
        {post.status === "PUBLISHED" && (
          <button
            type="button"
            onClick={onArchive}
            disabled={busy}
            className="rounded-md bg-white/90 p-2 text-black disabled:opacity-50"
            aria-label="Archive"
            title="Archive"
          >
            <Archive size={14} weight="bold" />
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          disabled={busy}
          className="rounded-md bg-red-500/90 p-2 text-white disabled:opacity-50"
          aria-label="Delete"
          title="Delete"
        >
          <Trash size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}
