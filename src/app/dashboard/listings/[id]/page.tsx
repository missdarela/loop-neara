"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ListingEditor } from "@/components/dashboard/ListingEditor";
import { useVendorDashboard } from "@/components/dashboard/VendorDashboardContext";

export default function EditListingPage() {
  const params = useParams<{ id: string }>();
  const { listings, loading, error } = useVendorDashboard();
  const listing = listings?.find((l) => l.id === params.id) ?? null;

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-surface-muted" />;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">{error}</p>
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">Listing not found.</p>
        <Link
          href="/dashboard/listings"
          className="mt-3 inline-block text-sm font-semibold text-accent"
        >
          Back to listings
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-bold text-foreground">{listing.title}</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        Edit details, media and status. Saving updates this listing — it never
        creates a duplicate.
      </p>
      <ListingEditor listing={listing} />
    </div>
  );
}
