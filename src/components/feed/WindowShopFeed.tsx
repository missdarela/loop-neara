"use client";

/**
 * Window Shop feed — the primary discovery surface. Mobile: vertical
 * snap-scroll of cards. Tablet/desktop: responsive grid. Cursor-
 * paginated with in-flight dedupe; anonymous-safe.
 *
 * Tabs:
 *  - Window Shop ("foryou"): unified feed — vendor listings + creator
 *    posts merged server-side via GET /feed. The Nearby area is NEVER
 *    applied here — it is a cross-location stream by design.
 *  - Nearby: the same unified stream scoped to the shopper's saved
 *    search area (a place+radius or explicit states).
 *  - Products / Services: listing-only feeds filtered by type; these
 *    also respect the Nearby area and add price/nearest sorting.
 *  - Following (authenticated only): creator posts from followed
 *    creators via GET /feed/following — independent of Nearby.
 *  - Stores: store directory (StoresFeed owns its fetching).
 *
 * The location pin is the Nearby area picker, not a tab. The saved
 * area persists in localStorage always and on the shopper's account
 * when signed in (GET/PUT/DELETE /users/me/nearby-preference).
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ArrowClockwise,
  CaretDown,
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
import { apiRequest } from "@/lib/api";
import type { Category } from "@/lib/categories";
import {
  deleteNearbyPreference,
  getNearbyPreference,
  saveNearbyPreference,
} from "@/lib/users-api";
import {
  areaLabel,
  areaToFeedQuery,
  isNearbyArea,
  loadLocalArea,
  manualWins,
  saveLocalArea,
  type NearbyArea,
} from "@/lib/nearby-area";
import { useAuth } from "@/components/auth/AuthContext";
import {
  getEngagementState,
  type ReactionType,
} from "@/lib/engagement-api";
import { appendUnique, itemKey, toUnifiedPage } from "@/lib/unified-feed";
import { LocationPickerDialog } from "../LocationPickerDialog";
import { FeedCard as ListingFeedCard } from "./FeedCard";
import { FeedCtaCard } from "./FeedCtaCard";
import { FeedGridCard } from "./FeedGridCard";
import { CreatorFeedCard } from "./CreatorFeedCard";
import { CreatorGridCard } from "./CreatorGridCard";
import { StoresFeed } from "./StoresFeed";

type FeedTab =
  | "foryou"
  | "nearby"
  | "products"
  | "services"
  | "following"
  | "stores";

type SortMode =
  | "recommended"
  | "newest"
  | "nearest"
  | "price_asc"
  | "price_desc";

const BASE_TABS: { id: FeedTab; label: string }[] = [
  { id: "foryou", label: "Window Shop" },
  { id: "nearby", label: "Nearby" },
  { id: "products", label: "Products" },
  { id: "services", label: "Services" },
  { id: "stores", label: "Stores" },
];

const FOLLOWING_TAB: { id: FeedTab; label: string } = {
  id: "following",
  label: "Following",
};

const UNIFIED_SORTS: { id: SortMode; label: string }[] = [
  { id: "recommended", label: "Recommended" },
  { id: "newest", label: "Newest" },
];

const LISTING_SORTS: { id: SortMode; label: string }[] = [
  { id: "recommended", label: "Recommended" },
  { id: "newest", label: "Newest" },
  { id: "nearest", label: "Nearest" },
  { id: "price_asc", label: "Price: low to high" },
  { id: "price_desc", label: "Price: high to low" },
];

/** Tabs that show category shortcuts + the sort control. */
const FILTER_TABS: FeedTab[] = ["foryou", "nearby", "products", "services"];

export interface Geo {
  lat: number;
  lng: number;
  radiusKm: number;
}

