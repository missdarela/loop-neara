import Link from "next/link";
import { MapPin, Storefront } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getListingBySlug } from "@/lib/listings-api";
import { getRelatedListings } from "@/lib/discovery-api";
import { ListingMediaGallery } from "@/components/listings/ListingMediaGallery";
import { ListingBackButton } from "@/components/listings/ListingBackButton";
import { ContactActions } from "@/components/contact/ContactActions";
import { EngagementBar } from "@/components/engagement/EngagementBar";
import { FeedGridCard } from "@/components/feed/FeedGridCard";
import { ReportButton } from "@/components/safety/ReportButton";

// Listing content changes constantly — never serve a build-time snapshot.
export const dynamic = "force-dynamic";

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

const CONDITION_LABELS: Record<string, string> = {
  NEW: "New",
  PRE_OWNED: "Pre-owned",
  USED: "Used",
  LIKE_NEW: "Like new",
  FAIRLY_USED: "Fairly used",
  REFURBISHED: "Refurbished",
};

const GARMENT_CONDITION_LABELS: Record<string, string> = {
  LIKE_NEW: "Like new",
  GOOD: "Good",
  FAIR: "Fair",
};

const OFFER_TYPE_LABELS: Record<string, string> = {
  READY_TO_WEAR: "Ready-to-Wear",
  MADE_TO_FIT: "Made-to-Fit",
  FABRIC: "Fabric",
  CUSTOM_DESIGN: "Custom Design",
};

const AVAILABILITY_LABELS: Record<string, string> = {
  AVAILABLE: "Available",
  ON_ORDER: "On order",
  LIMITED_AVAILABILITY: "Limited availability",
  OUT_OF_STOCK: "Out of stock",
};

const FABRIC_UNIT_LABELS: Record<string, string> = {
  YARD: "per yard",
  METRE: "per metre",
  PIECE: "per piece",
  CUSTOM: "",
};

const AUDIENCE_LABELS: Record<string, string> = {
  WOMEN: "Women",
  MEN: "Men",
  UNISEX: "Unisex",
  BABY: "Baby",
  CHILDREN: "Children",
};

const FABRIC_SOURCE_LABELS: Record<string, string> = {
  VENDOR: "Vendor supplies fabric",
  CUSTOMER: "Customer supplies fabric",
};

