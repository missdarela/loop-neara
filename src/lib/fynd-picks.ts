/**
 * Context-aware Fynd Picks (Window Shop discovery panel) — pure logic,
 * no React, no fetching. Builds a serialisable "picks request" from the
 * active feed tab + current theatre item + shopper context, and shapes
 * results into panel rows.
 *
 * Honesty rule (design spec U6, carried forward): nothing here is a
 * recommendation engine. Every rule is a deterministic filter over
 * real endpoints:
 *
 *   foryou     → GET /feed?categoryId=<resolved>   ("Same category")
 *   nearby     → GET /feed?<area>&categoryId=<resolved?> ("Near your location")
 *   following  → GET /feed/following                ("From people you follow")
 *   products   → GET /feed?type=PRODUCT             ("Related products")
 *   services   → GET /feed?type=SERVICE             ("Related services")
 *   stores     → GET /stores?<area-geo?>            ("More stores")
 *
 * Category resolution: listings carry category.slug → id via the
 * categories tree. Creator posts have no category field — a topic only
 * matches when it literally equals a category slug or name
 * (case-insensitive). No match → graceful empty state, never a fake
 * or unrelated recommendation.
 */

import type { Category } from "./categories";
import type { UnifiedFeedItem, UnifiedFeedQuery } from "./creators-api";
import type { StoreCard, StoreQuery } from "./stores-api";
import type { FeedTab } from "./feed-tabs";
import { areaToFeedQuery, type NearbyArea } from "./nearby-area";
import { itemKey } from "./unified-feed";

/** Rows requested per picks fetch — a couple extra so excluding the
    current item still fills the panel. */
export const FYND_PICKS_FETCH_LIMIT = 10;
export const FYND_PICKS_DISPLAY_LIMIT = 8;

export type PicksRequest =
  | {
      type: "empty";
      title: string;
      body: string;
    }
  | {
      type: "fetch";
      /** Stable cache + stale-response key. */
      key: string;
      /** Why these items appear — the panel's reason label. */
      reason: string;
      source: "unified" | "following" | "stores";
      unified?: UnifiedFeedQuery;
      stores?: StoreQuery;
      /** itemKey of the theatre item to hide from results. */
      excludeKey?: string;
      emptyTitle: string;
      emptyBody: string;
    };

function findCategoryIdBySlug(
  categories: Category[],
  slug: string,
): string | null {
  const want = slug.toLowerCase();
  for (const c of categories) {
    if (c.slug.toLowerCase() === want) return c.id;
    const hit = findCategoryIdBySlug(c.children ?? [], slug);
    if (hit) return hit;
  }
  return null;
}

function findCategoryByMatch(
  categories: Category[],
  match: (c: Category) => boolean,
): Category | null {
  for (const c of categories) {
    if (match(c)) return c;
    const hit = findCategoryByMatch(c.children ?? [], match);
    if (hit) return hit;
  }
  return null;
}

/**
 * Category id for the current theatre item, or null when none can be
 * determined honestly:
 * - listing  → category.slug resolved through the categories tree
 * - creator → a post topic that literally equals a category slug/name
 * Anything else (no topics, unknown slug, deprecated category) → null.
 */
export function resolveItemCategoryId(
  item: UnifiedFeedItem | undefined,
  categories: Category[],
): string | null {
  if (!item) return null;
  if (item.kind === "listing") {
    return findCategoryIdBySlug(categories, item.card.category.slug);
  }
  const topics = item.post.topics
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (topics.length === 0) return null;
  const hit = findCategoryByMatch(
    categories,
    (c) =>
      topics.includes(c.slug.toLowerCase()) ||
      topics.includes(c.name.toLowerCase()),
  );
  return hit?.id ?? null;
}

export interface BuildPicksOptions {
  feedTab: FeedTab;
  /** Current theatre item — undefined on browse tabs (no selection). */
  item: UnifiedFeedItem | undefined;
  /** Shopper's Nearby area — null when unset. */
  area: NearbyArea | null;
  /** Toolbar category filter (products/services tabs). */
  categoryId: string | null;
  /**
   * Discovery-panel chip selection — overrides the resolved/toolbar
   * category where category filtering applies (foryou, nearby,
   * products, services). null = the default contextual picks.
   */
  picksCategoryId?: string | null;
  categories: Category[];
  isAuthed: boolean;
}

