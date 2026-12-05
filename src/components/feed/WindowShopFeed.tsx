"use client";

/**
 * Window Shop feed — the primary discovery surface. Mobile: vertical
 * snap-scroll of cards. Tablet/desktop: responsive grid. Cursor-
 * paginated with in-flight dedupe; anonymous-safe.
 *
 * Tabs:
 *  - Window Shop ("foryou"): unified feed — vendor listings + creator
 *    posts merged server-side via GET /feed.
 *  - Products / Services: listing-only feed filtered by type.
 *  - Following (authenticated only): creator posts from followed
 *    creators via GET /feed/following.
 *  - Stores: store directory (StoresFeed owns its fetching).
 *
 * The trailing location icon is a discovery filter, not a tab — the
 * selected location window applies to listing-backed tabs. Creator
 * posts carry no coordinates, so geo-filtered feeds are listing-only
 * (the backend excludes them honestly).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowClockwise,
  MagnifyingGlass,
  MapPin,
  Users,
  WifiSlash,
} from "@phosphor-icons/react";
import { getFeed, type FeedQuery } from "@/lib/discovery-api";
import {
  getFollowingFeed,
  getUnifiedFeed,
  type UnifiedFeedPage,
} from "@/lib/creators-api";
import { useAuth } from "@/components/auth/AuthContext";
import { appendUnique, itemKey, toUnifiedPage } from "@/lib/unified-feed";
import { LocationPickerDialog } from "../LocationPickerDialog";
import { FeedCard as ListingFeedCard } from "./FeedCard";
import { FeedCtaCard } from "./FeedCtaCard";
import { FeedGridCard } from "./FeedGridCard";
import { CreatorFeedCard } from "./CreatorFeedCard";
import { CreatorGridCard } from "./CreatorGridCard";
import { StoresFeed } from "./StoresFeed";

type FeedTab = "foryou" | "products" | "services" | "following" | "stores";

const BASE_TABS: { id: FeedTab; label: string }[] = [
  { id: "foryou", label: "Window Shop" },
  { id: "products", label: "Products" },
  { id: "services", label: "Services" },
  { id: "stores", label: "Stores" },
];

const FOLLOWING_TAB: { id: FeedTab; label: string } = {
  id: "following",
  label: "Following",
};

export interface Geo {
  lat: number;
  lng: number;
  radiusKm: number;
}

export function WindowShopFeed({
  initialPage,
  initialError,
  initialGeo,
}: {
  initialPage: UnifiedFeedPage | null;
  initialError: string | null;
  /** Geo window supplied via URL (?lat&lng&radiusKm) — written by the
   *  location picker. Applies to listing-backed tabs. */
  initialGeo?: Geo | null;
}) {
  const { status } = useAuth();
  const isAnon = status === "unauthenticated";
  const isAuthed = status === "authenticated";
  const [tab, setTab] = useState<FeedTab>("foryou");
  const [page, setPage] = useState<UnifiedFeedPage | null>(initialPage);
  const [error, setError] = useState<string | null>(initialError);
  const [loadingMore, setLoadingMore] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const router = useRouter();
  // The picker navigates with ?lat&lng&radiusKm → the page remounts
  // this feed (keyed on geo), so geo stays prop-derived per mount.
  const geo = initialGeo ?? null;

  const tabs = isAuthed
    ? [BASE_TABS[0], FOLLOWING_TAB, ...BASE_TABS.slice(1)]
    : BASE_TABS;

  // One sentinel per layout — only the visible one can intersect.
  const sentinelMobileRef = useRef<HTMLDivElement>(null);
  const sentinelDesktopRef = useRef<HTMLDivElement>(null);
  const inflight = useRef(false);
  const pageRef = useRef<UnifiedFeedPage | null>(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  const fetchPage = useCallback(
    async (cursor?: string): Promise<UnifiedFeedPage> => {
      if (tab === "following") {
        return getFollowingFeed({ limit: 10, ...(cursor ? { cursor } : {}) });
      }
      if (tab === "foryou") {
        return getUnifiedFeed({
          limit: 10,
          ...(cursor ? { cursor } : {}),
          ...(geo ?? {}),
        });
      }
      const q: FeedQuery = { limit: 10, ...(cursor ? { cursor } : {}) };
      if (tab === "products") q.type = "PRODUCT";
      if (tab === "services") q.type = "SERVICE";
      if (geo) {
        q.lat = geo.lat;
        q.lng = geo.lng;
        q.radiusKm = geo.radiusKm;
      }
      return toUnifiedPage(await getFeed(q));
    },
    [tab, geo],
  );

  const loadFirstPage = useCallback(async () => {
    inflight.current = true;
    setError(null);
    // Null page renders the skeleton (screen 8) between tab switches.
    setPage(null);
    try {
      setPage(await fetchPage());
    } catch {
      setError("Something went wrong");
      setPage(null);
    } finally {
      inflight.current = false;
    }
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    const current = pageRef.current;
    if (!current?.nextCursor || inflight.current) return;
    inflight.current = true;
    setLoadingMore(true);
    try {
      const next = await fetchPage(current.nextCursor);
      // Dedupe by kind+id in case a row shifted position between requests.
      setPage((prev) => (prev ? appendUnique(prev, next) : next));
    } catch {
      // Keep loaded items; sentinel retries on next intersection.
    } finally {
      inflight.current = false;
      setLoadingMore(false);
    }
  }, [fetchPage]);

  // Refetch when the tab or geo window changes — the first render's
  // "foryou" matches the server-fetched initial page, so the effect
  // skips its first run. The Stores tab owns its own fetching.
  const filterKey = `${tab}:${geo ? `${geo.lat},${geo.lng},${geo.radiusKm}` : ""}`;
  const filterRef = useRef(filterKey);
  useEffect(() => {
    if (tab === "stores" || filterRef.current === filterKey) return;
    filterRef.current = filterKey;
    void loadFirstPage();
  }, [tab, filterKey, loadFirstPage]);

  // Infinite scroll — fetch the next page when a sentinel nears the end.
  // The hidden layout's sentinel can't intersect, so only one fires.
  useEffect(() => {
    const nodes = [sentinelMobileRef.current, sentinelDesktopRef.current].filter(
      (n): n is HTMLDivElement => n !== null,
    );
    if (nodes.length === 0) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void loadMore();
      },
      { rootMargin: "800px" },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [loadMore]);

  const selectTab = (next: FeedTab) => setTab(next);

  const filtersActive = tab !== "foryou" || geo !== null;
  const clearFilters = () => {
    setTab("foryou");
    // Drop the location window too — navigating to "/" remounts the
    // feed unfiltered.
    if (geo) router.push("/");
  };

  const tabBar = (
    <div className="relative z-10 flex gap-2 overflow-x-auto px-4 py-3 no-scrollbar md:px-6">
      {tabs.map((t) => {
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => selectTab(t.id)}
            aria-pressed={active}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
              active
                ? "bg-accent text-accent-foreground"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            {t.id === "following" && <Users size={14} weight="bold" />}
            {t.label}
          </button>
        );
      })}
      {/* Location control — a discovery filter, not a tab. Opens the
          picker; the filled coral pin signals an active location window.
          Hidden on Following: creator posts carry no coordinates. */}
      {tab !== "following" && (
        <button
          type="button"
          onClick={() => setLocationOpen(true)}
          aria-label={geo ? `Location set — ${geo.radiusKm} km radius` : "Set location"}
          aria-haspopup="dialog"
          className={`ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
            geo
              ? "bg-accent text-accent-foreground"
              : "bg-surface-muted text-muted hover:text-foreground"
          }`}
        >
          <MapPin size={16} weight={geo ? "fill" : "regular"} aria-hidden />
        </button>
      )}
    </div>
  );

  // ---- states (design screens 8–10) ----

  // Stores tab — the view fetches and renders itself; the listing
  // states below only apply to the content tabs.
  if (tab === "stores") {
    return (
      <main className="flex-1">
        {tabBar}
        <StoresFeed geo={geo} />
        <LocationPickerDialog
          open={locationOpen}
          onClose={() => setLocationOpen(false)}
        />
      </main>
    );
  }

  // Screen 10 — error.
  if (error && !page) {
    return (
      <main className="flex flex-1 flex-col">
        {tabBar}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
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
      </main>
    );
  }

  // Screen 8 — skeleton while a page is loading.
  if (!page) {
    return (
      <main className="flex-1">
        {tabBar}
        <div
          className="grid grid-cols-2 gap-3 px-4 pb-8 md:grid-cols-3 md:px-6 xl:grid-cols-4"
          aria-busy="true"
          aria-label="Loading feed"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted"
            />
          ))}
        </div>
      </main>
    );
  }

  // Screen 9 — no matches.
  if (page.items.length === 0) {
    return (
      <main className="flex-1">
        {tabBar}
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
          <MagnifyingGlass size={40} className="text-muted" weight="duotone" />
          <p className="text-lg font-semibold text-foreground">
            {tab === "following" ? "Nothing here yet" : "No matches found"}
          </p>
          <p className="max-w-sm text-sm text-muted">
            {tab === "following"
              ? "Follow creators to see their posts here."
              : filtersActive
                ? "Try a different search term or adjust your filters."
                : "No published content yet — check back soon as sellers and creators start posting."}
          </p>
          {filtersActive && tab !== "following" && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              Clear filters
            </button>
          )}
        </div>
      </main>
    );
  }

  // Screens 1–2 (mobile snap feed) + 11 (desktop grid).
  return (
    <div className="flex-1">
      {tabBar}

      {/* Mobile — vertical snap feed */}
      <div className="h-[calc(100dvh-9.5rem)] snap-y snap-mandatory overflow-y-scroll no-scrollbar md:hidden">
        {page.items.map((item) => (
          <div key={itemKey(item)} className="h-full w-full">
            {item.kind === "listing" ? (
              <ListingFeedCard card={item.card} />
            ) : (
              <CreatorFeedCard post={item.post} />
            )}
          </div>
        ))}
        {page.nextCursor && (
          <div
            ref={sentinelMobileRef}
            className="flex h-24 items-center justify-center"
            aria-hidden
          >
            <p className="text-xs text-muted">
              {loadingMore ? "Loading more…" : ""}
            </p>
          </div>
        )}
      </div>

      {/* Tablet/desktop — poster grid with hover-to-play */}
      <div className="hidden md:block">
        <div className="grid grid-cols-3 gap-4 px-6 pb-10 xl:grid-cols-4">
          {page.items.flatMap((item, index) => {
            const nodes = [
              item.kind === "listing" ? (
                <FeedGridCard key={itemKey(item)} card={item.card} />
              ) : (
                <CreatorGridCard key={itemKey(item)} post={item.post} />
              ),
            ];
            if (isAnon && (index + 1) % 6 === 0) {
              nodes.push(<FeedCtaCard key={`cta-${index}`} />);
            }
            return nodes;
          })}
        </div>
        {page.nextCursor && (
          <div
            ref={sentinelDesktopRef}
            className="flex h-24 items-center justify-center"
            aria-hidden
          >
            <p className="text-xs text-muted">
              {loadingMore ? "Loading more…" : ""}
            </p>
          </div>
        )}
        {!page.nextCursor && (
          <div className="flex h-24 items-center justify-center">
            <p className="text-xs text-muted">
              You&rsquo;ve reached the end — for now.
            </p>
          </div>
        )}
      </div>

      <LocationPickerDialog
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
      />
    </div>
  );
}
