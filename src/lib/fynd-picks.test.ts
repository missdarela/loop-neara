/**
 * Context-aware Fynd Picks logic — request building per feed tab,
 * category resolution, item exclusion and row shaping. Pure functions,
 * no fetching.
 */

import { describe, expect, it } from "vitest";
import type { Category } from "./categories";
import type { UnifiedFeedItem } from "./creators-api";
import type { FeedCard } from "./discovery-api";
import type { NearbyArea } from "./nearby-area";
import {
  buildPicksRequest,
  pickHref,
  resolveItemCategoryId,
  toPicks,
  toStorePicks,
} from "./fynd-picks";

const categories: Category[] = [
  {
    id: "cat-fashion",
    name: "Fashion",
    slug: "fashion",
    description: null,
    type: "PRODUCT",
    children: [
      {
        id: "cat-shoes",
        name: "Shoes",
        slug: "shoes",
        description: null,
        type: "PRODUCT",
        children: [],
      },
    ],
  },
  {
    id: "cat-food",
    name: "Food",
    slug: "food",
    description: null,
    type: "PRODUCT",
    children: [],
  },
];

function card(over: Partial<FeedCard> = {}): FeedCard {
  return {
    id: "l1",
    slug: "listing-one",
    title: "Item",
    type: "PRODUCT",
    mediaMode: "VIDEO",
    price: "100",
    currency: "₦",
    negotiable: false,
    condition: null,
    servicePricingType: null,
    store: { id: "store-1", name: "Store", slug: "store", logoUrl: null, canMessage: true },
    category: { name: "Fashion", slug: "fashion" },
    location: null,
    video: null,
    images: [],
    publishedAt: "2025-01-01T00:00:00Z",
    reactionCount: 0,
    commentCount: 0,
    ...over,
  };
}

function listing(id: string, categorySlug = "fashion"): UnifiedFeedItem {
  return {
    kind: "listing",
    id,
    publishedAt: "2025-01-01T00:00:00Z",
    card: card({ id, category: { name: categorySlug, slug: categorySlug } }),
  };
}

function creator(id: string, topics: string[] = []): UnifiedFeedItem {
  return {
    kind: "creator",
    id,
    publishedAt: "2025-01-01T00:00:00Z",
    post: {
      id,
      caption: null,
      locationLabel: null,
      location: null,
      topics,
      reactionCount: 0,
      commentCount: 0,
      media: [],
      creator: { username: "maker", displayName: "Maker", avatarUrl: null },
    },
  };
}

const radiusArea: NearbyArea = {
  mode: "radius",
  lat: 6.5,
  lng: 3.3,
  radiusKm: 25,
  label: "Lagos",
  source: "manual",
};

const base = {
  area: null,
  categoryId: null,
  categories,
  isAuthed: true,
};

describe("resolveItemCategoryId", () => {
  it("resolves a listing's category slug through the tree", () => {
    expect(resolveItemCategoryId(listing("a"), categories)).toBe(
      "cat-fashion",
    );
  });

  it("resolves nested category slugs", () => {
    expect(resolveItemCategoryId(listing("a", "shoes"), categories)).toBe(
      "cat-shoes",
    );
  });

  it("returns null for unknown listing categories", () => {
    expect(resolveItemCategoryId(listing("a", "nope"), categories)).toBeNull();
  });

  it("matches creator topics to category slug or name exactly", () => {
    expect(resolveItemCategoryId(creator("p", ["Fashion"]), categories)).toBe(
      "cat-fashion",
    );
    expect(resolveItemCategoryId(creator("p", ["food"]), categories)).toBe(
      "cat-food",
    );
  });

  it("returns null when no topic matches a category", () => {
    expect(
      resolveItemCategoryId(creator("p", ["streetwear", "ootd"]), categories),
    ).toBeNull();
    expect(resolveItemCategoryId(creator("p"), categories)).toBeNull();
  });
});

describe("buildPicksRequest — For You", () => {
  it("fetches same-category unified items and excludes the current one", () => {
    const item = listing("cur");
    const req = buildPicksRequest({
      ...base,
      feedTab: "foryou",
      item,
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.reason).toBe("Same category");
    expect(req.source).toBe("unified");
    expect(req.unified?.categoryId).toBe("cat-fashion");
    expect(req.excludeKey).toBe("listing:cur");
    expect(req.key).toBe("foryou:cat:cat-fashion");
  });

  it("reuses the same key across items in one category (cache-friendly)", () => {
    const a = buildPicksRequest({ ...base, feedTab: "foryou", item: listing("a") });
    const b = buildPicksRequest({ ...base, feedTab: "foryou", item: listing("b") });
    expect(a.type === "fetch" && b.type === "fetch" && a.key === b.key).toBe(true);
  });

  it("returns an empty request when the item has no category", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "foryou",
      item: creator("p", ["unrelated"]),
    });
    expect(req.type).toBe("empty");
  });
});