export function WindowShopFeed({
  initialPage,
  initialError,
  initialGeo,
  initialStates,
  initialTab,
}: {
  initialPage: UnifiedFeedPage | null;
  initialError: string | null;
  /** Legacy ?lat&lng&radiusKm link — seeds a session-only radius area. */
  initialGeo?: Geo | null;
  /** Legacy ?states=Name,Name link — seeds a session-only states area. */
  initialStates?: string | null;
  /** ?tab= deep link (Nearby/Following from the More menu, shared links). */
  initialTab?: FeedTab | null;
}) {
  const { status } = useAuth();
  const isAnon = status === "unauthenticated";
  const isAuthed = status === "authenticated";
  const [tab, setTab] = useState<FeedTab>(
    initialTab ?? (initialGeo || initialStates ? "nearby" : "foryou"),
  );
  const [page, setPage] = useState<UnifiedFeedPage | null>(initialPage);
  const [error, setError] = useState<string | null>(initialError);
  const [loadingMore, setLoadingMore] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sort, setSort] = useState<SortMode>("recommended");
  /** Viewer engagement state keyed by item id (reaction + saved). */
  const [viewerState, setViewerState] = useState<
    Record<string, { reaction: ReactionType | null; saved: boolean }>
  >({});

  // The shopper's Nearby area. Legacy URL params seed a session-only
  // area — shared links never overwrite a saved preference.
  const [area, setArea] = useState<NearbyArea | null>(() => {
    if (initialGeo) {
      return {
        mode: "radius",
        lat: initialGeo.lat,
        lng: initialGeo.lng,
        radiusKm: initialGeo.radiusKm,
        label: `Within ${initialGeo.radiusKm} km`,
        source: "manual",
      };
    }
    if (initialStates) {
      const list = initialStates.split(",").map((s) => s.trim()).filter(Boolean);
      if (list.length > 0) {
        return {
          mode: "states",
          states: list,
          label: list.length === 1 ? list[0] : `${list[0]} + ${list.length - 1} more`,
          source: "manual",
        };
      }
    }
    return null;
  });

  const tabs = isAuthed
    ? [BASE_TABS[0], BASE_TABS[1], FOLLOWING_TAB, ...BASE_TABS.slice(2)]
    : BASE_TABS;

  // An anonymous visitor on a shared Following link falls back to Window
  // Shop once auth resolves — the tab is hidden and its feed needs a token.
  // Deferred like the area hydration below (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (!isAnon || tab !== "following") return;
    queueMicrotask(() => setTab("foryou"));
  }, [isAnon, tab]);

  // Hydrate the saved area: localStorage immediately, then the account
  // preference for signed-in shoppers. A saved manual pick always wins
  // over an auto suggestion — on either side. `areaHydrated` flips once
  // BOTH sources have had their say so the Nearby prompt below doesn't
  // open before a saved preference arrives.
  const [areaHydrated, setAreaHydrated] = useState(
    () => Boolean(initialGeo || initialStates),
  );
  useEffect(() => {
    if (initialGeo || initialStates || status === "loading") return;
    let cancelled = false;
    // Deferred — localStorage is an external system read; doing it in
    // a microtask avoids a synchronous setState inside the effect body.
    queueMicrotask(() => {
      const local = loadLocalArea();
      if (!cancelled && local) setArea((prev) => manualWins(prev, local));
    });
    if (status !== "authenticated") {
      queueMicrotask(() => {
        if (!cancelled) setAreaHydrated(true);
      });
      return () => {
        cancelled = true;
      };
    }
    getNearbyPreference()
      .then((pref) => {
        if (cancelled || !pref || !isNearbyArea(pref)) return;
        setArea((prev) => manualWins(prev, pref as NearbyArea));
      })
      .catch(() => {
        /* preference fetch is best-effort; local area still applies */
      })
      .finally(() => {
        if (!cancelled) setAreaHydrated(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Nearby is meaningless without an area — open the picker instead of
  // silently fetching the global feed. Fires on tab clicks AND on
  // ?tab=nearby deep links, once hydration settles (deps unchanged on
  // picker close — it doesn't reopen on its own).
  useEffect(() => {
    if (!areaHydrated || tab !== "nearby" || area) return;
    // Deferred — see the anonymous-following effect above.
    queueMicrotask(() => setLocationOpen(true));
  }, [areaHydrated, tab, area]);

  // Load the category tree once for the shortcut row. Categories are
  // database-backed — if the request fails the row simply stays hidden.
  useEffect(() => {
    apiRequest<{ categories: Category[] }>("/categories")
      .then((r) => setCategories(r.categories))
      .catch(() => setCategories([]));
  }, []);

  /** Persist an area choice to this device and (when signed in) the account. */
  const applyArea = useCallback(
    (next: NearbyArea | null) => {
      setArea(next);
      saveLocalArea(next);
      if (isAuthed) {
        if (next) {
          void saveNearbyPreference(next).catch(() => {
            /* local persistence already applied */
          });
        } else {
          void deleteNearbyPreference().catch(() => {});
        }
      }
      // Applying an area lands the shopper on Nearby — that's what the
      // area is for. Clearing stays on the current tab.
      if (next && tab !== "nearby") setTab("nearby");
    },
    [isAuthed, tab],
  );

  // One sentinel per layout — only the visible one can intersect.
  const sentinelMobileRef = useRef<HTMLDivElement>(null);
  const sentinelDesktopRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const chipRowRef = useRef<HTMLDivElement | null>(null);
  const inflight = useRef(false);
  const pageRef = useRef<UnifiedFeedPage | null>(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  // The tab and category strips scroll horizontally on narrow screens.
  // A soft right-edge fade signals hidden content until the strip
  // reaches its end; it re-applies whenever the strip's contents or
  // width change (tab switch, auth state, category load, area label).
  useEffect(() => {
    const update = (el: HTMLDivElement | null) => {
      if (!el) return;
      const overflowing = el.scrollWidth - el.clientWidth > 4;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      const mask = overflowing && !atEnd
        ? "linear-gradient(to right, black 78%, transparent 100%)"
        : "";
      el.style.maskImage = mask;
      el.style.setProperty("-webkit-mask-image", mask);
    };
    const strips = [tabStripRef.current, chipRowRef.current];
    const onScroll = (e: Event) =>
      update(e.currentTarget as HTMLDivElement);
    const onResize = () => strips.forEach(update);
    for (const el of strips) {
      if (!el) continue;
      update(el);
      el.addEventListener("scroll", onScroll, { passive: true });
    }
    window.addEventListener("resize", onResize);
    return () => {
      for (const el of strips) {
        el?.removeEventListener("scroll", onScroll);
      }
      window.removeEventListener("resize", onResize);
    };
  }, [tab, categories, area, isAuthed]);

  // Arrow keys scroll a focused strip horizontally — standard carousel
  // keyboard behaviour for the pill rows.
  const onStripKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.currentTarget.scrollBy({
      left: (e.key === "ArrowRight" ? 1 : -1) * e.currentTarget.clientWidth * 0.8,
      behavior: "smooth",
    });
  };

  // Batch-fetch the viewer's reaction/save state for the loaded items —
  // one request per page change, only when signed in. Results merge
  // into viewerState so appended pages keep earlier entries.
  useEffect(() => {
    if (!isAuthed || !page || page.items.length === 0) return;
    const listingIds: string[] = [];
    const creatorPostIds: string[] = [];
    for (const item of page.items) {
      if (item.kind === "listing") listingIds.push(item.id);
      else creatorPostIds.push(item.id);
    }
    let cancelled = false;
    getEngagementState({ listingIds, creatorPostIds })
      .then((s) => {
        if (cancelled) return;
        setViewerState((prev) => {
          const next = { ...prev };
          for (const id of [...listingIds, ...creatorPostIds]) {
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
  }, [isAuthed, page]);

  const fetchPage = useCallback(
    async (cursor?: string): Promise<UnifiedFeedPage> => {
      const paged = { limit: 10, ...(cursor ? { cursor } : {}) };
      if (tab === "following") {
        // An anon deep-linker has no token — serve Window Shop until the
        // auth guard below resets the tab; avoids a guaranteed 401.
        if (isAnon) return getUnifiedFeed(paged);
        // Following is location-independent by design.
        return getFollowingFeed(paged);
      }
      if (tab === "foryou") {
        // Window Shop is deliberately cross-location — the Nearby area
        // never restricts it. Category + recommended/newest only.
        return getUnifiedFeed({
          ...paged,
          ...(categoryId ? { categoryId } : {}),
          sort: sort === "newest" ? "newest" : "recommended",
        });
      }
      if (tab === "nearby") {
        // No area → no fetch. Nearby without a selection must not fall
        // back to the global stream; the picker prompt handles it.
        if (!area) return { items: [], nextCursor: null };
        return getUnifiedFeed({
          ...paged,
          ...areaToFeedQuery(area),
          ...(categoryId ? { categoryId } : {}),
          sort: sort === "newest" ? "newest" : "recommended",
        });
      }
      const q: FeedQuery = {
        ...paged,
        ...areaToFeedQuery(area),
        ...(categoryId ? { categoryId } : {}),
      };
      if (tab === "products") q.type = "PRODUCT";
      if (tab === "services") q.type = "SERVICE";
      // 'nearest' only makes sense against a radius area; the sort
      // picker also disables it without one.
      q.sort =
        sort === "nearest" && area?.mode !== "radius"
          ? "newest"
          : sort;
      return toUnifiedPage(await getFeed(q));
    },
    [tab, area, categoryId, sort, isAnon],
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

  // Refetch when the tab, area, category or sort changes — the first
  // render's "foryou" matches the server-fetched initial page, so the
  // effect skips its first run. The Stores tab owns its own fetching.
  // The server-side initial page is always the unfiltered Window Shop.
  // When a URL area seed opens on Nearby, the first filter effect run
  // must fetch rather than skip.
  const areaKey = area ? JSON.stringify(area) : "";
  const filterKey = `${tab}:${areaKey}:${categoryId ?? ""}:${sort}`;
  const filterRef = useRef(
    initialGeo || initialStates || initialTab ? "__seeded__" : filterKey,
  );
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

  const filtersActive =
    tab !== "foryou" || area !== null || categoryId !== null;
  const clearFilters = () => {
    setTab("foryou");
    setCategoryId(null);
    setSort("recommended");
    applyArea(null);
  };

  const showFilters = FILTER_TABS.includes(tab);
  const sortOptions =
    tab === "products" || tab === "services" ? LISTING_SORTS : UNIFIED_SORTS;

  const tabBar = (
    <div className="relative z-10">
      <div
        ref={tabStripRef}
        onKeyDown={onStripKeyDown}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 py-2 no-scrollbar md:px-6"
      >
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTab(t.id)}
              aria-pressed={active}
              className={`inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                active
                  ? "bg-accent text-accent-foreground"
                  : "bg-surface-muted text-muted hover:text-foreground"
              }`}
            >
              {t.id === "following" && <Users size={14} weight="bold" />}
              {t.id === "nearby" && <MapPin size={14} weight="bold" />}
              {t.label}
            </button>
          );
        })}

        {/* Area picker — always visible on location-scoped tabs. Shows
            the active area so the search scope is never ambiguous. */}
        {tab !== "following" && (
          <button
            type="button"
            onClick={() => setLocationOpen(true)}
            aria-label={
              area ? `Search area: ${areaLabel(area)}` : "Set location"
            }
            aria-haspopup="dialog"
            className={`ml-auto inline-flex max-w-52 shrink-0 snap-start items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
              area
                ? "bg-accent text-accent-foreground"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            <MapPin size={15} weight={area ? "fill" : "regular"} aria-hidden />
            <span className="truncate">{areaLabel(area)}</span>
          </button>
        )}
        {/* Trailing spacer — guarantees the last pill keeps breathing
            room even if the container's end padding is not counted in
            the scrollable overflow. */}
        <div className="w-2 shrink-0" aria-hidden />
      </div>

      {/* Category shortcuts + sort — the database category tree drives
          the chips; "All" resets to the unfiltered stream. */}
      {showFilters && (
        <div
          ref={chipRowRef}
          onKeyDown={onStripKeyDown}
          className="flex snap-x snap-proximity items-center gap-2 overflow-x-auto px-4 pb-2 no-scrollbar md:px-6"
        >
          <button
            type="button"
            onClick={() => setCategoryId(null)}
            aria-pressed={categoryId === null}
            className={`shrink-0 snap-start rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              categoryId === null
                ? "bg-foreground text-background"
                : "bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            All
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() =>
                setCategoryId((prev) => (prev === c.id ? null : c.id))
              }
              aria-pressed={categoryId === c.id}
              className={`shrink-0 snap-start rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                categoryId === c.id
                  ? "bg-foreground text-background"
                  : "bg-surface-muted text-muted hover:text-foreground"
              }`}
            >
              {c.name}
            </button>
          ))}

          <div className="relative ml-auto shrink-0 snap-start">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortMode)}
              aria-label="Sort feed"
              className="appearance-none rounded-full bg-surface-muted py-1 pl-3 pr-7 text-xs font-semibold text-muted focus:outline-none"
            >
              {sortOptions.map((s) => (
                <option
                  key={s.id}
                  value={s.id}
                  disabled={s.id === "nearest" && area?.mode !== "radius"}
                >
                  {s.label}
                </option>
              ))}
            </select>
            <CaretDown
              size={12}
              weight="bold"
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden
            />
          </div>
          <div className="w-2 shrink-0" aria-hidden />
        </div>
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
        <StoresFeed
          geo={area?.mode === "radius"
            ? { lat: area.lat, lng: area.lng, radiusKm: area.radiusKm }
            : null}
        />
        <LocationPickerDialog
          open={locationOpen}
          onClose={() => setLocationOpen(false)}
          initial={area}
          onApply={applyArea}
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
        <LocationPickerDialog
          open={locationOpen}
          onClose={() => setLocationOpen(false)}
          initial={area}
          onApply={applyArea}
        />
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
        <LocationPickerDialog
          open={locationOpen}
          onClose={() => setLocationOpen(false)}
          initial={area}
          onApply={applyArea}
        />
      </main>
    );
  }

  // Screen 9 — per-tab empty states.
  if (page.items.length === 0) {
    const emptyCopy: Record<FeedTab, { title: string; body: string }> = {
      foryou: {
        title: "We're finding more interesting things for you.",
        body: categoryId
          ? "Try a different category. Nothing here matches that filter yet."
          : "No published content yet. Check back soon as sellers and creators start posting.",
      },
      nearby: area
        ? {
            title: "Nothing nearby just yet.",
            body: "Try expanding your search area.",
          }
        : {
            title: "See what's near you.",
            body: "Pick a place to search around, or choose one or more states.",
          },
      products: {
        title: "We're finding more interesting things for you.",
        body: "Try a different category or adjust your filters.",
      },
      services: {
        title: "No services listed here yet.",
        body: categoryId
          ? "Nothing in this category right now. Try another category, or check back soon as providers join."
          : "No providers have listed services yet. Check back soon, or browse products and stores in the meantime.",
      },
      following: {
        title: "Your feed is waiting.",
        body: "Follow creators to see their latest posts.",
      },
      stores: { title: "", body: "" }, // Stores tab renders earlier.
    };
    const copy = emptyCopy[tab];
    return (
      <main className="flex-1">
        {tabBar}
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
          <MagnifyingGlass size={40} className="text-muted" weight="duotone" />
          <p className="text-lg font-semibold text-foreground">{copy.title}</p>
          <p className="max-w-sm text-sm text-muted">{copy.body}</p>
          {tab === "nearby" ? (
            <button
              type="button"
              onClick={() => setLocationOpen(true)}
              className="mt-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              {area ? "Change search area" : "Select a location"}
            </button>
          ) : (
            filtersActive &&
            tab !== "following" && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
              >
                Clear filters
              </button>
            )
          )}
        </div>
        <LocationPickerDialog
          open={locationOpen}
          onClose={() => setLocationOpen(false)}
          initial={area}
          onApply={applyArea}
        />
      </main>
    );
  }

  // Screens 1–2 (mobile snap feed) + 11 (desktop grid).
  return (
    <div className="flex-1">
      {tabBar}

      {/* Mobile — vertical snap feed. Height subtracts the measured
          chrome (66px header + ~48px tab row + ~33px category row) and,
          for anonymous shoppers, the ~55px join banner so the last card
          is never covered. */}
      <div
        className={`${
          isAnon
            ? "h-[calc(100dvh-12.75rem)]"
            : "h-[calc(100dvh-9.25rem)]"
        } snap-y snap-mandatory overflow-y-scroll no-scrollbar md:hidden`}
      >
        {page.items.map((item) => (
          <div key={itemKey(item)} className="h-full w-full">
            {item.kind === "listing" ? (
              <ListingFeedCard
                card={item.card}
                viewer={viewerState[item.id] ?? null}
              />
            ) : (
              <CreatorFeedCard
                post={item.post}
                viewer={viewerState[item.id] ?? null}
              />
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
                <FeedGridCard
                  key={itemKey(item)}
                  card={item.card}
                  viewer={viewerState[item.id] ?? null}
                />
              ) : (
                <CreatorGridCard
                  key={itemKey(item)}
                  post={item.post}
                  viewer={viewerState[item.id] ?? null}
                />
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
              You&rsquo;ve reached the end for now.
            </p>
          </div>
        )}
      </div>

      <LocationPickerDialog
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        initial={area}
        onApply={applyArea}
      />
    </div>
  );
}
