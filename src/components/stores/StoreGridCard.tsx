"use client";

/**
 * Store card for discovery surfaces (Stores tab, search results).
 * Shows only the public projection: logo, name, category, location,
 * eligible-listing count and distance. Links to the public store page.
 */

import Link from "next/link";
import { MapPin, Storefront } from "@phosphor-icons/react";
import type { StoreCard } from "@/lib/stores-api";

export function StoreGridCard({ store }: { store: StoreCard }) {
  const place = [store.location?.city, store.location?.state]
    .filter(Boolean)
    .join(", ");

  return (
    <Link
      href={`/stores/${store.slug}`}
      className="group flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
    >
      <div className="flex items-center gap-3">
        {store.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL, unoptimized is fine
          <img
            src={store.logoUrl}
            alt={`${store.name} logo`}
            className="h-12 w-12 shrink-0 rounded-full border border-border object-cover"
          />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-surface-muted">
            <Storefront size={22} className="text-muted" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-foreground group-hover:text-accent">
            {store.name}
          </h3>
          {store.category && (
            <p className="truncate text-xs text-muted">{store.category.name}</p>
          )}
        </div>
      </div>

      {store.description && (
        <p className="line-clamp-2 text-xs text-muted">{store.description}</p>
      )}

      <p className="mt-auto flex items-center gap-3 pt-1 text-[11px] text-muted">
        {place && (
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin size={11} weight="fill" aria-hidden="true" />
            {place}
          </span>
        )}
        {store.distanceKm !== undefined && (
          <span className="shrink-0">{store.distanceKm} km away</span>
        )}
        <span className="ml-auto shrink-0">
          {store.listingCount} listing{store.listingCount === 1 ? "" : "s"}
        </span>
      </p>
    </Link>
  );
}
