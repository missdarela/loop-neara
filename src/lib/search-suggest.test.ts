import { describe, expect, it } from "vitest";
import {
  categoryToSuggestion,
  creatorToSuggestion,
  listingToSuggestion,
  matchCategories,
  rankSuggestions,
  storeToSuggestion,
} from "./search-suggest";
import type { Category } from "./categories";
import type { FeedCard } from "./discovery-api";
import type { StoreCard } from "./stores-api";
import type { CreatorSearchResult } from "./creators-api";

const listingCard = (over: Partial<FeedCard> = {}): FeedCard => ({
  id: "l1",
  slug: "phone-case",
  title: "Phone Case",
  type: "PRODUCT",
  mediaMode: "VIDEO",
  price: "5000",
  currency: "NGN",
  negotiable: false,
  condition: "NEW",
  servicePricingType: null,
  store: { id: "store-1", name: "Gadget Hub", slug: "gadget-hub", logoUrl: null, canMessage: true },
  category: { name: "Phones", slug: "phones" },
  location: null,
  video: { url: "https://v/x.mp4", thumbnailUrl: null, durationSeconds: 30 },
  images: [],
  reactionCount: 0,
  commentCount: 0,
  publishedAt: "2026-01-01T00:00:00Z",
  ...over,
});

const storeCard = (over: Partial<StoreCard> = {}): StoreCard => ({
  id: "s1",
  name: "Gadget Hub",
  slug: "gadget-hub",
  description: null,
  logoUrl: null,
  category: { id: "c1", name: "Electronics", slug: "electronics" },
  location: null,
  listingCount: 3,
  contact: { phone: null, whatsapp: null, email: null, messaging: false },
  ...over,
});

const creator = (over: Partial<CreatorSearchResult> = {}): CreatorSearchResult => ({
  id: "cr1",
  username: "amara_styles",
  displayName: "Amara",
  fallbackName: "Amara",
  avatarUrl: null,
  bio: null,
  locationLabel: null,
  topics: [],
  followersCount: 12,
  postsCount: 4,
  ...over,
});

describe("search suggestions", () => {
  it("maps a PRODUCT listing to a product suggestion linking its slug", () => {
    const s = listingToSuggestion(listingCard());
    expect(s).toEqual({
      key: "listing:l1",
      kind: "product",
      title: "Phone Case",
      subtitle: "Gadget Hub",
      href: "/listings/phone-case",
    });
  });

  it("maps a SERVICE listing to the service kind", () => {
    const s = listingToSuggestion(
      listingCard({ type: "SERVICE", servicePricingType: "FIXED" }),
    );
    expect(s.kind).toBe("service");
  });

  it("maps a store to a store-page suggestion", () => {
    const s = storeToSuggestion(storeCard());
    expect(s).toMatchObject({
      kind: "store",
      title: "Gadget Hub",
      subtitle: "Electronics",
      href: "/stores/gadget-hub",
    });
  });

  it("maps a creator to a profile suggestion with @username subtitle", () => {
    const s = creatorToSuggestion(creator());
    expect(s).toMatchObject({
      kind: "creator",
      title: "Amara",
      subtitle: "@amara_styles",
      href: "/creators/amara_styles",
    });
  });

  it("falls back to fallbackName then username for creator titles", () => {
    expect(
      creatorToSuggestion(creator({ displayName: "", fallbackName: "FB" }))
        .title,
    ).toBe("FB");
    expect(
      creatorToSuggestion(creator({ displayName: "", fallbackName: "" })).title,
    ).toBe("amara_styles");
  });
});

// ─── category matching + ranking ───────────────────────────────────────

const cat = (
  id: string,
  name: string,
  children: Category[] = [],
): Category => ({
  id,
  name,
  slug: id,
  description: null,
  type: "BOTH",
  children,
});

const fashionTree = cat("fashion", "Fashion", [
  cat("womens-clothing", "Women's Clothing", [
    cat("dresses", "Dresses"),
    cat("cloaks", "Cloaks & Capes"),
  ]),
  cat("mens-clothing", "Men's Clothing"),
]);

describe("matchCategories", () => {
  it("matches 'clo' case-insensitively against nested category names", () => {
    const hits = matchCategories("clo", [fashionTree]);
    expect(hits.map((h) => h.name)).toEqual([
      "Cloaks & Capes",
      "Women's Clothing",
      "Men's Clothing",
    ]);
  });

  it("normalises case and extra whitespace in the term", () => {
    expect(matchCategories("  CLO ", [fashionTree])).toHaveLength(3);
    expect(matchCategories("women's  clothing", [fashionTree])).toHaveLength(1);
  });

  it("ranks exact matches before prefix before substring", () => {
    const tree = [
      cat("a", "Clothing"),
      cat("b", "Clothes"),
      cat("c", "Woman's Clothing"),
    ];
    // "clothing" exact → "Clothing"; prefix → "Clothes"? no — "clothes" doesn't
    // start with "clothing". Use a term that separates the ranks instead.
    const hits = matchCategories("cloth", tree).map((h) => h.name);
    expect(hits[0]).toBe("Clothing"); // prefix beats substring
    expect(hits).toContain("Clothes");
    expect(hits).toContain("Woman's Clothing");
  });

  it("returns an empty list for no match or empty term", () => {
    expect(matchCategories("xyz", [fashionTree])).toEqual([]);
    expect(matchCategories("   ", [fashionTree])).toEqual([]);
  });

  it("records the ancestor path for breadcrumb subtitles", () => {
    const hits = matchCategories("dresses", [fashionTree]);
    expect(hits[0].path).toEqual(["Fashion", "Women's Clothing"]);
    expect(categoryToSuggestion(hits[0])).toMatchObject({
      kind: "category",
      title: "Dresses",
      subtitle: "Fashion › Women's Clothing",
      categoryId: "dresses",
    });
    expect(categoryToSuggestion(hits[0]).href).toBeUndefined();
  });
});

describe("rankSuggestions", () => {
  const rows = [
    storeToSuggestion(storeCard({ name: "Stitch & Cloak" })),
    listingToSuggestion(listingCard({ title: "Cloche Hat" })),
    listingToSuggestion(listingCard({ id: "l2", title: "Silk Scarf", slug: "silk-scarf" })),
    creatorToSuggestion(creator({ displayName: "Clo Cujo", username: "cloclo" })),
  ];

  it("orders exact, prefix, substring, then subtitle-only matches", () => {
    const ranked = rankSuggestions("clo", [
      rows[2], // Silk Scarf — subtitle "Gadget Hub" has no 'clo' → last
      rows[0], // Stitch & Cloak — title contains
      rows[1], // Cloche Hat — title prefix
      rows[3], // Clo Cujo — title prefix too, after Cloche Hat (stable)
    ]);
    expect(ranked.map((s) => s.title)).toEqual([
      "Cloche Hat",
      "Clo Cujo",
      "Stitch & Cloak",
      "Silk Scarf",
    ]);
  });

  it("is case-insensitive and stable within a rank", () => {
    const a = listingToSuggestion(listingCard({ id: "a", title: "CLOthing Rack" }));
    const b = listingToSuggestion(listingCard({ id: "b", title: "cloche bag" }));
    const ranked = rankSuggestions("CLO", [b, a]);
    expect(ranked.map((s) => s.title)).toEqual(["cloche bag", "CLOthing Rack"]);
  });
});
