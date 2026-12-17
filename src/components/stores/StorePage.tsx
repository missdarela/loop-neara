"use client";

/**
 * Public store page — store profile header + its eligible published
 * listings (PUBLISHED + has video, via GET /api/stores/:slug/listings).
 * Anonymous-safe; client-side pagination continues with the cursor.
 * No Follow/Message actions — messaging ships in a later phase.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowClockwise,
  ListBullets,
  MapPin,
  Storefront,
  WifiSlash,
} from "@phosphor-icons/react";
import { getStore, getStoreListings, type StoreCard } from "@/lib/stores-api";
import type { FeedPage } from "@/lib/discovery-api";
import { useAuth } from "@/components/auth/AuthContext";
import {
  getEngagementState,
  type ReactionType,
} from "@/lib/engagement-api";
import { FeedGridCard } from "@/components/feed/FeedGridCard";
import { ContactActions } from "@/components/contact/ContactActions";
import { StoreReviews } from "@/components/stores/StoreReviews";
import { ReportButton } from "@/components/safety/ReportButton";

export function StorePage({
  slug,
  initialStore,
  initialListings,
}: {
  slug: string;
  initialStore: StoreCard | null;
  initialListings: FeedPage | null;
}) {
  const router = useRouter();
  const [store, setStore] = useState<StoreCard | null>(initialStore);
  const [listings, setListings] = useState<FeedPage | null>(initialListings);
  const [error, setError] = useState<string | null>(
    initialStore ? null : "We couldn't reach this store right now.",
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const inflight = useRef(false);
  const { status } = useAuth();
  const [viewerState, setViewerState] = useState<
    Record<string, { reaction: ReactionType | null; saved: boolean }>
  >({});

  // Batch the viewer's reaction/save state for the loaded listings.
  useEffect(() => {
    if (status !== "authenticated" || !listings) return;
    const listingIds = listings.items.map((i) => i.id);
    if (listingIds.length === 0) return;
    let cancelled = false;
    getEngagementState({ listingIds })
      .then((s) => {
        if (cancelled) return;
        setViewerState((prev) => {
          const next = { ...prev };
          for (const id of listingIds) {
            next[id] = {
              reaction: s.reactions[id] ?? null,
              saved: s.saved[id] === true,
            };
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status, listings]);

  /** Full reload — the server-fetched path failed, retry client-side. */
  const reload = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setLoading(true);
    setError(null);
    try {
      const [{ store: s }, page] = await Promise.all([
        getStore(slug),
        getStoreListings(slug, { limit: 12 }),
      ]);
      setStore(s);
      setListings(page);
    } catch {
      setError("We couldn't reach this store right now.");
    } finally {
      inflight.current = false;
      setLoading(false);
    }
  }, [slug]);

  const loadMore = useCallback(async () => {
    const current = listings;
    if (!current?.nextCursor || inflight.current) return;
    inflight.current = true;
    setLoadingMore(true);
    try {
      const next = await getStoreListings(slug, {
        cursor: current.nextCursor,
        limit: 12,
      });
      setListings((prev) =>
        prev
          ? {
              items: [
                ...prev.items,
                ...next.items.filter(
                  (i) => !prev.items.some((p) => p.id === i.id),
                ),
              ],
              nextCursor: next.nextCursor,
            }
          : next,
      );
    } catch {
      // Keep loaded items; the button retries.
    } finally {
      inflight.current = false;
      setLoadingMore(false);
    }
  }, [listings, slug]);

  // Error state — server fetch failed; offer a client-side retry.
  if (error && !store) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <WifiSlash size={40} className="text-muted" weight="duotone" />
        <p className="text-lg font-semibold text-foreground">{error}</p>
        <p className="max-w-sm text-sm text-muted">
          Please check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          className="mt-2 inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          <ArrowClockwise size={16} weight="bold" />
          {loading ? "Retrying…" : "Try again"}
        </button>
      </main>
    );
  }

  if (!store) {
    // Transient — only reachable while a retry is in flight.
    return (
      <main className="flex-1 px-6 py-6" aria-busy="true" aria-label="Loading store">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  const place = [store.location?.city, store.location?.state]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
      <button
        type="button"
        onClick={() => router.back()}
        className="self-start text-xs font-medium text-muted transition-colors hover:text-foreground"
      >
        ← Back
      </button>

      {/* Store profile — public fields only: name, logo, description,
          category, location. Contact details are intentionally absent. */}
      <header className="flex items-start gap-4">
        {store.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL, unoptimized is fine
          <img
            src={store.logoUrl}
            alt={`${store.name} logo`}
            className="h-16 w-16 shrink-0 rounded-full border border-border object-cover"
          />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-surface-muted">
            <Storefront size={28} className="text-muted" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold text-foreground">{store.name}</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {store.category && <span>{store.category.name}</span>}
            {place && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} weight="fill" aria-hidden="true" />
                {place}
              </span>
            )}
            {store.distanceKm !== undefined && (
              <span>{store.distanceKm} km away</span>
            )}
            <span className="inline-flex items-center gap-1">
              <ListBullets size={12} aria-hidden="true" />
              {store.listingCount} listing{store.listingCount === 1 ? "" : "s"}
            </span>
          </p>
          {store.description && (
            <p className="mt-2 max-w-xl text-sm text-muted">
              {store.description}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ContactActions
              storeId={store.id}
              contact={store.contact}
            />
            <ReportButton
              targetType="STORE"
              targetId={store.id}
              targetLabel={store.name}
              label="Report store"
            />
          </div>
        </div>
      </header>

      {/* Listings — same feed-card projection as the Window Shop. */}
      <section aria-label={`Listings from ${store.name}`}>
        {listings === null ? (
          <div
            className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
            aria-busy="true"
            aria-label="Loading listings"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted"
              />
            ))}
          </div>
        ) : listings.items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
              <Storefront size={24} className="text-muted" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-foreground">
              No listings yet
            </p>
            <p className="max-w-xs text-xs text-muted">
              This store hasn&rsquo;t published anything yet. Check back soon.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {listings.items.map((card) => (
                <FeedGridCard
                  key={card.id}
                  card={card}
                  viewer={viewerState[card.id] ?? null}
                />
              ))}
            </div>
            {listings.nextCursor && (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="mx-auto mt-4 block rounded-full border border-border bg-surface-muted px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
              >
                {loadingMore ? "Loading…" : "Show more"}
              </button>
            )}
          </>
        )}
      </section>

      {/* Customer reviews — transaction-confirmed feedback for this
          store only; never conflated with engagement reactions. */}
      <StoreReviews slug={slug} storeId={store.id} />
    </main>
  );
}
