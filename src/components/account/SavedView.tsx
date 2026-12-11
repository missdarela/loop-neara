"use client";

/**
 * Saved collection — the private bookmark list. Mixed creator posts
 * and listings; each card navigates to its canonical URL. Unavailable
 * (deleted/archived) items render as muted tombstones instead of
 * broken links. Unsave is a quick bookmark toggle on the card.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BookmarkSimple, Play, Spinner } from "@phosphor-icons/react";
import {
  getSavedItems,
  unsaveItem,
  type SavedCard,
} from "@/lib/engagement-api";

const KIND_LABEL: Record<SavedCard["kind"], string> = {
  listing: "Listing",
  creator_post: "Creator post",
  unknown: "Saved item",
};

export function SavedView() {
  const router = useRouter();
  const [items, setItems] = useState<SavedCard[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadFirst = useCallback(async () => {
    setLoading(true);
    try {
      const page = await getSavedItems();
      setItems(page.items);
      setNextCursor(page.nextCursor);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Deferred — loadFirst calls setLoading synchronously, which the
  // set-state-in-effect rule rejects; a microtask keeps it external.
  useEffect(() => {
    queueMicrotask(() => void loadFirst());
  }, [loadFirst]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getSavedItems(nextCursor);
      setItems((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      /* retry on next click */
    } finally {
      setLoadingMore(false);
    }
  };

  const unsave = async (item: SavedCard, index: number) => {
    if (item.kind === "unknown" || !item.targetId) return;
    setItems((prev) => prev.filter((_, i) => i !== index)); // optimistic
    try {
      await unsaveItem(item.kind, item.targetId);
    } catch {
      await loadFirst(); // reconcile on failure
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="text-xl font-bold">Saved</h1>
      <p className="mt-1 text-sm text-muted">
        Private to you — listings and creator posts you bookmarked.
      </p>

      {loading ? (
        <div className="flex justify-center py-16 text-muted">
          <Spinner size={24} className="animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-20 text-center">
          <BookmarkSimple size={36} className="text-muted" weight="duotone" />
          <p className="text-sm font-semibold">Nothing saved yet</p>
          <p className="max-w-xs text-xs text-muted">
            Tap the bookmark on any listing or creator post to keep it here.
          </p>
        </div>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item, index) => {
            const dead = !item.available || !item.url;
            return (
              <li
                key={`${item.kind}-${item.url ?? index}`}
                className="group relative overflow-hidden rounded-xl border border-border bg-surface"
              >
                <button
                  type="button"
                  disabled={dead}
                  onClick={() => item.url && router.push(item.url)}
                  className="block w-full text-left disabled:cursor-default"
                  aria-label={
                    dead
                      ? `${item.title} — no longer available`
                      : `Open ${item.title}`
                  }
                >
                  <div className="relative aspect-[3/4] bg-black">
                    {item.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className={`h-full w-full object-cover ${dead ? "opacity-40 grayscale" : ""}`}
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-surface-muted text-muted">
                        <BookmarkSimple size={28} />
                      </div>
                    )}
                    {item.isVideo && !dead && (
                      <span className="absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur">
                        <Play size={12} weight="fill" className="ml-0.5" />
                      </span>
                    )}
                    {dead && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/40 px-3 text-center text-[11px] font-semibold text-white">
                        No longer available
                      </span>
                    )}
                    <span className="absolute left-2 top-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                      {KIND_LABEL[item.kind]}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <p className="line-clamp-2 text-xs font-semibold text-foreground">
                      {item.title}
                    </p>
                    {item.subtitle && (
                      <p className="mt-0.5 truncate text-[11px] text-muted">
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </button>
                {!dead && (
                  <button
                    type="button"
                    aria-label={`Remove ${item.title} from saved`}
                    onClick={() => void unsave(item, index)}
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur transition-colors hover:bg-accent"
                  >
                    <BookmarkSimple size={13} weight="fill" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {nextCursor && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mt-5 w-full rounded-xl border border-border py-2.5 text-sm font-semibold text-muted transition-colors hover:text-foreground disabled:opacity-60"
        >
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
