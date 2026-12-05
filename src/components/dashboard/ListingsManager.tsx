"use client";

/**
 * Vendor listing manager — filter by status/store, search, and jump to
 * the edit page. All rows come from GET /vendors/me/listings (every
 * status, every store the vendor owns).
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { MagnifyingGlass, Package, Plus } from "@phosphor-icons/react";
import type { VendorListing } from "@/lib/listings-api";
import {
  countListingsByStatus,
  filterVendorListings,
  formatListingPrice,
  type ListingStatusFilter,
} from "@/lib/dashboard-listings";
import { useVendorDashboard } from "./VendorDashboardContext";

type StatusFilter = ListingStatusFilter;

const STATUS_STYLES: Record<VendorListing["status"], string> = {
  PUBLISHED: "bg-accent-soft text-accent",
  DRAFT: "bg-surface-muted text-muted",
  ARCHIVED: "bg-surface-muted text-muted line-through",
};

export function ListingsManager() {
  const { listings, stores, loading, error } = useVendorDashboard();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [storeFilter, setStoreFilter] = useState<string>("ALL");
  const [query, setQuery] = useState("");

  const storeName = useMemo(() => {
    const map = new Map(stores.map((s) => [s.id, s.name]));
    return (id: string) => map.get(id) ?? "Store";
  }, [stores]);

  const filtered = useMemo(
    () => filterVendorListings(listings, { status: statusFilter, storeId: storeFilter, query }),
    [listings, statusFilter, storeFilter, query],
  );

  if (loading) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">{error}</p>
      </div>
    );
  }

  const counts = countListingsByStatus(listings);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Listings</h1>
          <p className="mt-1 text-sm text-muted">
            {counts.ALL} total across {stores.length}{" "}
            {stores.length === 1 ? "store" : "stores"}.
          </p>
        </div>
        <Link
          href="/listings/new"
          className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          Add listing
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search listings…"
            className="w-52 rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
            aria-label="Search listings"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none"
          aria-label="Filter by status"
        >
          <option value="ALL">All ({counts.ALL})</option>
          <option value="PUBLISHED">Published ({counts.PUBLISHED})</option>
          <option value="DRAFT">Drafts ({counts.DRAFT})</option>
          <option value="ARCHIVED">Archived ({counts.ARCHIVED})</option>
        </select>
        {stores.length > 1 && (
          <select
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground focus:border-accent focus:outline-none"
            aria-label="Filter by store"
          >
            <option value="ALL">All stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-border-strong bg-surface px-6 py-14 text-center">
          <Package size={36} className="mb-3 text-muted" aria-hidden="true" />
          <p className="text-base font-semibold text-foreground">
            {listings && listings.length > 0 ? "No matches" : "No listings yet"}
          </p>
          <p className="mt-1 max-w-xs text-sm text-muted">
            {listings && listings.length > 0
              ? "Try a different filter or search."
              : "Create your first listing to start selling."}
          </p>
          {(!listings || listings.length === 0) && (
            <Link
              href="/listings/new"
              className="mt-4 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground"
            >
              Create a listing
            </Link>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((l) => (
            <li key={l.id}>
              <Link
                href={`/dashboard/listings/${l.id}`}
                className="flex items-center gap-4 rounded-xl border border-border bg-surface p-3.5 transition-colors hover:border-border-strong"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted">
                  {l.images[0]?.url || l.videos[0]?.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={l.images[0]?.url ?? l.videos[0]?.thumbnailUrl ?? ""}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package size={18} className="text-muted" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {l.title}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${STATUS_STYLES[l.status]}`}
                    >
                      {l.status.toLowerCase()}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {storeName(l.storeId)}
                    {l.category ? ` · ${l.category.name}` : ""}
                    {" · "}
                    {formatListingPrice(l)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
