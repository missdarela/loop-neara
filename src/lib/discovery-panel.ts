/**
 * Window Shop discovery panel (Phase 1B) — pure helpers shared by the
 * panel components and unit tests. No React, no fetching.
 *
 * Honesty rule (design spec U6): "Fynd Picks" is the sequential tail of
 * the loaded feed stream — there is no recommendation engine. "From
 * This Store" is the only semantically related surface, backed by the
 * real GET /listings/:slug/related endpoint.
 */

import type { FeedCard } from "./discovery-api";
import type { UnifiedFeedItem } from "./creators-api";
import type { EngagementTargetType } from "./engagement-api";

export const DISCOVERY_TAB_IDS = [
  "fyndPicks",
  "comments",
  "fromThisStore",
] as const;

export type DiscoveryTab = (typeof DISCOVERY_TAB_IDS)[number];

/** Feed tabs whose centre region is the video theatre (and therefore
    eligible for the discovery panel). Browse tabs render grids. */
export const IMMERSIVE_FEED_TABS = ["foryou", "nearby", "following"] as const;

export function isImmersiveFeedTab(tab: string): boolean {
  return (IMMERSIVE_FEED_TABS as readonly string[]).includes(tab);
}

/**
 * Fynd Picks rows — the next `take` loaded items strictly after the
 * theatre index, as absolute feed indices so selection can jump the
 * theatre directly. Sequential order, not personalised.
 */
export function nextFeedItems(
  items: UnifiedFeedItem[],
  index: number,
  take = 8,
): { item: UnifiedFeedItem; index: number }[] {
  const out: { item: UnifiedFeedItem; index: number }[] = [];
  for (let i = index + 1; i < items.length && out.length < take; i++) {
    out.push({ item: items[i], index: i });
  }
  return out;
}

/** Comments API target for a feed item — mirrors the EngagementBar props
    inside FeedCard / CreatorFeedCard. */
export function feedItemCommentTarget(item: UnifiedFeedItem): {
  targetType: EngagementTargetType;
  targetId: string;
} {
  return item.kind === "listing"
    ? { targetType: "listing", targetId: item.id }
    : { targetType: "creator_post", targetId: item.id };
}

/** Registry key linking a comments surface to an engagement rail's
    comment-count setter. */
export function commentCountKey(
  targetType: EngagementTargetType,
  targetId: string,
): string {
  return `${targetType}:${targetId}`;
}

/** Best available thumbnail for a compact panel row. */
export function feedItemThumb(item: UnifiedFeedItem): string | null {
  if (item.kind === "listing") {
    const card = item.card;
    return (
      card.video?.thumbnailUrl ??
      card.images[0]?.url ??
      card.store.logoUrl ??
      null
    );
  }
  const media = item.post.media[0];
  if (media) {
    return (
      media.thumbnailUrl ??
      (media.type === "IMAGE" ? media.url : null) ??
      item.post.creator.avatarUrl ??
      null
    );
  }
  return item.post.creator.avatarUrl ?? null;
}

/** Short display title for a panel row. */
export function feedItemTitle(item: UnifiedFeedItem): string {
  if (item.kind === "listing") return item.card.title;
  const caption = item.post.caption?.trim();
  if (caption) return caption.split("\n")[0];
  return `Post by @${item.post.creator.username}`;
}

/** Vendor store name for listings, @handle for creator posts. */
export function feedItemStoreName(item: UnifiedFeedItem): string | null {
  return item.kind === "listing"
    ? item.card.store.name
    : `@${item.post.creator.username}`;
}

/** Compact price text for a listing card — mirrors FeedCard.priceLabel. */
export function listingPriceText(card: FeedCard): string | null {
  if (card.type === "SERVICE" && card.servicePricingType === "STARTING_FROM") {
    return card.price ? `from ${card.currency} ${card.price}` : "Starting price on request";
  }
  if (card.price == null) return null;
  const base = `${card.currency} ${card.price}`;
  return card.negotiable ? `${base} · negotiable` : base;
}

/**
 * The store slug a "From This Store" query should use, or null when the
 * item has no associated store listing (creator posts, malformed data).
 */
export function relatedListingsSlug(item: UnifiedFeedItem | undefined): {
  slug: string;
  listingId: string;
} | null {
  if (!item || item.kind !== "listing") return null;
  const slug = item.card.slug;
  return slug ? { slug, listingId: item.card.id } : null;
}
