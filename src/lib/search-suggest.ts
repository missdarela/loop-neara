/**
 * Search autocomplete rows — maps existing public search results
 * (listings, stores, creators) plus locally-held category trees to
 * navigable suggestion entries.
 *
 * Remote suggestions reuse GET /listings/search, GET /stores and
 * GET /creators/search — no dedicated suggest endpoint. Category
 * suggestions are computed client-side from the same pruned trees the
 * category filter already fetches, so they cost no extra requests.
 */

import type { FeedCard } from "./discovery-api";
import type { StoreCard } from "./stores-api";
import type { CreatorSearchResult } from "./creators-api";
import type { Category } from "./categories";

export type SuggestionKind =
  | "product"
  | "service"
  | "store"
  | "creator"
  | "category";

export interface SearchSuggestion {
  /** Stable key — doubles as the listbox option id base. */
  key: string;
  kind: SuggestionKind;
  title: string;
  /** Store name for listings, category path for categories, @username for creators. */
  subtitle: string | null;
  /** Navigation target — absent for categories, which apply a filter in place. */
  href?: string;
  /** Set only for kind==="category" — the categoryId to apply as a filter. */
  categoryId?: string;
}

export function listingToSuggestion(card: FeedCard): SearchSuggestion {
  return {
    key: `listing:${card.id}`,
    kind: card.type === "SERVICE" ? "service" : "product",
    title: card.title,
    subtitle: card.store.name,
    href: `/listings/${card.slug}`,
  };
}

export function storeToSuggestion(store: StoreCard): SearchSuggestion {
  return {
    key: `store:${store.id}`,
    kind: "store",
    title: store.name,
    subtitle: store.category?.name ?? null,
    href: `/stores/${store.slug}`,
  };
}

export function creatorToSuggestion(
  creator: CreatorSearchResult,
): SearchSuggestion {
  return {
    key: `creator:${creator.id}`,
    kind: "creator",
    title:
      creator.displayName || creator.fallbackName || creator.username || "Creator",
    subtitle: creator.username ? `@${creator.username}` : null,
    href: `/creators/${creator.username}`,
  };
}

// ─── categories ────────────────────────────────────────────────────────

export interface CategoryMatch {
  id: string;
  name: string;
  /** Ancestor names root→parent, e.g. ["Fashion", "Clothing"]; [] for roots. */
  path: string[];
}

/** Depth-first walk producing every node (branches included) with its path. */
function walkCategories(nodes: Category[], path: string[] = []): CategoryMatch[] {
  return nodes.flatMap((c) => {
    const next = [...path, c.name];
    return [
      { id: c.id, name: c.name, path },
      ...walkCategories(c.children, next),
    ];
  });
}

function normalize(term: string): string {
  return term.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Category nodes whose name contains `term` (case-insensitive,
 * whitespace-normalised). `forest` should already be scoped/deduped by
 * the caller (e.g. mergeCategoryTrees for the "all" scope). Matches are
 * returned exact → prefix → contains, preserving tree order within a
 * rank so parents surface before their children.
 */
export function matchCategories(
  term: string,
  forest: Category[],
): CategoryMatch[] {
  const q = normalize(term);
  if (!q) return [];
  const rank = (name: string) => {
    const n = name.toLowerCase();
    if (n === q) return 0;
    if (n.startsWith(q)) return 1;
    return 2;
  };
  return walkCategories(forest)
    .filter((c) => c.name.toLowerCase().includes(q))
    .sort((a, b) => rank(a.name) - rank(b.name));
}

export function categoryToSuggestion(match: CategoryMatch): SearchSuggestion {
  return {
    key: `category:${match.id}`,
    kind: "category",
    title: match.name,
    subtitle: match.path.length > 0 ? match.path.join(" › ") : null,
    categoryId: match.id,
  };
}

// ─── ranking ───────────────────────────────────────────────────────────

/**
 * Relevance rank for one suggestion against the typed term —
 * exact title, then title prefix, then title substring, then a
 * subtitle-only hit (e.g. matched the store name or @username, not the
 * displayed title). Case-insensitive.
 */
function suggestionRank(term: string, s: SearchSuggestion): number {
  const q = normalize(term);
  const title = s.title.toLowerCase();
  if (title === q) return 0;
  if (title.startsWith(q)) return 1;
  if (title.includes(q)) return 2;
  if ((s.subtitle ?? "").toLowerCase().includes(q)) return 3;
  return 4;
}

/**
 * Stable relevance sort — best matches first, original order preserved
 * within a rank (remote rows arrive newest-first, categories in tree
 * order). Used to interleave category + entity suggestions.
 */
export function rankSuggestions(
  term: string,
  rows: SearchSuggestion[],
): SearchSuggestion[] {
  return rows
    .map((s, i) => ({ s, i, r: suggestionRank(term, s) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(({ s }) => s);
}
