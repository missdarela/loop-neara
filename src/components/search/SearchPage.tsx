"use client";

/**
 * Search — hits GET /api/listings/search (same discovery surface and
 * card shape as the Window Shop feed).
 *
 * The submitted query lives in the URL (?q=) so results are shareable
 * and back/forward navigation works. Type/category/geo filters are
 * local UI state layered on each request; changing any filter starts a
 * fresh search with pagination reset.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Crosshair,
  MagnifyingGlass,
  MapPin,
  Package,
  Storefront,
  Tag,
  User,
  Warning,
  Wrench,
  X,
} from "@phosphor-icons/react";
import {
  fetchCategories,
  findCategory,
  mergeCategoryTrees,
  type Category,
} from "@/lib/categories";
import { CategoryBrowser } from "@/components/categories/CategoryBrowser";
import { CategoryPicker } from "./CategoryPicker";
import {
  searchListings,
  type FeedCard,
  type FeedPage,
  type SearchQuery,
} from "@/lib/discovery-api";
import {
  getStores,
  type StoreCard,
  type StoreListPage,
} from "@/lib/stores-api";
import {
  searchCreators,
  type CreatorSearchResult,
} from "@/lib/creators-api";
import {
  categoryToSuggestion,
  creatorToSuggestion,
  listingToSuggestion,
  matchCategories,
  rankSuggestions,
  storeToSuggestion,
  type SearchSuggestion,
  type SuggestionKind,
} from "@/lib/search-suggest";
import Link from "next/link";
import { FeedGridCard } from "@/components/feed/FeedGridCard";
import { StoreGridCard } from "@/components/stores/StoreGridCard";
import { useAuth } from "@/components/auth/AuthContext";
import {
  getEngagementState,
  type ReactionType,
} from "@/lib/engagement-api";

type TypeFilter = "all" | "PRODUCT" | "SERVICE" | "stores" | "creators";

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "PRODUCT", label: "Products" },
  { value: "SERVICE", label: "Services" },
  { value: "stores", label: "Stores" },
  { value: "creators", label: "Creators" },
];

const RADIUS_OPTIONS = [5, 10, 25, 50] as const;

/** Autocomplete tuning — debounce + minimum term length. */
const SUGGEST_DEBOUNCE_MS = 350;
const SUGGEST_MIN_LEN = 2;
/** Hard cap on rendered rows — categories + entities interleaved. */
const SUGGEST_MAX = 12;
/** Max category rows offered per query — entities keep the majority. */
const SUGGEST_MAX_CATEGORIES = 5;

const KIND_LABEL: Record<SuggestionKind, string> = {
  product: "Product",
  service: "Service",
  store: "Store",
  creator: "Creator",
  category: "Category",
};

interface Geo {
  lat: number;
  lng: number;
  radiusKm: number;
}

/**
 * True when the entry before this one in joint session history is
 * same-origin — i.e. router.back() stays inside FYND. Uses the
 * Navigation API where available (Chrome/Edge, Safari 18.2+); falls
 * back to history.length elsewhere, which can rarely step out to an
 * external referrer but never fires on a fresh tab.
 */
function canGoBackInApp(): boolean {
  const nav = (
    window as unknown as {
      navigation?: {
        currentEntry?: { key: string } | null;
        entries?: () => { key: string; url: string }[];
      };
    }
  ).navigation;
  if (nav?.currentEntry && typeof nav.entries === "function") {
    const entries = nav.entries();
    const i = entries.findIndex((e) => e.key === nav.currentEntry?.key);
    const prev = i > 0 ? entries[i - 1] : undefined;
    if (!prev) return false;
    try {
      return new URL(prev.url).origin === window.location.origin;
    } catch {
      return false;
    }
  }
  return window.history.length > 1;
}

type CreatorListPage = {
  items: CreatorSearchResult[];
  nextCursor: string | null;
};

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; page: FeedPage }
  | { status: "stores"; page: StoreListPage }
  | { status: "creators"; page: CreatorListPage }
  | { status: "empty" }
  | { status: "error"; message: string };