export function buildPicksRequest(opts: BuildPicksOptions): PicksRequest {
  const {
    feedTab,
    item,
    area,
    categoryId,
    picksCategoryId,
    categories,
    isAuthed,
  } = opts;
  const excludeKey = item ? itemKey(item) : undefined;
  const base = {
    limit: FYND_PICKS_FETCH_LIMIT,
    sort: "recommended" as const,
  };

  switch (feedTab) {
    case "foryou": {
      const catId = picksCategoryId ?? resolveItemCategoryId(item, categories);
      if (!catId) {
        return {
          type: "empty",
          title: "No category match",
          body: "This post isn't linked to a category, so there are no same-category picks to show.",
        };
      }
      return {
        type: "fetch",
        key: `foryou:cat:${catId}`,
        reason: "Same category",
        source: "unified",
        unified: { ...base, categoryId: catId },
        excludeKey,
        emptyTitle: "Nothing else in this category",
        emptyBody: "No other published items match this category right now.",
      };
    }

    case "nearby": {
      if (!area) {
        return {
          type: "empty",
          title: "Pick a location",
          body: "Set your shopping location to see picks from vendors near you.",
        };
      }
      const catId = picksCategoryId ?? resolveItemCategoryId(item, categories);
      const areaKey = JSON.stringify(areaToFeedQuery(area));
      return {
        type: "fetch",
        key: `nearby:${areaKey}:cat:${catId ?? "any"}`,
        reason: "Near your location",
        source: "unified",
        unified: {
          ...base,
          ...areaToFeedQuery(area),
          ...(catId ? { categoryId: catId } : {}),
        },
        excludeKey,
        emptyTitle: "Nothing nearby right now",
        emptyBody: "No other items match this area yet — try widening your search.",
      };
    }

    case "following": {
      if (!isAuthed) {
        return {
          type: "empty",
          title: "Sign in to follow",
          body: "Fynd Picks from people you follow needs an account.",
        };
      }
      return {
        type: "fetch",
        key: "following",
        reason: "From people you follow",
        source: "following",
        unified: { limit: FYND_PICKS_FETCH_LIMIT },
        excludeKey,
        emptyTitle: "Nothing new from people you follow",
        emptyBody: "Follow more creators to fill this space.",
      };
    }

    case "products":
    case "services": {
      const isProduct = feedTab === "products";
      const effCat = picksCategoryId ?? categoryId;
      return {
        type: "fetch",
        key: `${feedTab}:cat:${effCat ?? "all"}`,
        reason: isProduct ? "Related products" : "Related services",
        source: "unified",
        unified: {
          ...base,
          type: isProduct ? "PRODUCT" : "SERVICE",
          sort: "newest",
          ...(effCat ? { categoryId: effCat } : {}),
        },
        emptyTitle: isProduct
          ? "No more products here"
          : "No more services here",
        emptyBody: "Try a different category or check back soon.",
      };
    }

    case "stores": {
      const geo =
        area?.mode === "radius"
          ? {
              lat: area.lat,
              lng: area.lng,
              radiusKm: area.radiusKm,
            }
          : null;
      const geoKey = geo ? JSON.stringify(geo) : "all";
      return {
        type: "fetch",
        key: `stores:${geoKey}`,
        reason: geo ? "Stores near you" : "More stores",
        source: "stores",
        stores: { limit: FYND_PICKS_FETCH_LIMIT, ...(geo ?? {}) },
        emptyTitle: "No more stores to show",
        emptyBody: "Check back as more stores join FYND.",
      };
    }
  }
}

/** Deep link for a pick row — listings go to the public listing page,
    creator posts to the public permalink, stores to the store page. */
export function pickHref(item: UnifiedFeedItem): string {
  if (item.kind === "listing") return `/listings/${item.card.slug}`;
  return `/creators/${item.post.creator.username}/posts/${item.id}`;
}

export function storePickHref(store: StoreCard): string {
  return `/stores/${store.slug}`;
}

/** Filter fetched unified items down to displayable picks: drop the
    current theatre item and cap at the display limit. */
export function toPicks(
  items: UnifiedFeedItem[],
  excludeKey: string | undefined,
): UnifiedFeedItem[] {
  return items
    .filter((it) => (excludeKey ? itemKey(it) !== excludeKey : true))
    .slice(0, FYND_PICKS_DISPLAY_LIMIT);
}

/** Same exclusion + cap for store cards (no current-item exclusion —
    stores tab has no theatre selection). */
export function toStorePicks(stores: StoreCard[]): StoreCard[] {
  return stores.slice(0, FYND_PICKS_DISPLAY_LIMIT);
}
