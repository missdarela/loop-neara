import { describe, expect, it } from "vitest";
import {
  creatorToSuggestion,
  listingToSuggestion,
  storeToSuggestion,
} from "./search-suggest";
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
  store: { name: "Gadget Hub", slug: "gadget-hub", logoUrl: null },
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
