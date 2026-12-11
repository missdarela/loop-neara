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

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Crosshair,
  MagnifyingGlass,
  MapPin,
  Warning,
  X,
} from "@phosphor-icons/react";
import {
  fetchCategories,
  flattenCategories,
  mergeCategoryTrees,
  type Category,
} from "@/lib/categories";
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

interface Geo {
  lat: number;
  lng: number;
  radiusKm: number;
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
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [categoryId, setCategoryId] = useState("");
  // Product and service trees are pruned server-side — kept apart so
  // the merged "all" view can union BOTH branches correctly.
  const [productCategories, setProductCategories] = useState<Category[]>([]);
  const [serviceCategories, setServiceCategories] = useState<Category[]>([]);
  const [geo, setGeo] = useState<Geo | null>(null);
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
              : "Search failed — check your connection and try again.",
        });
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [q, typeFilter, categoryId, geo],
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

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = input.trim();
    if (next === q) {
      // Same submission — re-run without pushing another history entry.
      void runSearch();
      return;
    }
    router.replace(next ? `/search?q=${encodeURIComponent(next)}` : "/search");
  }

  function clearQuery() {
    setInput("");
    router.replace("/search");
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
        setGeo((prev) => ({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          radiusKm: prev?.radiusKm ?? 25,
        }));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoError(
          "Couldn't get your location. Keyword search still works — or use Set location in the header menu.",
        );
      },
      { timeout: 10000 },
    );
  }

  // Flattened, indented option list — every tree node works because
  // the backend expands a branch id to its whole descendant set.
  const visibleCategories = useMemo(() => {
    const tree =
      typeFilter === "PRODUCT"
        ? productCategories
        : typeFilter === "SERVICE"
          ? serviceCategories
          : mergeCategoryTrees(productCategories, serviceCategories);
    return flattenCategories(tree);
  }, [typeFilter, productCategories, serviceCategories]);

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
      <h1 className="text-xl font-semibold text-foreground">Search</h1>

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
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Search products, services, stores or creators…"
            aria-label="Search listings"
            className="h-12 w-full rounded-full border border-border bg-surface-muted pl-11 pr-11 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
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
            onClick={() => {
              setTypeFilter(o.value);
              setCategoryId(""); // category belongs to a listing type — reset
            }}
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
        {typeFilter !== "stores" && typeFilter !== "creators" && visibleCategories.length > 0 && (
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Filter by category"
            className="h-8 rounded-full border border-border bg-surface-muted px-3 text-xs font-semibold text-foreground transition-colors hover:border-border-strong focus:border-accent focus:outline-none"
          >
            <option value="">All categories</option>
            {visibleCategories.map((c) => (
              <option key={c.id} value={c.id} title={c.description ?? undefined}>
                {c.label}
              </option>
            ))}
          </select>
        )}

        {geo ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-accent bg-accent-soft px-3 py-1.5 text-xs font-semibold text-foreground">
            <MapPin size={12} weight="fill" className="text-accent" aria-hidden="true" />
            Near me ·{" "}
            <select
              value={geo.radiusKm}
              onChange={(e) =>
                setGeo({ ...geo, radiusKm: Number(e.target.value) })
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
              onClick={() => setGeo(null)}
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
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-muted">
            <MagnifyingGlass size={24} className="text-muted" aria-hidden="true" />
          </span>
          <p className="text-sm text-muted">
            Search products and services near you.
          </p>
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
            <MagnifyingGlass size={24} className="text-muted" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-foreground">
            No results{q ? ` for “${q}”` : ""}
          </p>
          <p className="max-w-xs text-xs text-muted">
            Try different keywords, a broader category, or a larger radius.
          </p>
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
