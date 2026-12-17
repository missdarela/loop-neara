/**
 * Discovery panel pure helpers — tab ids, sequential Fynd Picks,
 * comment targets, thumbnails, price text and related-listings slug.
 */

import { describe, expect, it } from "vitest";
import type { FeedCard } from "./discovery-api";
import {
  commentCountKey,
  DISCOVERY_TAB_IDS,
  feedItemCommentTarget,
  feedItemStoreName,
  feedItemThumb,
  feedItemTitle,
  isImmersiveFeedTab,
  listingPriceText,
  nextFeedItems,
  relatedListingsSlug,
} from "./discovery-panel";

function listingCard(over: Partial<FeedCard> = {}): FeedCard {
  return {
    id: "l1",
    slug: "listing-one",
    title: "Handmade basket",
    type: "PRODUCT",
    mediaMode: "VIDEO",
    price: "5000",
    currency: "₦",
    negotiable: false,
    condition: null,
    servicePricingType: null,
    listingMode: "SALE",
    store: { id: "store-1", name: "Ada's Crafts", slug: "adas-crafts", logoUrl: null, canMessage: true },
    category: { name: "Home", slug: "home" },
    location: null,
    video: { url: "v.mp4", thumbnailUrl: "thumb.jpg", durationSeconds: 12 },
    images: [],
    publishedAt: "2025-01-01T00:00:00Z",
    reactionCount: 3,
    commentCount: 2,
    ...over,
  };
}

// Narrowed return types (not the UnifiedFeedItem union) so tests can
// mutate card/post fields directly; both are assignable to the union.
function listing(id: string, slug = `slug-${id}`) {
  return {
    kind: "listing" as const,
    id,
    publishedAt: "2025-01-01T00:00:00Z",
    card: listingCard({ id, slug, title: `Item ${id}` }),
  };
}

function creator(id: string) {
  return {
    kind: "creator" as const,
    id,
    publishedAt: "2025-01-01T00:00:00Z",
    post: {
      id,
      caption: "Hello world\nsecond line",
      locationLabel: null,
      location: null,
      topics: [],
      reactionCount: 0,
      commentCount: 0,
      media: [
        {
          type: "VIDEO" as const,
          url: "v.mp4",
          thumbnailUrl: "ct.jpg",
          durationSeconds: 5,
          altText: null,
          sortOrder: 0,
        },
      ],
      creator: {
        username: "maker",
        displayName: "Maker",
        avatarUrl: "avatar.jpg",
      },
    },
  };
}

describe("discovery panel tabs", () => {
  it("defines exactly three tabs in the required order", () => {
    expect(DISCOVERY_TAB_IDS).toEqual([
      "fyndPicks",
      "comments",
      "fromThisStore",
    ]);
  });
});

describe("isImmersiveFeedTab", () => {
  it("marks Window Shop/Nearby/Following immersive and browse tabs not", () => {
    expect(isImmersiveFeedTab("foryou")).toBe(true);
    expect(isImmersiveFeedTab("nearby")).toBe(true);
    expect(isImmersiveFeedTab("following")).toBe(true);
    expect(isImmersiveFeedTab("products")).toBe(false);
    expect(isImmersiveFeedTab("services")).toBe(false);
    expect(isImmersiveFeedTab("stores")).toBe(false);
  });
});

describe("nextFeedItems (Fynd Picks)", () => {
  const items = [listing("a"), creator("b"), listing("c"), listing("d")];

  it("returns the sequential tail after the current index", () => {
    const picks = nextFeedItems(items, 0);
    expect(picks.map((p) => p.item.id)).toEqual(["b", "c", "d"]);
    expect(picks.map((p) => p.index)).toEqual([1, 2, 3]);
  });

  it("returns nothing at the end of the stream", () => {
    expect(nextFeedItems(items, 3)).toEqual([]);
  });

  it("respects the take limit", () => {
    expect(nextFeedItems(items, 0, 2)).toHaveLength(2);
  });
});

describe("feedItemCommentTarget", () => {
  it("maps listings and creator posts to engagement targets", () => {
    expect(feedItemCommentTarget(listing("a"))).toEqual({
      targetType: "listing",
      targetId: "a",
    });
    expect(feedItemCommentTarget(creator("b"))).toEqual({
      targetType: "creator_post",
      targetId: "b",
    });
  });
});

describe("commentCountKey", () => {
  it("builds a stable registry key", () => {
    expect(commentCountKey("listing", "x")).toBe("listing:x");
  });
});

describe("feedItemThumb / feedItemTitle / feedItemStoreName", () => {
  it("prefers the video thumbnail for listings", () => {
    expect(feedItemThumb(listing("a"))).toBe("thumb.jpg");
  });

  it("falls back through images and store logo", () => {
    const item = listing("a");
    item.card.video = null;
    item.card.images = [{ url: "img.jpg", altText: null }];
    expect(feedItemThumb(item)).toBe("img.jpg");
    item.card.images = [];
    item.card.store.logoUrl = "logo.png";
    expect(feedItemThumb(item)).toBe("logo.png");
  });

  it("uses creator media thumbnail then avatar", () => {
    expect(feedItemThumb(creator("b"))).toBe("ct.jpg");
    const item = creator("b");
    item.post.media = [];
    expect(feedItemThumb(item)).toBe("avatar.jpg");
  });

  it("titles listings by title and posts by first caption line", () => {
    expect(feedItemTitle(listing("a"))).toBe("Item a");
    expect(feedItemTitle(creator("b"))).toBe("Hello world");
  });

  it("names the store for listings and @handle for creators", () => {
    expect(feedItemStoreName(listing("a"))).toBe("Ada's Crafts");
    expect(feedItemStoreName(creator("b"))).toBe("@maker");
  });
});

describe("listingPriceText", () => {
  it("formats price, negotiable and service variants", () => {
    expect(listingPriceText(listingCard())).toBe("₦ 5000");
    expect(
      listingPriceText(listingCard({ negotiable: true })),
    ).toBe("₦ 5000 · negotiable");
    expect(listingPriceText(listingCard({ price: null }))).toBeNull();
    expect(
      listingPriceText(
        listingCard({ type: "SERVICE", servicePricingType: "STARTING_FROM" }),
      ),
    ).toBe("from ₦ 5000");
  });
});

describe("relatedListingsSlug", () => {
  it("returns slug + id for listings, null for creator posts", () => {
    expect(relatedListingsSlug(listing("a"))).toEqual({
      slug: "slug-a",
      listingId: "a",
    });
    expect(relatedListingsSlug(creator("b"))).toBeNull();
    expect(relatedListingsSlug(undefined)).toBeNull();
  });
});
