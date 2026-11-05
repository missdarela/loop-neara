"use client";

/**
 * Stores discovery view — the feed's "Stores" tab. Lists public stores
 * via GET /api/stores with the same cursor-pagination pattern as the
 * listing feed. Applies the active location window when one is set.
 * No popularity ranking exists yet — plain newest-first ordering.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowClockwise, MagnifyingGlass, WifiSlash } from "@phosphor-icons/react";
import { getStores, type StoreListPage, type StoreQuery } from "@/lib/stores-api";
import type { Geo } from "./WindowShopFeed";
import { StoreGridCard } from "../stores/StoreGridCard";

export function StoresFeed({ geo }: { geo: Geo | null }) {
  const [page, setPage] = useState<StoreListPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const sentinelRef = useRef<HTMLDivElement>(null);
  const inflight = useRef(false);
  const pageRef = useRef<StoreListPage | null>(null);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  const buildQuery = useCallback(
    (cursor?: string): StoreQuery => ({
      limit: 12,
      ...(cursor ? { cursor } : {}),
      ...(geo ? { lat: geo.lat, lng: geo.lng, radiusKm: geo.radiusKm } : {}),
    }),
    [geo],
  );

  const loadFirstPage = useCallback(async () => {
    inflight.current = true;
    setError(null);
    setPage(null);
    try {
      setPage(await getStores(buildQuery()));
    } catch {
      setError("Something went wrong");
      setPage(null);
    } finally {
      inflight.current = false;
    }
  }, [buildQuery]);

  const loadMore = useCallback(async () => {
    const current = pageRef.current;
    if (!current?.nextCursor || inflight.current) return;
    inflight.current = true;
    setLoadingMore(true);
    try {
      const next = await getStores(buildQuery(current.nextCursor));
      setPage((prev) =>
        prev
          ? {
              items: [
                ...prev.items,
                ...next.items.filter((i) => !prev.items.some((p) => p.id === i.id)),
              ],
              nextCursor: next.nextCursor,
            }
          : next,
      );
    } catch {
      // Keep loaded items; sentinel retries on next intersection.
    } finally {
      inflight.current = false;
      setLoadingMore(false);
    }
  }, [buildQuery]);

  // First load — this view remounts with the feed on a location change.
  // Deferred via setTimeout so the fetch's setStates don't run
  // synchronously inside the effect body.
  useEffect(() => {
    const t = setTimeout(() => void loadFirstPage(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only
  }, []);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { rootMargin: "800px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadMore, page]);

  if (error && !page) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <WifiSlash size={40} className="text-muted" weight="duotone" />
        <p className="text-lg font-semibold text-foreground">{error}</p>
        <p className="max-w-sm text-sm text-muted">
          Please check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => void loadFirstPage()}
          className="mt-2 inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          <ArrowClockwise size={16} weight="bold" />
          Try again
        </button>
      </div>
    );
  }

  if (!page) {
    return (
      <div
        className="grid grid-cols-1 gap-3 px-4 pb-8 sm:grid-cols-2 md:px-6 xl:grid-cols-3"
        aria-busy="true"
        aria-label="Loading stores"
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl bg-surface-muted" />
        ))}
      </div>
    );
  }

  if (page.items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <MagnifyingGlass size={40} className="text-muted" weight="duotone" />
        <p className="text-lg font-semibold text-foreground">
          {geo ? "No stores in this area" : "No stores yet"}
        </p>
        <p className="max-w-sm text-sm text-muted">
          {geo
            ? "Try a larger radius or clear the location filter."
            : "Stores will appear here once vendors set up shop."}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-1 gap-3 px-4 pb-8 sm:grid-cols-2 md:px-6 xl:grid-cols-3">
        {page.items.map((store) => (
          <StoreGridCard key={store.id} store={store} />
        ))}
      </div>
      {page.nextCursor && (
        <div
          ref={sentinelRef}
          className="flex h-24 items-center justify-center"
          aria-hidden
        >
          <p className="text-xs text-muted">
            {loadingMore ? "Loading more…" : ""}
          </p>
        </div>
      )}
    </div>
  );
}
