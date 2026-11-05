import { MapPin, Storefront } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getListingBySlug } from "@/lib/listings-api";

/**
 * Public listing detail — fetches the published listing by slug.
 * Minimal read-only page: the marketplace experience is out of scope,
 * this exists so the post-publish "View your listing" CTA resolves.
 */

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
};

function formatPrice(price: string | number | null, currency: string): string {
  if (price === null) return "";
  const num = Number(price);
  if (!Number.isFinite(num)) return "";
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${symbol}${new Intl.NumberFormat("en-NG", {
    maximumFractionDigits: 2,
  }).format(num)}`;
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  return { title: listing ? listing.title : "Listing" };
}

export default async function ListingDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);

  if (!listing || listing.status !== "PUBLISHED") {
    notFound();
  }

  const video = listing.videos[0] ?? null;
  const locationText = listing.location
    ? [listing.location.city, listing.location.state, listing.location.country]
        .filter(Boolean)
        .join(", ") || listing.location.addressLine
    : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-6">
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[280px_1fr] lg:grid-cols-[320px_1fr]">
        {/* Video */}
        {video && (
          <div className="mx-auto w-full max-w-[280px] md:mx-0 md:max-w-none">
            <video
              src={video.url}
              poster={video.thumbnailUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="aspect-[9/16] max-h-[72dvh] w-full rounded-3xl bg-black object-contain"
            />
          </div>
        )}

        {/* Details */}
        <div className="flex min-w-0 flex-col">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            {listing.type === "SERVICE" ? "Service" : "Product"} ·{" "}
            {listing.category.name}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            {listing.title}
          </h1>

          <div className="mt-3 flex items-center gap-2">
            <p className="text-2xl font-bold">
              {formatPrice(listing.price, listing.currency)}
            </p>
            {listing.negotiable && (
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                Negotiable
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-muted">
            {listing.type === "PRODUCT" && listing.condition
              ? listing.condition === "NEW"
                ? "Condition: New"
                : "Condition: Used"
              : listing.servicePricingType === "STARTING_FROM"
                ? "Starting from this price"
                : "Fixed price"}
          </p>

          {locationText && (
            <p className="mt-4 flex items-center gap-1.5 text-sm text-muted">
              <MapPin size={16} aria-hidden="true" />
              {locationText}
            </p>
          )}

          {listing.description && (
            <p className="mt-6 whitespace-pre-line text-sm leading-relaxed text-foreground">
              {listing.description}
            </p>
          )}

          {/* Store */}
          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted">
              <Storefront size={20} className="text-muted" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {listing.store.name}
              </p>
              <p className="text-xs text-muted">Vendor on LOOP NEARA</p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
