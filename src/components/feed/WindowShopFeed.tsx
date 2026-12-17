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
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowClockwise,
  MagnifyingGlass,
  WifiSlash,
} from "@phosphor-icons/react";
import { getFeed, type FeedQuery } from "@/lib/discovery-api";
import {
  getFollowingFeed,
  getUnifiedFeed,
  type UnifiedFeedPage,
} from "@/lib/creators-api";
import type { FeedSort, FeedTab } from "@/lib/feed-tabs";
import { apiRequest } from "@/lib/api";
import type { Category } from "@/lib/categories";
import {
  deleteNearbyPreference,
  getNearbyPreference,
  saveNearbyPreference,
} from "@/lib/users-api";
import {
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
import { PlaybackCoordinator } from "@/components/media/PlaybackCoordinator";
import { useMediaQuery } from "@/components/media/use-media-query";
import { useIsDesktopShell, useIsWidePanel } from "@/components/media/use-breakpoints";
import { useStageSize } from "@/components/media/use-stage-size";
import { LocationPickerDialog } from "../LocationPickerDialog";
import { InterestsPrompt } from "@/components/categories/InterestsPrompt";
import { CommentsPanelContext, type CommentsPanelValue } from "@/components/engagement/comments-panel";
import { DiscoveryPanel } from "./DiscoveryPanel";
import {
  isImmersiveFeedTab,
  type DiscoveryTab,
} from "@/lib/discovery-panel";
import { FeedToolbar } from "./FeedToolbar";
import { ShellTopBar } from "./ShellTopBar";
import { WindowShopShell } from "./WindowShopShell";
import { VideoTheatre } from "./VideoTheatre";
import { NavRailContainer } from "./NavRailContainer";
import { FeedCard as ListingFeedCard } from "./FeedCard";
import { FeedCtaCard } from "./FeedCtaCard";
import { FeedGridCard } from "./FeedGridCard";
import { CreatorFeedCard } from "./CreatorFeedCard";
import { CreatorGridCard } from "./CreatorGridCard";
import { StoresFeed } from "./StoresFeed";

type SortMode = FeedSort;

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
  // Single-mount responsive layout: only the active breakpoint's tree
  // renders, so feed videos/observers/preloads are never duplicated.
  // SSR + first client render use the mobile layout (mobile-first);
  // matchMedia corrects it right after hydration.
  const isDesktop = useMediaQuery("(min-width: 768px)", false);
  // ≥1024px mounts the desktop shell (nav rail + theatre/grid centre).
  const isShell = useIsDesktopShell();
  // ≥1280px adds the right discovery panel and routes the rail's
  // comment button to it (below xl comments stay in the sheet).
  const isWidePanel = useIsWidePanel();
  // Theatre state — only consumed by the ≥1024px shell branch. The
  // ref mirrors the index so keyboard/wheel navigation can compute the
  // next position without waiting for a render.
  const [theatreIndex, setTheatreIndex] = useState(0);
  const theatreIndexRef = useRef(0);
  // Set when the user navigates past the loaded tail — the index
  // advances once the next cursor page lands (see loadMore).
  const pendingAdvance = useRef(false);
  // Feed-level mute, shared across theatre items — lifted here so the
  // stage and cards agree on one value.
  const [feedMuted, setFeedMuted] = useState(true);
  // Discovery panel tab — the single source of truth shared by the tab
  // buttons and the theatre card's comment button (Phase 1B).
  const [panelTab, setPanelTab] = useState<DiscoveryTab>("fyndPicks");
  // Chrome above the 9:16 stage at ≥lg: the global header/banner are
  // gated off on this route, so only the shell top bar (~57px), the
  // compact filter row (~45px) and breathing room (~18px) remain.
  const theatreChrome = 120;
  // The stage is also clamped against the centre column's real width:
  // rail (280px) + discovery panel (340px at xl) + gutter reserve.
  const stageReservedWidth =
    280 + (isWidePanel ? 340 : 0) + 64;
  const stageSize = useStageSize(theatreChrome, stageReservedWidth);
  const [tab, setTab] = useState<FeedTab>(
    initialTab ?? (initialGeo || initialStates ? "nearby" : "foryou"),
  );
  // Immersive tabs render the theatre; browse tabs render grids.
  // Both are panel-eligible at ≥xl — Fynd Picks is context-aware per
  // tab (see lib/fynd-picks.ts), while comments/store context only
  // exists on immersive tabs. Exception: an immersive tab whose stage
  // is too short falls back to the grid, and the panel hides with it —
  // its comments/store context has no theatre target there.
  const immersiveTab = isImmersiveFeedTab(tab);
  const theatreActive = isShell && immersiveTab && stageSize !== null;
  const panelActive =
    isShell && isWidePanel && (!immersiveTab || theatreActive);
  const [page, setPage] = useState<UnifiedFeedPage | null>(initialPage);
  const [error, setError] = useState<string | null>(initialError);
  const [loadingMore, setLoadingMore] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  /** New / Pre-owned condition filter — products tab only. */
  const [condition, setCondition] = useState<"NEW" | "PRE_OWNED" | null>(null);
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

  // Memoised — FeedToolbar's scroll-fade effect depends on the array
  // identity, so it must stay stable across unrelated re-renders.
  const tabs = useMemo(
    () =>
      isAuthed
        ? [BASE_TABS[0], BASE_TABS[1], FOLLOWING_TAB, ...BASE_TABS.slice(2)]
        : BASE_TABS,
    [isAuthed],
  );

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
  const inflight = useRef(false);
  const pageRef = useRef<UnifiedFeedPage | null>(page);
  useEffect(() => {
    pageRef.current = page;
  }, [page]);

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
      if (tab === "products") {
        q.type = "PRODUCT";
        if (condition) q.condition = condition;
      }
      if (tab === "services") q.type = "SERVICE";
      // 'nearest' only makes sense against a radius area; the sort
      // picker also disables it without one.
      q.sort =
        sort === "nearest" && area?.mode !== "radius"
          ? "newest"
          : sort;
      return toUnifiedPage(await getFeed(q));
    },
    [tab, area, categoryId, condition, sort, isAnon],
  );

  const loadFirstPage = useCallback(async () => {
    inflight.current = true;
    setError(null);
    // Null page renders the skeleton (screen 8) between tab switches.
    setPage(null);
    theatreIndexRef.current = 0;
    pendingAdvance.current = false;
    setTheatreIndex(0);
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
      // Theatre navigation requested past the loaded tail — now that
      // new items exist, step forward into them.
      if (pendingAdvance.current) {
        pendingAdvance.current = false;
        theatreIndexRef.current += 1;
        setTheatreIndex((i) => i + 1);
      }
    } catch {
      // Keep loaded items; sentinel retries on next intersection.
    } finally {
      inflight.current = false;
      setLoadingMore(false);
    }
  }, [fetchPage]);

  // Theatre navigation — step within the loaded page, or pull the next
  // cursor page when stepping past the tail (index advances in loadMore
  // via pendingAdvance). No-op below the first item or with no items.
  const goTheatre = useCallback(
    (delta: 1 | -1) => {
      const items = pageRef.current?.items ?? [];
      if (items.length === 0) return;
      const next = theatreIndexRef.current + delta;
      if (next < 0) return;
      if (next < items.length) {
        theatreIndexRef.current = next;
        setTheatreIndex(next);
        return;
      }
      const current = pageRef.current;
      if (current?.nextCursor && !inflight.current) {
        pendingAdvance.current = true;
        void loadMore();
      }
    },
    [loadMore],
  );

  // Refetch when the tab, area, category or sort changes — the first
  // render's "foryou" matches the server-fetched initial page, so the
  // effect skips its first run. The Stores tab owns its own fetching.
  // The server-side initial page is always the unfiltered Window Shop.
  // When a URL area seed opens on Nearby, the first filter effect run
  // must fetch rather than skip.
  const areaKey = area ? JSON.stringify(area) : "";
  const filterKey = `${tab}:${areaKey}:${categoryId ?? ""}:${condition ?? ""}:${sort}`;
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
    // Re-subscribe whenever the mounted sentinel node changes: mobile↔
    // desktop (isDesktop), shell mount/unmount (isShell) and theatre↔
    // grid swaps inside the shell (theatreActive) all replace the node.
  }, [loadMore, isDesktop, isShell, theatreActive]);

  const selectTab = (next: FeedTab) => setTab(next);

  // ---- desktop shell + discovery panel (Phase 1A/1B) ----

  // Comment-count bridge: the theatre card's EngagementBar owns the
  // badge; the panel's CommentsBody reports counts through this map.
  const commentCountHandlersRef = useRef(
    new Map<string, (count: number) => void>(),
  );
  const commentsPanelValue = useMemo<CommentsPanelValue>(
    () => ({
      available: panelActive,
      openComments: () => setPanelTab("comments"),
      registerCountHandler: (key, fn) => {
        commentCountHandlersRef.current.set(key, fn);
        return () => {
          if (commentCountHandlersRef.current.get(key) === fn) {
            commentCountHandlersRef.current.delete(key);
          }
        };
      },
      emitCount: (key, count) => {
        commentCountHandlersRef.current.get(key)?.(count);
      },
    }),
    [panelActive],
  );

  const filtersActive =
    tab !== "foryou" || area !== null || categoryId !== null;
  const clearFilters = () => {
    setTab("foryou");
    setCategoryId(null);
    setCondition(null);
    setSort("recommended");
    applyArea(null);
  };

  const showFilters = FILTER_TABS.includes(tab);
  const sortOptions =
    tab === "products" || tab === "services" ? LISTING_SORTS : UNIFIED_SORTS;

  // Tab strip + filter row — extracted to FeedToolbar (Phase 0). All
  // state stays here; the toolbar is presentational. `compact` is the
  // desktop-shell variant: the nav rail owns tab navigation, so the
  // pill strip is dropped and only area + filter controls remain.
  const toolbarNode = (compact: boolean) => (
    <FeedToolbar
      tabs={tabs}
      tab={tab}
      onSelectTab={selectTab}
      area={area}
      onOpenLocation={() => setLocationOpen(true)}
      showFilters={showFilters}
      categories={categories}
      categoryId={categoryId}
      onSelectCategory={setCategoryId}
      condition={tab === "products" ? condition : null}
      onConditionChange={setCondition}
      sort={sort}
      sortOptions={sortOptions}
      onSortChange={setSort}
      compact={compact}
    />
  );
  const tabBar = toolbarNode(false);
  const tabBarCompact = toolbarNode(true);

  // ---- states (design screens 8–10) ----
  // Non-feed states render identically in both layouts — the shell
  // only changes the frame around them. The toolbar stays outside so
  // the compact variant can be swapped in for the shell.
  let stateContent: ReactNode = null;

  // Stores tab — the view fetches and renders itself; the listing
  // states below only apply to the content tabs.
  if (tab === "stores") {
    stateContent = (
      <StoresFeed
        geo={area?.mode === "radius"
          ? { lat: area.lat, lng: area.lng, radiusKm: area.radiusKm }
          : null}
      />
    );
  } else if (error && !page) {
    // Screen 10 — error.
    stateContent = (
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
    );
  } else if (!page) {
    // Screen 8 — skeleton while a page is loading.
    stateContent = (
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
    );
  } else if (page.items.length === 0) {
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
    stateContent = (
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
    );
  }

  // ---- feed layouts ----
  // Mobile snap feed and the desktop poster grid are extracted so the
  // ≥1024px shell can pick theatre vs grid without duplicating markup.
  // Both are null without a loaded page (stateContent covers that).

  const mobileSnap = page ? (
    // Mobile — vertical snap feed. Height subtracts the measured
    // chrome (66px header + ~48px tab row + ~33px category row) and,
    // for anonymous shoppers, the ~55px join banner so the last card
    // is never covered. Only mounted below md — the desktop grid
    // below owns ≥md so videos never double-mount.
    <div
      className={`${
        isAnon
          ? "h-[calc(100dvh-12.75rem)]"
          : "h-[calc(100dvh-9.25rem)]"
      } snap-y snap-mandatory overflow-y-scroll no-scrollbar`}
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
  ) : null;

  // Tablet/desktop — poster grid with hover-to-play. Also the shell's
  // fallback when the 9:16 stage can't fit the viewport (short screens).
  const desktopGrid = page ? (
    <div>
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
  ) : null;

  // Theatre shows when the shell is active AND the stage fits; a null
  // stageSize (viewport too short) falls back to the poster grid.
  const safeTheatreIndex = Math.min(
    theatreIndex,
    Math.max((page?.items.length ?? 1) - 1, 0),
  );
  const theatre =
    page && stageSize && immersiveTab ? (
      <VideoTheatre
        items={page.items}
        index={safeTheatreIndex}
        hasMore={Boolean(page.nextCursor)}
        loadingMore={loadingMore}
        onNavigate={goTheatre}
        viewerState={viewerState}
        muted={feedMuted}
        onMutedChange={setFeedMuted}
        stageSize={stageSize}
        chromeHeight={theatreChrome}
      />
    ) : null;

  // Screens 1–2 (mobile snap feed) + 11 (desktop grid) + the Phase 1A
  // theatre. The ≥1024px shell swaps the frame; below it the layout is
  // byte-for-byte the previous one.
  return (
    <div className="flex-1">
      {isShell ? (
        <CommentsPanelContext.Provider value={commentsPanelValue}>
          <WindowShopShell
            rail={<NavRailContainer activeTab={tab} />}
            header={
              <ShellTopBar
                area={area}
                onOpenLocation={() => setLocationOpen(true)}
              />
            }
            toolbar={tabBarCompact}
            panel={
              panelActive && page && page.items.length > 0 ? (
                <DiscoveryPanel
                  activeTab={panelTab}
                  onSelectTab={setPanelTab}
                  items={page.items}
                  index={safeTheatreIndex}
                  feedTab={tab}
                  area={area}
                  categoryId={categoryId}
                  categories={categories}
                  isAuthed={isAuthed}
                />
              ) : undefined
            }
          >
            {/* Feed playback scope — see the non-shell branch below. */}
            <PlaybackCoordinator>
              {stateContent ?? theatre ?? desktopGrid}
            </PlaybackCoordinator>
          </WindowShopShell>
        </CommentsPanelContext.Provider>
      ) : (
        <>
          {tabBar}
          {stateContent ? (
            <div className="flex flex-1 flex-col">{stateContent}</div>
          ) : (
            /* Feed playback scope — feed videos coordinate (one active
               player) only inside this provider; detail/permalink
               surfaces render VideoPlayer without `coordinated` and
               stay independent. */
            <PlaybackCoordinator>
              {!isDesktop && mobileSnap}
              {isDesktop && desktopGrid}
            </PlaybackCoordinator>
          )}
        </>
      )}

      <LocationPickerDialog
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        initial={area}
        onApply={applyArea}
      />
      <InterestsPrompt />
    </div>
  );
}
