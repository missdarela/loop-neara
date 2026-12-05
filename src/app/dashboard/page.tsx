"use client";

import Link from "next/link";
import {
  ArrowSquareOut,
  ChatCircle,
  Package,
  Plus,
  Storefront,
  Tag,
} from "@phosphor-icons/react";
import { useVendorDashboard } from "@/components/dashboard/VendorDashboardContext";

function StatCard({
  label,
  value,
  href,
}: {
  label: string;
  value: number;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
    >
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="mt-1 text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
    </Link>
  );
}

export default function DashboardOverviewPage() {
  const { vendor, activeStore, listings, loading, error } =
    useVendorDashboard();

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-surface-muted" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl bg-surface-muted"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !vendor) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">
          {error === "vendor-not-found"
            ? "This account doesn't have a vendor profile yet."
            : error ?? "Something went wrong."}
        </p>
        <Link
          href="/sell"
          className="mt-4 inline-block rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Go to selling
        </Link>
      </div>
    );
  }

  const storeListings = listings?.filter((l) => l.storeId === activeStore?.id) ?? [];
  const published = storeListings.filter((l) => l.status === "PUBLISHED").length;
  const drafts = storeListings.filter((l) => l.status === "DRAFT").length;
  const archived = storeListings.filter((l) => l.status === "ARCHIVED").length;

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {activeStore ? activeStore.name : "Your store"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {activeStore?.status !== "ACTIVE" && activeStore
              ? `This store is ${activeStore.status.toLowerCase()}. `
              : ""}
            Manage your listings, store details and messages.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/listings/new"
            className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Plus size={15} weight="bold" aria-hidden="true" />
            Add listing
          </Link>
          {activeStore && (
            <Link
              href={`/stores/${activeStore.slug}`}
              target="_blank"
              className="flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
            >
              <ArrowSquareOut size={15} aria-hidden="true" />
              View store
            </Link>
          )}
        </div>
      </div>

      {/* Stats — real counts only */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total listings" value={storeListings.length} href="/dashboard/listings" />
        <StatCard label="Published" value={published} href="/dashboard/listings" />
        <StatCard label="Drafts" value={drafts} href="/dashboard/listings" />
        <StatCard label="Archived" value={archived} href="/dashboard/listings" />
      </div>

      {/* Quick actions */}
      <section aria-labelledby="quick-actions">
        <h2
          id="quick-actions"
          className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted"
        >
          Quick actions
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/dashboard/listings"
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
          >
            <Package size={20} className="text-accent" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Manage listings
              </p>
              <p className="text-xs text-muted">Edit, publish or archive</p>
            </div>
          </Link>
          <Link
            href="/dashboard/stores"
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
          >
            <Storefront size={20} className="text-accent" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Manage store
              </p>
              <p className="text-xs text-muted">Details, media, visibility</p>
            </div>
          </Link>
          <Link
            href="/dashboard/messages"
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
          >
            <ChatCircle size={20} className="text-accent" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">Messages</p>
              <p className="text-xs text-muted">Shopper conversations</p>
            </div>
          </Link>
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-border-strong"
          >
            <Tag size={20} className="text-accent" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Switch to Shopping
              </p>
              <p className="text-xs text-muted">Back to the marketplace</p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
