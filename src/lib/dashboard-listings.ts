/**
 * Pure helpers for the vendor dashboard listing manager — kept framework-
 * free so they can be unit-tested without rendering React.
 */

import type { VendorListing } from "./listings-api";

export type ListingStatusFilter = "ALL" | VendorListing["status"];

export interface ListingFilter {
  status: ListingStatusFilter;
  storeId: string; // "ALL" or a store id
  query: string;
}

/** Filter vendor listings by status, store, and a case-insensitive title search. */
export function filterVendorListings(
  listings: VendorListing[] | null | undefined,
  filter: ListingFilter,
): VendorListing[] {
  if (!listings) return [];
  const q = filter.query.trim().toLowerCase();
  return listings.filter((l) => {
    if (filter.status !== "ALL" && l.status !== filter.status) return false;
    if (filter.storeId !== "ALL" && l.storeId !== filter.storeId) return false;
    if (q && !l.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

/** Count listings per status bucket for filter chips. */
export function countListingsByStatus(
  listings: VendorListing[] | null | undefined,
): Record<ListingStatusFilter, number> {
  const counts: Record<ListingStatusFilter, number> = {
    ALL: listings?.length ?? 0,
    PUBLISHED: 0,
    DRAFT: 0,
    ARCHIVED: 0,
  };
  for (const l of listings ?? []) {
    if (l.status === "PUBLISHED") counts.PUBLISHED += 1;
    else if (l.status === "DRAFT") counts.DRAFT += 1;
    else if (l.status === "ARCHIVED") counts.ARCHIVED += 1;
  }
  return counts;
}

/** Human-readable price, or an em dash when the listing has no price. */
export function formatListingPrice(l: VendorListing): string {
  if (l.price === null || l.price === undefined) return "—";
  const n = typeof l.price === "string" ? Number(l.price) : l.price;
  if (Number.isNaN(n)) return "—";
  return `${l.currency} ${n.toLocaleString()}`;
}
