import { describe, expect, it } from "vitest";
import {
  countListingsByStatus,
  filterVendorListings,
  formatListingPrice,
} from "./dashboard-listings";
import type { VendorListing } from "./listings-api";

function listing(overrides: Partial<VendorListing>): VendorListing {
  return {
    id: "l1",
    storeId: "s1",
    title: "Listing",
    slug: "listing",
    description: null,
    type: "PRODUCT",
    mediaMode: "VIDEO",
    condition: "NEW",
    status: "PUBLISHED",
    price: "1000",
    currency: "NGN",
    negotiable: false,
    servicePricingType: null,
    discoveryRadiusKm: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    category: null,
    location: null,
    videos: [],
    images: [],
    ...overrides,
  };
}

const fixtures = [
  listing({ id: "a", title: "Ankara Dress", storeId: "s1", status: "PUBLISHED", price: "5000" }),
  listing({ id: "b", title: "Handmade Bag", storeId: "s2", status: "DRAFT", price: null }),
  listing({ id: "c", title: "Old Shoes", storeId: "s1", status: "ARCHIVED", price: "250" }),
];

describe("filterVendorListings", () => {
  const base = { status: "ALL" as const, storeId: "ALL", query: "" };

  it("returns an empty array for null/undefined input", () => {
    expect(filterVendorListings(null, base)).toEqual([]);
    expect(filterVendorListings(undefined, base)).toEqual([]);
  });

  it("returns everything when no filters are set", () => {
    expect(filterVendorListings(fixtures, base)).toHaveLength(3);
  });

  it("filters by status", () => {
    const out = filterVendorListings(fixtures, { ...base, status: "DRAFT" });
    expect(out.map((l) => l.id)).toEqual(["b"]);
  });

  it("filters by store", () => {
    const out = filterVendorListings(fixtures, { ...base, storeId: "s2" });
    expect(out.map((l) => l.id)).toEqual(["b"]);
  });

  it("combines status and store filters", () => {
    const out = filterVendorListings(fixtures, {
      status: "PUBLISHED",
      storeId: "s2",
      query: "",
    });
    expect(out).toEqual([]);
  });

  it("searches titles case-insensitively and trims the query", () => {
    const out = filterVendorListings(fixtures, { ...base, query: "  ANKARA " });
    expect(out.map((l) => l.id)).toEqual(["a"]);
  });

  it("returns nothing when the query matches no title", () => {
    const out = filterVendorListings(fixtures, { ...base, query: "zzz" });
    expect(out).toEqual([]);
  });
});

describe("countListingsByStatus", () => {
  it("counts each status bucket plus the total", () => {
    expect(countListingsByStatus(fixtures)).toEqual({
      ALL: 3,
      PUBLISHED: 1,
      DRAFT: 1,
      ARCHIVED: 1,
    });
  });

  it("handles null input", () => {
    expect(countListingsByStatus(null)).toEqual({
      ALL: 0,
      PUBLISHED: 0,
      DRAFT: 0,
      ARCHIVED: 0,
    });
  });
});

describe("formatListingPrice", () => {
  it("formats a decimal-string price with the currency", () => {
    expect(formatListingPrice(listing({ price: "5000", currency: "NGN" }))).toBe(
      "NGN 5,000",
    );
  });

  it("accepts numeric prices", () => {
    expect(formatListingPrice(listing({ price: 42.5, currency: "USD" }))).toBe(
      "USD 42.5",
    );
  });

  it("returns an em dash for missing or invalid prices", () => {
    expect(formatListingPrice(listing({ price: null }))).toBe("—");
    expect(formatListingPrice(listing({ price: "abc" }))).toBe("—");
  });
});
