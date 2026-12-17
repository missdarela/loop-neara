/**
 * Unit tests for the pure unified-feed helpers — the logic the Window Shop
 * feed relies on for content-type discrimination, dedupe, and carousel
 * media ordering.
 */

import { describe, expect, it } from "vitest";
import type { FeedCard } from "./discovery-api";
import type { UnifiedFeedItem } from "./creators-api";
import {
  appendUnique,
  isListingItem,
  itemKey,
  listingCard,
  sortCreatorMedia,
  toUnifiedPage,
} from "./unified-feed";

function listingCardFixture(
  id: string,
  publishedAt: string,
): FeedCard {
  return {
    id,
    slug: `listing-${id}`,
    title: "Test listing",
    type: "PRODUCT",
    mediaMode: "VIDEO",
    price: "100",
    currency: "USD",
    negotiable: false,
    condition: "NEW",
    servicePricingType: null,
    store: { id: "store-1", name: "Store", slug: "store", logoUrl: null, canMessage: true },
    category: { name: "Cat", slug: "cat" },
    location: null,
    video: { url: "https://v/x.mp4", thumbnailUrl: null, durationSeconds: 60 },
    images: [],
    reactionCount: 0,
    commentCount: 0,
    publishedAt,
  };
}

function creatorItem(id: string, publishedAt: string): UnifiedFeedItem {
  return {
    kind: "creator",
    id,
    publishedAt,
    post: {
      id,
      caption: null,
      locationLabel: null,
      location: null,
      topics: [],
      reactionCount: 0,
      commentCount: 0,
      media: [],
      creator: { username: "alice", displayName: "Alice", avatarUrl: null },
    },
  };
}

function listingItem(id: string, publishedAt: string): UnifiedFeedItem {
  return {
    kind: "listing",
    id,
    publishedAt,
    card: listingCardFixture(id, publishedAt),
  };
}

describe("toUnifiedPage", () => {
  it("wraps a listing-only page into unified items", () => {
    const page = toUnifiedPage({
      items: [listingCardFixture("l1", "2026-01-01"), listingCardFixture("l2", "2025-12-31")],
      nextCursor: "abc",
    });

    expect(page.items).toHaveLength(2);
    expect(page.items.every((i) => i.kind === "listing")).toBe(true);
    expect(page.nextCursor).toBe("abc");
  });

  it("preserves the card payload untouched", () => {
    const card = listingCardFixture("l1", "2026-01-01");
    const page = toUnifiedPage({ items: [card], nextCursor: null });
    const first = page.items[0];
    expect(isListingItem(first) && first.card).toEqual(card);
  });
});

describe("itemKey", () => {
  it("qualifies keys by kind so ids never collide across sources", () => {
    expect(itemKey(listingItem("x", "2026"))).toBe("listing:x");
    expect(itemKey(creatorItem("x", "2026"))).toBe("creator:x");
    expect(itemKey(listingItem("x", "2026"))).not.toBe(itemKey(creatorItem("x", "2026")));
  });
});

describe("appendUnique", () => {
  it("keeps items from both kinds on mixed-feed pagination", () => {
    const page1 = {
      items: [listingItem("l1", "2026-01-03"), creatorItem("c1", "2026-01-02")],
      nextCursor: "cur",
    };
    const page2 = {
      items: [creatorItem("c2", "2026-01-01"), listingItem("l2", "2025-12-31")],
      nextCursor: null,
    };

    const merged = appendUnique(page1, page2);
    expect(merged.items.map(itemKey)).toEqual([
      "listing:l1",
      "creator:c1",
      "creator:c2",
      "listing:l2",
    ]);
    expect(merged.nextCursor).toBeNull();
  });

  it("drops duplicates when a row shifted between requests", () => {
    const page1 = {
      items: [listingItem("l1", "2026-01-03"), listingItem("l2", "2026-01-02")],
      nextCursor: "cur",
    };
    // l2 reappears at the head of page 2 (shifted position).
    const page2 = {
      items: [listingItem("l2", "2026-01-02"), listingItem("l3", "2026-01-01")],
      nextCursor: null,
    };

    const merged = appendUnique(page1, page2);
    expect(merged.items.map((i) => i.id)).toEqual(["l1", "l2", "l3"]);
  });

  it("does not mutate the input pages", () => {
    const page1 = { items: [listingItem("l1", "2026-01-03")], nextCursor: "cur" };
    const page2 = { items: [listingItem("l2", "2026-01-02")], nextCursor: null };
    appendUnique(page1, page2);
    expect(page1.items).toHaveLength(1);
    expect(page2.items).toHaveLength(1);
  });
});

describe("sortCreatorMedia", () => {
  it("orders carousel slides by sortOrder", () => {
    const media = [
      { type: "IMAGE" as const, url: "b", thumbnailUrl: null, durationSeconds: null, altText: null, sortOrder: 2 },
      { type: "VIDEO" as const, url: "a", thumbnailUrl: null, durationSeconds: 30, altText: null, sortOrder: 0 },
      { type: "IMAGE" as const, url: "c", thumbnailUrl: null, durationSeconds: null, altText: null, sortOrder: 1 },
    ];
    expect(sortCreatorMedia(media).map((m) => m.url)).toEqual(["a", "c", "b"]);
  });

  it("leaves already-ordered media untouched", () => {
    const media = [
      { type: "IMAGE" as const, url: "a", thumbnailUrl: null, durationSeconds: null, altText: null, sortOrder: 0 },
      { type: "IMAGE" as const, url: "b", thumbnailUrl: null, durationSeconds: null, altText: null, sortOrder: 1 },
    ];
    expect(sortCreatorMedia(media).map((m) => m.url)).toEqual(["a", "b"]);
  });

  it("does not mutate the input array", () => {
    const media = [
      { type: "IMAGE" as const, url: "b", thumbnailUrl: null, durationSeconds: null, altText: null, sortOrder: 1 },
      { type: "IMAGE" as const, url: "a", thumbnailUrl: null, durationSeconds: null, altText: null, sortOrder: 0 },
    ];
    sortCreatorMedia(media);
    expect(media[0].url).toBe("b");
  });
});

describe("content-type discrimination", () => {
  it("isListingItem narrows to listing items only", () => {
    const l = listingItem("l1", "2026-01-01");
    const c = creatorItem("c1", "2026-01-01");
    expect(isListingItem(l)).toBe(true);
    expect(isListingItem(c)).toBe(false);
  });

  it("listingCard returns the card for listings and null for creator posts", () => {
    const l = listingItem("l1", "2026-01-01");
    const c = creatorItem("c1", "2026-01-01");
    expect(listingCard(l)?.slug).toBe("listing-l1");
    expect(listingCard(c)).toBeNull();
  });
});