export function SearchPage() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q")?.trim() ?? "";

  const [input, setInput] = useState(q);
  // Filters live in the URL alongside ?q= — shareable, and they survive
  // result → listing/store → back navigation (client state would remount
  // empty since cacheComponents state preservation is off).
  const typeParam = params.get("type");
  const typeFilter: TypeFilter = TYPE_OPTIONS.some((o) => o.value === typeParam)
    ? (typeParam as TypeFilter)
    : "all";
  const categoryId = params.get("category") ?? "";
  // Sale/Rent product-mode filter — only meaningful for PRODUCT (or
  // unscoped "all") listing searches; the UI hides it otherwise.
  const modeParam = params.get("mode");
  const modeFilter: "SALE" | "RENT" | null =
    modeParam === "SALE" || modeParam === "RENT" ? modeParam : null;
  // Condition filter — New / Pre-owned for the thrift collection.
  const conditionParam = params.get("condition");
  const conditionFilter: "NEW" | "PRE_OWNED" | null =
    conditionParam === "NEW" || conditionParam === "PRE_OWNED"
      ? conditionParam
      : null;
  const latParam = params.get("lat");
  const lngParam = params.get("lng");
  const radiusParam = params.get("radiusKm");
  const geo = useMemo<Geo | null>(() => {
    const lat = Number(latParam);
    const lng = Number(lngParam);
    if (
      latParam === null ||
      lngParam === null ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      return null;
    }
    const radiusKm = Number(radiusParam);
    return {
      lat,
      lng,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : 25,
    };
  }, [latParam, lngParam, radiusParam]);
  // Product and service trees are pruned server-side — kept apart so
  // the merged "all" view can union BOTH branches correctly.
  const [productCategories, setProductCategories] = useState<Category[]>([]);
  const [serviceCategories, setServiceCategories] = useState<Category[]>([]);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [state, setState] = useState<SearchState>({ status: "idle" });
  const [loadingMore, setLoadingMore] = useState(false);
  const { status } = useAuth();
  const [viewerState, setViewerState] = useState<
    Record<string, { reaction: ReactionType | null; saved: boolean }>
  >({});

  // Batch the viewer's reaction/save state for listing results.
  useEffect(() => {
    if (status !== "authenticated" || state.status !== "ok") return;
    const listingIds = state.page.items.map((i) => i.id);
    if (listingIds.length === 0) return;
    let cancelled = false;
    getEngagementState({ listingIds })
      .then((s) => {
        if (cancelled) return;
        setViewerState(() => {
          const next: Record<
            string,
            { reaction: ReactionType | null; saved: boolean }
          > = {};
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
  }, [status, state]);

  // Guards against stale responses and duplicate in-flight requests.
  const requestId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Autocomplete dropdown — independent of the committed search state.
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestStatus, setSuggestStatus] = useState<
    "idle" | "loading" | "ok" | "empty" | "error"
  >("idle");
  // -1 = none; suggestions.length = the "Search for …" submit row.
  const [highlight, setHighlight] = useState(-1);
  const suggestSeq = useRef(0);

  // Keep the box in sync when the URL query changes (back/forward nav) —
  // adjust-during-render pattern, not an effect (react-hooks/set-state-in-effect).
  const [prevQ, setPrevQ] = useState(q);
  if (q !== prevQ) {
    setPrevQ(q);
    setInput(q);
  }

  // Focus the input on first mount — that's why the user is here.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Category trees for the filter — one pruned fetch per listing type.
  useEffect(() => {
    let live = true;
    Promise.all([fetchCategories("PRODUCT"), fetchCategories("SERVICE")])
      .then(([products, services]) => {
        if (live) {
          setProductCategories(products);
          setServiceCategories(services);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  /**
   * Autocomplete fetch — scoped to the selected type filter so a
   * "stores" shopper only ever gets store suggestions (one request),
   * while "all" fans out to the three public search endpoints in
   * parallel. Reuses the exact projections the result pages consume.
   */
  const loadSuggestions = useCallback(
    async (term: string, scope: TypeFilter): Promise<SearchSuggestion[]> => {
      if (scope === "stores") {
        const page = await getStores({ q: term, limit: 4 });
        return page.items.map(storeToSuggestion);
      }
      if (scope === "creators") {
        const page = await searchCreators(term);
        return page.creators.slice(0, 4).map(creatorToSuggestion);
      }
      if (scope === "PRODUCT" || scope === "SERVICE") {
        const page = await searchListings({ q: term, type: scope, limit: 6 });
        return page.items.map(listingToSuggestion);
      }
      const [listings, stores, creators] = await Promise.all([
        searchListings({ q: term, limit: 4 }),
        getStores({ q: term, limit: 3 }),
        searchCreators(term),
      ]);
      return [
        ...listings.items.map(listingToSuggestion),
        ...stores.items.map(storeToSuggestion),
        ...creators.creators.slice(0, 3).map(creatorToSuggestion),
      ];
    },
    [],
  );

  // Debounced suggestion fetch. Stale responses are dropped via a
  // sequence counter — an older request can never overwrite newer
  // results. Deferred into the timer so no setState runs synchronously
  // in the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (!suggestOpen) return;
    const term = input.trim();
    const seq = ++suggestSeq.current;
    const timer = window.setTimeout(
      () => {
        if (term.length < SUGGEST_MIN_LEN) {
          setSuggestions([]);
          setSuggestStatus("idle");
          setHighlight(-1);
          return;
        }
        setSuggestStatus("loading");
        // Category matches are local (trees already fetched for the
        // filter) — zero extra requests. Scoped the same way as the
        // category dropdown: stores/creators get none.
        const catForest =
          typeFilter === "PRODUCT"
            ? productCategories
            : typeFilter === "SERVICE"
              ? serviceCategories
              : typeFilter === "all"
                ? mergeCategoryTrees(productCategories, serviceCategories)
                : [];
        const catRows = matchCategories(term, catForest)
          .slice(0, SUGGEST_MAX_CATEGORIES)
          .map(categoryToSuggestion);
        loadSuggestions(term, typeFilter)
          .then((rows) => {
            if (seq !== suggestSeq.current) return;
            const merged = rankSuggestions(term, [...catRows, ...rows]).slice(
              0,
              SUGGEST_MAX,
            );
            setSuggestions(merged);
            setSuggestStatus(merged.length > 0 ? "ok" : "empty");
            setHighlight(-1);
          })
          .catch(() => {
            if (seq !== suggestSeq.current) return;
            setSuggestions([]);
            setSuggestStatus("error");
          });
      },
      term.length < SUGGEST_MIN_LEN ? 0 : SUGGEST_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [
    input,
    typeFilter,
    suggestOpen,
    loadSuggestions,
    productCategories,
    serviceCategories,
  ]);

  const runSearch = useCallback(
    async (cursor?: string) => {
      const id = ++requestId.current;

      if (!cursor) setState({ status: "loading" });
      else setLoadingMore(true);

      try {
        if (typeFilter === "stores") {
          // Store keyword search — GET /api/stores (name + description).
          const page = await getStores({
            q: q || undefined,
            cursor,
            limit: 12,
            ...(geo ?? {}),
          });
          if (id !== requestId.current) return;
          setState((prev) =>
            cursor && prev.status === "stores"
              ? { status: "stores", page: { items: [...prev.page.items, ...page.items], nextCursor: page.nextCursor } }
              : page.items.length > 0
                ? { status: "stores", page }
                : { status: "empty" },
          );
          return;
        }

        if (typeFilter === "creators") {
          // Creator discovery — GET /api/creators/search (username +
          // display name). Needs a term; the idle guard below keeps
          // this branch from firing on an empty query anyway.
          const page = await searchCreators(q, cursor);
          if (id !== requestId.current) return;
          setState((prev) =>
            cursor && prev.status === "creators"
              ? {
                  status: "creators",
                  page: {
                    items: [...prev.page.items, ...page.creators],
                    nextCursor: page.nextCursor,
                  },
                }
              : page.creators.length > 0
                ? {
                    status: "creators",
                    page: {
                      items: page.creators,
                      nextCursor: page.nextCursor,
                    },
                  }
                : { status: "empty" },
          );
          return;
        }

        const query: SearchQuery = {
          q: q || undefined,
          type: typeFilter === "all" ? undefined : typeFilter,
          categoryId: categoryId || undefined,
          listingMode:
            modeFilter && (typeFilter === "PRODUCT" || typeFilter === "all")
              ? modeFilter
              : undefined,
          condition:
            conditionFilter &&
            (typeFilter === "PRODUCT" || typeFilter === "all")
              ? conditionFilter
              : undefined,
          cursor,
          limit: 12,
          ...(geo ?? {}),
        };
        const page = await searchListings(query);
        if (id !== requestId.current) return; // a newer search superseded this
        setState((prev) =>
          cursor && prev.status === "ok"
            ? { status: "ok", page: { items: [...prev.page.items, ...page.items], nextCursor: page.nextCursor } }
            : page.items.length > 0
              ? { status: "ok", page }
              : { status: "empty" },
        );
      } catch (error) {
        if (id !== requestId.current) return;
        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Search failed. Check your connection and try again.",
        });
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [q, typeFilter, categoryId, modeFilter, conditionFilter, geo],
  );

  // Any committed filter change runs a fresh first page — results from
  // the previous filter set are never appended. Deferred one tick so the
  // state updates don't run synchronously inside the effect body.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (
        !q &&
        !categoryId &&
        !geo &&
        (typeFilter === "all" || typeFilter === "creators")
      ) {
        // Nothing to search yet — show the prompt state, not an empty
        // list. Creator search requires a term (name or username).
        setState({ status: "idle" });
        return;
      }
      void runSearch();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [q, typeFilter, categoryId, geo, runSearch]);

  /**
   * Merges param updates into the current /search URL and replaces the
   * entry — filter tweaks never pile up history entries, and scroll is
   * preserved so refining a search doesn't jump the page.
   */
  function navigateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    const qs = next.toString();
    router.replace(qs ? `/search?${qs}` : "/search", { scroll: false });
  }

  /**
   * Back arrow — returns to the surface the user came from (Window Shop,
   * a store, …) via history so scroll and prior state restore. Falls
   * back to Window Shop when this entry has no usable in-app history
   * (direct open / fresh tab).
   */
  function goBack() {
    if (canGoBackInApp()) router.back();
    else router.push("/");
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setSuggestOpen(false);
    const next = input.trim();
    if (next === q) {
      // Same submission — re-run without pushing another history entry.
      void runSearch();
      return;
    }
    navigateParams({ q: next || null });
  }

  /** Commits a term straight to the URL — the suggestion footer row. */
  function commitSearch(term: string) {
    setSuggestOpen(false);
    navigateParams({ q: term });
  }

  /**
   * Activates a suggestion. Entities navigate to their page; category
   * suggestions apply the category filter in place — identical to
   * picking the node in the category dropdown — so the search re-runs
   * scoped to that subtree.
   */
  function selectSuggestion(s: SearchSuggestion) {
    setSuggestOpen(false);
    setHighlight(-1);
    if (s.kind === "category" && s.categoryId) {
      navigateParams({ category: s.categoryId, mode: null });
      return;
    }
    if (s.href) router.push(s.href);
  }

  /** Combobox keys: arrows cycle suggestions + submit row; Enter acts. */
  function onInputKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (!suggestOpen) return;
    const max = suggestions.length; // index max = "Search for …" row
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, max));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, -1));
    } else if (e.key === "Escape") {
      e.preventDefault();
      setSuggestOpen(false);
      setHighlight(-1);
    } else if (e.key === "Enter" && highlight >= 0) {
      e.preventDefault();
      if (highlight === max) {
        commitSearch(input.trim());
        return;
      }
      const s = suggestions[highlight];
      if (s) selectSuggestion(s);
    }
  }

  function clearQuery() {
    setInput("");
    navigateParams({ q: null });
    inputRef.current?.focus();
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoError("Location isn't supported by this browser.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        navigateParams({
          lat: String(pos.coords.latitude),
          lng: String(pos.coords.longitude),
          radiusKm: String(geo?.radiusKm ?? 25),
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoError(
          "Couldn't get your location. Keyword search still works, or use Set location in the header menu.",
        );
      },
      { timeout: 10000 },
    );
  }

  // Category tree for the picker — scoped to the listing type filter.
  // Every node stays selectable: the backend expands a branch id to its
  // whole descendant set.
  const categoryTree = useMemo(
    () =>
      typeFilter === "PRODUCT"
        ? productCategories
        : typeFilter === "SERVICE"
          ? serviceCategories
          : mergeCategoryTrees(productCategories, serviceCategories),
    [typeFilter, productCategories, serviceCategories],
  );

  /**
   * Sale/Rent filter visibility — derived from API `modes`, never
   * hardcoded. Hidden for stores/creators/services and for category
   * subtrees where no leaf allows RENT. With no category selected the
   * check runs against the whole product forest.
   */
  const selectedCategoryNode = useMemo(
    () => (categoryId ? findCategory(categoryTree, categoryId) : null),
    [categoryTree, categoryId],
  );
  const rentInScope = useMemo(() => {
    if (
      typeFilter === "SERVICE" ||
      typeFilter === "stores" ||
      typeFilter === "creators"
    ) {
      return false;
    }
    if (selectedCategoryNode) {
      return selectedCategoryNode.modes?.includes("RENT") ?? false;
    }
    return productCategories.some((n) => n.modes?.includes("RENT"));
  }, [typeFilter, selectedCategoryNode, productCategories]);

  const results =
    state.status === "ok" ||
    state.status === "stores" ||
    state.status === "creators"
      ? state.page.items
      : [];
  const isStoreResults = state.status === "stores";
  const isCreatorResults = state.status === "creators";
  const searching = state.status === "loading";

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          title="Back"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent bg-surface-muted text-foreground transition-colors hover:border-border-strong hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft size={18} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="text-xl font-semibold text-foreground">Search</h1>
      </div>

      {/* Query bar — submit on Enter or the button. */}
      <form onSubmit={submit} className="flex gap-2">
        <div className="relative flex-1">
          <MagnifyingGlass
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={suggestOpen}
            aria-controls="search-suggestions"
            aria-autocomplete="list"
            aria-activedescendant={
              highlight >= 0 ? `search-suggestion-${highlight}` : undefined
            }
            autoComplete="off"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setSuggestOpen(true);
            }}
            onFocus={() => {
              // Don't re-suggest the term already committed in ?q= —
              // the results ARE that term's answer. An empty box still
              // gets the hint panel on focus.
              if (input.trim() === "" || input.trim() !== q) {
                setSuggestOpen(true);
              }
            }}
            onBlur={() => {
              setSuggestOpen(false);
              setHighlight(-1);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search products, services, stores or creators…"
            aria-label="Search listings"
            className="no-native-search-clear h-12 w-full rounded-full border border-border bg-surface-muted pl-11 pr-11 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
          {input && (
            <button
              type="button"
              onClick={clearQuery}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}

          {/* Autocomplete — mousedown is swallowed so clicking a row
              doesn't blur the input before the click lands. Idle and
              loading panels are hint-only, so they're click-transparent
              and never block the filters underneath. */}
          {suggestOpen && (
            <div
              id="search-suggestions"
              role="listbox"
              aria-label="Search suggestions"
              onMouseDown={(e) => e.preventDefault()}
              className={`absolute inset-x-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-border bg-surface py-1.5 shadow-lg ${
                suggestStatus === "idle" || suggestStatus === "loading"
                  ? "pointer-events-none"
                  : ""
              }`}
            >
              {suggestStatus === "idle" && (
                <p className="px-4 py-2.5 text-xs text-muted">
                  {input.trim().length === 0
                    ? "Start typing to see suggestions."
                    : "Keep typing. Suggestions appear after 2 characters."}
                </p>
              )}
              {suggestStatus === "loading" && (
                <p className="px-4 py-2.5 text-xs text-muted" role="status">
                  Searching…
                </p>
              )}
              {suggestStatus === "error" && (
                <p className="px-4 py-2.5 text-xs text-muted" role="alert">
                  Couldn&rsquo;t load suggestions. Press Enter to search
                  anyway.
                </p>
              )}
              {suggestStatus === "empty" && (
                <p className="px-4 py-2.5 text-xs text-muted">
                  No suggestions. Press Enter to search anyway.
                </p>
              )}

              {suggestions.map((s, i) => (
                <button
                  key={s.key}
                  id={`search-suggestion-${i}`}
                  type="button"
                  role="option"
                  aria-selected={i === highlight}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => selectSuggestion(s)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                    i === highlight ? "bg-surface-muted" : ""
                  }`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-muted">
                    {s.kind === "store" ? (
                      <Storefront size={14} aria-hidden="true" />
                    ) : s.kind === "creator" ? (
                      <User size={14} aria-hidden="true" />
                    ) : s.kind === "category" ? (
                      <Tag size={14} aria-hidden="true" />
                    ) : s.kind === "service" ? (
                      <Wrench size={14} aria-hidden="true" />
                    ) : (
                      <Package size={14} aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {s.title}
                    </span>
                    {s.subtitle && (
                      <span className="block truncate text-xs text-muted">
                        {s.subtitle}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {KIND_LABEL[s.kind]}
                  </span>
                </button>
              ))}

              {(suggestStatus === "ok" ||
                suggestStatus === "empty" ||
                suggestStatus === "error") &&
                input.trim().length > 0 && (
                <button
                  id={`search-suggestion-${suggestions.length}`}
                  type="button"
                  role="option"
                  aria-selected={highlight === suggestions.length}
                  onMouseEnter={() => setHighlight(suggestions.length)}
                  onClick={() => commitSearch(input.trim())}
                  className={`flex w-full items-center gap-3 border-t border-border px-4 py-2.5 text-left transition-colors ${
                    highlight === suggestions.length ? "bg-surface-muted" : ""
                  }`}
                >
                  <MagnifyingGlass
                    size={14}
                    className="shrink-0 text-muted"
                    aria-hidden="true"
                  />
                  <span className="truncate text-sm font-semibold text-foreground">
                    Search for “{input.trim()}”
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
        <button
          type="submit"
          disabled={searching}
          className="h-12 shrink-0 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          Search
        </button>
      </form>

      {/* Filters — each change re-runs the search with pagination reset. */}
      <div className="flex flex-wrap items-center gap-2">
        {TYPE_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() =>
              // category/mode belong to a listing type — reset
              navigateParams({
                type: o.value === "all" ? null : o.value,
                category: null,
                mode: null,
              })
            }
            aria-pressed={typeFilter === o.value}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              typeFilter === o.value
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border bg-surface-muted text-muted hover:text-foreground"
            }`}
          >
            {o.label}
          </button>
        ))}

        {/* Category filter applies to listings — hidden for stores and creators. */}
        {typeFilter !== "stores" && typeFilter !== "creators" && categoryTree.length > 0 && (
          <CategoryPicker
            categories={categoryTree}
            value={categoryId}
            onSelect={(id) => navigateParams({ category: id || null, mode: null })}
          />
        )}

        {/* Condition — New / Pre-owned, product scopes only. */}
        {(typeFilter === "PRODUCT" || typeFilter === "all") && (
          <div
            role="group"
            aria-label="Product condition"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted p-1"
          >
            {(
              [
                { value: null, label: "All conditions" },
                { value: "NEW", label: "New" },
                { value: "PRE_OWNED", label: "Pre-owned" },
              ] as const
            ).map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => navigateParams({ condition: c.value })}
                aria-pressed={conditionFilter === c.value}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  conditionFilter === c.value
                    ? "bg-accent text-accent-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {/* Sale/Rent — only where the selected scope supports it. */}
        {rentInScope && (
          <div
            role="group"
            aria-label="Listing mode"
            className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted p-1"
          >
            {(
              [
                { value: null, label: "All" },
                { value: "SALE", label: "For sale" },
                { value: "RENT", label: "For rent" },
              ] as const
            ).map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => navigateParams({ mode: m.value })}
                aria-pressed={modeFilter === m.value}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  modeFilter === m.value
                    ? "bg-accent text-accent-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        {geo ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-accent bg-accent-soft px-3 py-1.5 text-xs font-semibold text-foreground">
            <MapPin size={12} weight="fill" className="text-accent" aria-hidden="true" />
            Near me ·{" "}
            <select
              value={geo.radiusKm}
              onChange={(e) =>
                navigateParams({ radiusKm: e.target.value })
              }
              aria-label="Search radius"
              className="bg-transparent text-xs font-semibold focus:outline-none"
            >
              {RADIUS_OPTIONS.map((km) => (
                <option key={km} value={km}>
                  {km} km
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                navigateParams({ lat: null, lng: null, radiusKm: null })
              }
              aria-label="Clear location filter"
              className="text-muted transition-colors hover:text-foreground"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground disabled:opacity-60"
          >
            <Crosshair size={14} className="text-accent" aria-hidden="true" />
            {locating ? "Locating…" : "Near me"}
          </button>
        )}
      </div>

      {geoError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-muted"
        >
          <Warning size={14} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
          {geoError}
        </p>
      )}

      {/* Result states */}
      {state.status === "idle" && (
        <div className="py-4">
          <p className="text-sm text-muted">
            Search products and services near you, or browse by category.
          </p>
          {/* Category discovery — picking a node applies the ?category=
              filter and runs the listing search scoped to that subtree. */}
          {categoryTree.length > 0 && (
            <CategoryBrowser
              className="mt-4"
              title="Browse categories"
              tree={categoryTree}
              selectedId={categoryId || null}
              onSelect={(node) =>
                navigateParams({ category: node.id, mode: null })
              }
            />
          )}
        </div>
      )}

      {searching && (
        <div
          role="status"
          aria-label="Searching"
          className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] animate-pulse rounded-xl bg-surface-muted"
            />
          ))}
        </div>
      )}

      {state.status === "empty" && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            {typeFilter === "SERVICE" ? (
              <Wrench size={24} className="text-muted" aria-hidden="true" />
            ) : (
              <MagnifyingGlass size={24} className="text-muted" aria-hidden="true" />
            )}
          </span>
          <p className="text-sm font-semibold text-foreground">
            {typeFilter === "SERVICE"
              ? `No services${q ? ` matching “${q}”` : ""} right now`
              : `No results${q ? ` for “${q}”` : ""}`}
          </p>
          <p className="max-w-xs text-xs text-muted">
            {typeFilter === "SERVICE"
              ? "Try different keywords, another service category, or a wider search area."
              : "Try different keywords, a broader category, or a larger radius."}
          </p>
          {typeFilter === "SERVICE" && (
            <button
              type="button"
              onClick={() => {
                navigateParams({ type: "PRODUCT", category: null, mode: null });
              }}
              className="mt-1 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              Browse products instead
            </button>
          )}
        </div>
      )}

      {state.status === "error" && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            <Warning size={24} className="text-danger" aria-hidden="true" />
          </span>
          <p role="alert" className="max-w-sm text-sm text-muted">
            {state.message}
          </p>
          <button
            type="button"
            onClick={() => void runSearch()}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Try again
          </button>
        </div>
      )}

      {(state.status === "ok" || state.status === "stores" || state.status === "creators") && (
        <>
          <p className="text-xs text-muted">
            {results.length} result{results.length === 1 ? "" : "s"}
            {q ? ` for “${q}”` : ""}
          </p>
          {isCreatorResults ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {(results as CreatorSearchResult[]).map((creator) => (
                <Link
                  key={creator.id}
                  href={`/creators/${creator.username}`}
                  className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
                >
                  {creator.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL
                    <img
                      src={creator.avatarUrl}
                      alt=""
                      className="h-12 w-12 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-sm font-semibold text-muted">
                      {(creator.displayName || creator.fallbackName || creator.username || "?")
                        .slice(0, 1)
                        .toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {creator.displayName || creator.fallbackName || creator.username}
                    </p>
                    <p className="truncate text-xs text-muted">
                      @{creator.username}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {creator.followersCount} follower{creator.followersCount === 1 ? "" : "s"}
                      {" · "}
                      {creator.postsCount} post{creator.postsCount === 1 ? "" : "s"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : isStoreResults ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {(results as StoreCard[]).map((store) => (
                <StoreGridCard key={store.id} store={store} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {(results as FeedCard[]).map((card) => (
                <FeedGridCard
                  key={card.id}
                  card={card}
                  viewer={viewerState[card.id] ?? null}
                />
              ))}
            </div>
          )}
          {state.page.nextCursor && (
            <button
              type="button"
              onClick={() => void runSearch(state.page.nextCursor ?? undefined)}
              disabled={loadingMore}
              className="mx-auto mt-2 rounded-full border border-border bg-surface-muted px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
            >
              {loadingMore ? "Loading…" : "Show more"}
            </button>
          )}
        </>
      )}
    </main>
  );
}