const MEASUREMENT_LABELS: Record<string, string> = {
  IN_PERSON: "In person",
  SELF: "Self-measurement guide",
  VIDEO_CALL: "Video call",
  OTHER: "Other",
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
  // Related listings degrade gracefully — a failure hides the section
  // rather than breaking the detail page.
  const [listing, related] = await Promise.all([
    getListingBySlug(slug),
    getRelatedListings(slug, { limit: 4 }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
  ]);

  if (!listing || listing.status !== "PUBLISHED") {
    notFound();
  }

  const locationText = listing.location
    ? [listing.location.city, listing.location.state, listing.location.country]
        .filter(Boolean)
        .join(", ") || listing.location.addressLine
    : null;

  // Spec rows from the fashion attributes JSON — only non-empty values.
  const attrs = listing.attributes ?? {};
  const specRows: { label: string; value: string }[] = [];
  if (attrs.audience?.length)
    specRows.push({
      label: "For",
      value: attrs.audience.map((a) => AUDIENCE_LABELS[a] ?? a).join(", "),
    });
  if (attrs.sizes?.length)
    specRows.push({ label: "Sizes", value: attrs.sizes.join(", ") });
  if (attrs.colours?.length)
    specRows.push({ label: "Colours", value: attrs.colours.join(", ") });
  if (attrs.materials?.length)
    specRows.push({ label: "Materials", value: attrs.materials.join(", ") });
  if (attrs.fabric) {
    const f = attrs.fabric;
    const unit =
      f.unit === "CUSTOM"
        ? (f.unitLabel ?? "per unit")
        : (FABRIC_UNIT_LABELS[f.unit ?? ""] ?? "");
    if (unit) specRows.push({ label: "Sold", value: unit });
    if (f.minQuantity != null)
      specRows.push({ label: "Minimum order", value: String(f.minQuantity) });
    if (f.colourPattern)
      specRows.push({ label: "Colour / pattern", value: f.colourPattern });
  }
  if (attrs.madeToFit) {
    const m = attrs.madeToFit;
    if (m.fabricSource)
      specRows.push({
        label: "Fabric",
        value: FABRIC_SOURCE_LABELS[m.fabricSource] ?? m.fabricSource,
      });
    if (m.measurementMethod)
      specRows.push({
        label: "Measurements",
        value:
          (MEASUREMENT_LABELS[m.measurementMethod] ?? m.measurementMethod) +
          (m.measurementMethod === "OTHER" && m.measurementMethodLabel
            ? ` — ${m.measurementMethodLabel}`
            : ""),
      });
    if (m.turnaroundDays != null)
      specRows.push({ label: "Turnaround", value: `${m.turnaroundDays} days` });
    if (m.customisationNotes)
      specRows.push({ label: "Customisation", value: m.customisationNotes });
  }
  if (attrs.service) {
    if (attrs.service.turnaroundDays != null)
      specRows.push({
        label: "Turnaround",
        value: `${attrs.service.turnaroundDays} days`,
      });
    if (attrs.service.appointmentInfo)
      specRows.push({ label: "Appointments", value: attrs.service.appointmentInfo });
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-6">
      <ListingBackButton />
      <div className="grid grid-cols-1 gap-8 md:grid-cols-[280px_1fr] lg:grid-cols-[320px_1fr]">
        {/* Media — all videos + images via the gallery */}
        <ListingMediaGallery videos={listing.videos} images={listing.images} />

        {/* Details */}
        <div className="flex min-w-0 flex-col">
          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {listing.type === "SERVICE"
              ? "Fashion service"
              : (OFFER_TYPE_LABELS[listing.offerType ?? ""] ?? "Product")}{" "}
            · {listing.category.name}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            {listing.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <p className="text-2xl font-bold">
              {listing.pricingType === "STARTING_PRICE" &&
              formatPrice(listing.price, listing.currency)
                ? `From ${formatPrice(listing.price, listing.currency)}`
                : formatPrice(listing.price, listing.currency)}
            </p>
            {listing.negotiable && (
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                Negotiable
              </span>
            )}
            {listing.listingMode === "RENT" && (
              <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                For rent
              </span>
            )}
            {listing.availability && listing.availability !== "AVAILABLE" && (
              <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-muted">
                {AVAILABILITY_LABELS[listing.availability] ??
                  listing.availability}
              </span>
            )}
          </div>

          <p className="mt-1 text-sm text-muted">
            {listing.type === "PRODUCT" && listing.condition
              ? `Condition: ${CONDITION_LABELS[listing.condition] ?? listing.condition}` +
                (listing.garmentCondition
                  ? ` (${GARMENT_CONDITION_LABELS[listing.garmentCondition] ?? listing.garmentCondition})`
                  : "")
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

          {/* Fashion attributes — sizes, colours, fabric details, … */}
          {specRows.length > 0 && (
            <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-2 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2">
              {specRows.map((row) => (
                <div key={row.label} className="flex gap-2 text-sm">
                  <dt className="shrink-0 font-semibold text-muted">
                    {row.label}:
                  </dt>
                  <dd className="min-w-0 text-foreground">{row.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {/* Engagement — reactions, comments, save, share. */}
          <div className="mt-6 border-t border-border pt-4">
            <EngagementBar
              targetType="listing"
              targetId={listing.id}
              shareUrl={`/listings/${listing.slug}`}
              shareTitle={listing.title}
              initialTotal={listing.reactionCount}
              initialCommentCount={listing.commentCount}
            />
            <div className="mt-3">
              <ReportButton
                targetType="LISTING"
                targetId={listing.id}
                targetLabel={listing.title}
              />
            </div>
          </div>

          {/* Store — links through to the public store page; contact
              actions appear only for verified + vendor-enabled channels. */}
          <div className="mt-8 rounded-2xl border border-border bg-surface p-4">
            <Link
              href={`/stores/${listing.store.slug}`}
              className="flex items-center gap-3 transition-opacity hover:opacity-80"
            >
              {listing.store.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- Cloudinary URL
                <img
                  src={listing.store.logoUrl}
                  alt={`${listing.store.name} logo`}
                  className="h-10 w-10 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted">
                  <Storefront size={20} className="text-muted" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {listing.store.name}
                </p>
                <p className="text-xs text-muted">View store</p>
              </div>
            </Link>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <ContactActions
                storeId={listing.store.id}
                listingId={listing.id}
                contact={listing.store.contact}
              />
              <ReportButton
                targetType="STORE"
                targetId={listing.store.id}
                targetLabel={listing.store.name}
                label="Report store"
              />
            </div>
          </div>
        </div>
      </div>

      {/* More from this store — other eligible listings by the same
          vendor. Hidden entirely when the store has nothing else. */}
      {related.items.length > 0 && (
        <section
          aria-labelledby="related-listings-heading"
          className="mt-12 border-t border-border pt-6"
        >
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2
              id="related-listings-heading"
              className="text-lg font-semibold text-foreground"
            >
              More from this store
            </h2>
            <Link
              href={`/stores/${listing.store.slug}`}
              className="shrink-0 text-sm font-semibold text-accent transition-colors hover:text-accent-hover"
            >
              View store
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {related.items.map((card) => (
              <FeedGridCard key={card.id} card={card} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