describe("buildPicksRequest — Nearby", () => {
  it("combines the area query with the item category", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "nearby",
      item: listing("cur"),
      area: radiusArea,
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.reason).toBe("Near your location");
    expect(req.unified?.lat).toBe(6.5);
    expect(req.unified?.lng).toBe(3.3);
    expect(req.unified?.radiusKm).toBe(25);
    expect(req.unified?.categoryId).toBe("cat-fashion");
    expect(req.excludeKey).toBe("listing:cur");
  });

  it("uses the states filter for state-mode areas", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "nearby",
      item: listing("cur"),
      area: {
        mode: "states",
        states: ["Lagos", "Ogun"],
        label: "Lagos + 1 more",
        source: "manual",
      },
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.unified?.states).toBe("Lagos,Ogun");
    expect(req.unified?.lat).toBeUndefined();
  });

  it("returns empty when no area is selected", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "nearby",
      item: listing("cur"),
      area: null,
    });
    expect(req.type).toBe("empty");
  });
});

describe("buildPicksRequest — Following", () => {
  it("uses the following feed for authenticated users", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "following",
      item: creator("p"),
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.source).toBe("following");
    expect(req.reason).toBe("From people you follow");
    expect(req.excludeKey).toBe("creator:p");
  });

  it("returns empty for anonymous users", () => {
    const req = buildPicksRequest({
      ...base,
      isAuthed: false,
      feedTab: "following",
      item: creator("p"),
    });
    expect(req.type).toBe("empty");
  });
});

describe("buildPicksRequest — browse tabs", () => {
  it("products picks are PRODUCT-typed and honour the category filter", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "products",
      item: undefined,
      categoryId: "cat-shoes",
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.reason).toBe("Related products");
    expect(req.unified?.type).toBe("PRODUCT");
    expect(req.unified?.categoryId).toBe("cat-shoes");
    expect(req.unified?.sort).toBe("newest");
    expect(req.excludeKey).toBeUndefined();
  });

  it("services picks are SERVICE-typed without a category by default", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "services",
      item: undefined,
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.reason).toBe("Related services");
    expect(req.unified?.type).toBe("SERVICE");
    expect(req.unified?.categoryId).toBeUndefined();
  });

  it("stores picks use geo only for radius areas", () => {
    const withGeo = buildPicksRequest({
      ...base,
      feedTab: "stores",
      item: undefined,
      area: radiusArea,
    });
    expect(withGeo.type).toBe("fetch");
    if (withGeo.type !== "fetch") return;
    expect(withGeo.reason).toBe("Stores near you");
    expect(withGeo.stores?.lat).toBe(6.5);

    const noGeo = buildPicksRequest({
      ...base,
      feedTab: "stores",
      item: undefined,
      area: {
        mode: "states",
        states: ["Lagos"],
        label: "Lagos",
        source: "manual",
      },
    });
    expect(noGeo.type).toBe("fetch");
    if (noGeo.type !== "fetch") return;
    expect(noGeo.reason).toBe("More stores");
    expect(noGeo.stores?.lat).toBeUndefined();
  });
});

describe("buildPicksRequest — discovery chips", () => {
  it("chip overrides the item's resolved category on For You", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "foryou",
      item: listing("cur"), // resolves to cat-fashion without the chip
      picksCategoryId: "cat-shoes",
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.unified?.categoryId).toBe("cat-shoes");
    expect(req.key).toBe("foryou:cat:cat-shoes");
    expect(req.excludeKey).toBe("listing:cur");
  });

  it("chip overrides the toolbar category on products", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "products",
      item: undefined,
      categoryId: "cat-fashion",
      picksCategoryId: "cat-shoes",
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.unified?.categoryId).toBe("cat-shoes");
    expect(req.key).toBe("products:cat:cat-shoes");
  });

  it("chip overrides the resolved category on Nearby", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "nearby",
      item: listing("cur"),
      area: radiusArea,
      picksCategoryId: "cat-shoes",
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.unified?.categoryId).toBe("cat-shoes");
  });

  it("null chip preserves the default context-aware request", () => {
    const req = buildPicksRequest({
      ...base,
      feedTab: "foryou",
      item: listing("cur"),
      picksCategoryId: null,
    });
    expect(req.type).toBe("fetch");
    if (req.type !== "fetch") return;
    expect(req.unified?.categoryId).toBe("cat-fashion");
  });
});

describe("toPicks / pickHref", () => {
  it("excludes the current item and caps the list", () => {
    const items = [listing("cur"), listing("a"), listing("b")];
    const picks = toPicks(items, "listing:cur");
    expect(picks.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("builds deep links per item kind", () => {
    expect(pickHref(listing("a"))).toBe("/listings/listing-one");
    expect(pickHref(creator("p"))).toBe("/creators/maker/posts/p");
  });

  it("caps store picks", () => {
    const stores = Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      name: `S${i}`,
      slug: `s${i}`,
      description: null,
      logoUrl: null,
      category: null,
      location: null,
      listingCount: 0,
      contact: { phone: null, whatsapp: null, email: null, messaging: false },
    }));
    expect(toStorePicks(stores)).toHaveLength(8);
  });
});
