/**
 * Pure unified-feed helpers — shared by the Window Shop feed component and
 * covered by unit tests. Extracted from WindowShopFeed so the merge/dedupe
 * logic can be verified without DOM rendering.
 */

import type { FeedCard, FeedPage } from "./discovery-api";
import type {
  CreatorFeedMedia,
  UnifiedFeedItem,
  UnifiedFeedPage,
} from "./creators-api";

/** Wrap a listing-only feed page into the unified item shape. */
export function toUnifiedPage(page: FeedPage): UnifiedFeedPage {
  return {
    items: page.items.map((card) => ({
      kind: "listing" as const,
      id: card.id,
      publishedAt: card.publishedAt,
      card,
    })),
    nextCursor: page.nextCursor,
  };
}

/** Stable React key / dedupe key — kind-qualified so a listing id can never
 *  collide with a creator post id. */
export function itemKey(item: UnifiedFeedItem): string {
  return `${item.kind}:${item.id}`;
}

/**
 * Append `next` to `prev`, dropping items already present (kind+id).
 * Used for cursor pagination where a row can shift between requests.
 */
export function appendUnique(
  prev: UnifiedFeedPage,
  next: UnifiedFeedPage,
): UnifiedFeedPage {
  const seen = new Set(prev.items.map(itemKey));
  return {
    items: [
      ...prev.items,
      ...next.items.filter((i) => {
        const k = itemKey(i);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      }),
    ],
    nextCursor: next.nextCursor,
  };
}

/**
 * Defensive media ordering for carousels — the backend already returns media
 * ordered by sortOrder, but sort again client-side so rendering order is
 * guaranteed regardless of transport quirks.
 */
export function sortCreatorMedia(
  media: CreatorFeedMedia[],
): CreatorFeedMedia[] {
  return [...media].sort((a, b) => a.sortOrder - b.sortOrder);
}

/** Type guard — discriminates the unified feed item union. */
export function isListingItem(
  item: UnifiedFeedItem,
): item is Extract<UnifiedFeedItem, { kind: "listing" }> {
  return item.kind === "listing";
}

/** Convenience for tests/consumers: the listing card of a listing item. */
export function listingCard(
  item: UnifiedFeedItem,
): FeedCard | null {
  return isListingItem(item) ? item.card : null;
}
