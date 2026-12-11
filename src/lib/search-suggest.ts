/**
 * Search autocomplete rows — maps existing public search results
 * (listings, stores, creators) to navigable suggestion entries.
 * No new backend surface: suggestions reuse GET /listings/search,
 * GET /stores and GET /creators/search.
 */

import type { FeedCard } from "./discovery-api";
import type { StoreCard } from "./stores-api";
import type { CreatorSearchResult } from "./creators-api";

export type SuggestionKind = "product" | "service" | "store" | "creator";

export interface SearchSuggestion {
  /** Stable key — doubles as the listbox option id base. */
  key: string;
  kind: SuggestionKind;
  title: string;
  /** Store name for listings, category for stores, @username for creators. */
  subtitle: string | null;
  href: string;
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
