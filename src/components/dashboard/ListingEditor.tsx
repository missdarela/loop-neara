"use client";

/**
 * Vendor listing editor — edits an existing listing in place via
 * PATCH /listings/:id (never creates a duplicate) and manages media
 * through the existing upload/delete endpoints. Publish/archive go
 * through the same status transitions the create wizard uses, so the
 * backend publish gate applies identically.
 */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  ArrowSquareOut,
  CheckCircle,
  Image as ImageIcon,
  Package,
  Trash,
  UploadSimple,
  VideoCamera,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import {
  categoryOwnAllowsRent,
  fetchCategories,
  findCategory,
  flattenCategories,
  mergeCategoryTrees,
  type Category,
} from "@/lib/categories";
import {
  deleteListingMedia,
  uploadListingImage,
  uploadListingVideo,
} from "@/lib/listing-media";
import {
  archiveListing,
  updateListing,
  type ListingConditionValue,
  type VendorListing,
} from "@/lib/listings-api";
import type {
  FabricSource,
  FabricUnit,
  FashionAudience,
  FashionAttributes,
  GarmentCondition,
  ListingAvailability,
  ListingOfferType,
  ListingPricingType,
  MeasurementMethod,
} from "@/types/listing";
import { useVendorDashboard } from "./VendorDashboardContext";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";

const CURRENCIES = ["NGN", "USD", "GHS", "KES", "ZAR", "GBP", "EUR"];

const CONDITION_OPTIONS: { value: ListingConditionValue; label: string }[] = [
  { value: "NEW", label: "New" },
  { value: "PRE_OWNED", label: "Pre-owned" },
  { value: "USED", label: "Used (legacy)" },
  { value: "LIKE_NEW", label: "Like new (legacy)" },
  { value: "FAIRLY_USED", label: "Fairly used (legacy)" },
  { value: "REFURBISHED", label: "Refurbished (legacy)" },
];

const GARMENT_CONDITION_OPTIONS: { value: GarmentCondition; label: string }[] = [
  { value: "LIKE_NEW", label: "Like new" },
  { value: "GOOD", label: "Good" },
  { value: "FAIR", label: "Fair" },
];

const OFFER_TYPE_OPTIONS: { value: ListingOfferType; label: string }[] = [
  { value: "READY_TO_WEAR", label: "Ready-to-Wear" },
  { value: "MADE_TO_FIT", label: "Made-to-Fit" },
  { value: "FABRIC", label: "Fabric" },
  { value: "CUSTOM_DESIGN", label: "Custom Design" },
];

const PRICING_TYPE_OPTIONS: { value: ListingPricingType; label: string }[] = [
  { value: "FIXED_PRICE", label: "Fixed price" },
  { value: "STARTING_PRICE", label: "Starting price" },
];

const AVAILABILITY_OPTIONS: { value: ListingAvailability; label: string }[] = [
  { value: "AVAILABLE", label: "Available" },
  { value: "ON_ORDER", label: "On order" },
  { value: "LIMITED_AVAILABILITY", label: "Limited availability" },
  { value: "OUT_OF_STOCK", label: "Out of stock" },
];

const AUDIENCE_OPTIONS: { value: FashionAudience; label: string }[] = [
  { value: "WOMEN", label: "Women" },
  { value: "MEN", label: "Men" },
  { value: "UNISEX", label: "Unisex" },
  { value: "BABY", label: "Baby" },
  { value: "CHILDREN", label: "Children" },
];

const FABRIC_UNIT_OPTIONS: { value: FabricUnit; label: string }[] = [
  { value: "YARD", label: "Per yard" },
  { value: "METRE", label: "Per metre" },
  { value: "PIECE", label: "Per piece" },
  { value: "CUSTOM", label: "Other unit" },
];

const FABRIC_SOURCE_OPTIONS: { value: FabricSource; label: string }[] = [
  { value: "VENDOR", label: "Vendor supplies fabric" },
  { value: "CUSTOMER", label: "Customer supplies fabric" },
];

const MEASUREMENT_OPTIONS: { value: MeasurementMethod; label: string }[] = [
  { value: "IN_PERSON", label: "In person" },
  { value: "SELF", label: "Self-measurement" },
  { value: "VIDEO_CALL", label: "Video call" },
  { value: "OTHER", label: "Other" },
];

function csvToList(value: string): string[] {
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function listToCsv(values: string[] | undefined): string {
  return (values ?? []).join(", ");
}

interface Props {
  listing: VendorListing;
}

export function ListingEditor({ listing }: Props) {
  const router = useRouter();
  const { refresh, stores } = useVendorDashboard();
  const store = stores.find((s) => s.id === listing.storeId) ?? null;

  // ── Details ──
  const [title, setTitle] = useState(listing.title);
  const [description, setDescription] = useState(listing.description ?? "");
  const [type, setType] = useState<"PRODUCT" | "SERVICE">(listing.type);
  const [categoryId, setCategoryId] = useState(listing.category?.id ?? "");
  const [price, setPrice] = useState(
    listing.price === null || listing.price === undefined
      ? ""
      : String(listing.price),
  );
  const [currency, setCurrency] = useState(listing.currency || "NGN");
  const [condition, setCondition] = useState<ListingConditionValue | null>(
    listing.condition,
  );
  const [garmentCondition, setGarmentCondition] =
    useState<GarmentCondition | null>(listing.garmentCondition ?? null);
  const [offerType, setOfferType] = useState<ListingOfferType | null>(
    listing.offerType ?? null,
  );
  const [pricingType, setPricingType] = useState<ListingPricingType | null>(
    listing.pricingType ?? null,
  );
  const [availability, setAvailability] = useState<ListingAvailability>(
    listing.availability ?? "AVAILABLE",
  );
  const [attributes, setAttributes] = useState<FashionAttributes>(
    listing.attributes ?? {},
  );
  // Free-text attribute fields — comma lists assembled at submit.
  const [sizesText, setSizesText] = useState(
    listToCsv(listing.attributes?.sizes),
  );
  const [coloursText, setColoursText] = useState(
    listToCsv(listing.attributes?.colours),
  );
  const [materialsText, setMaterialsText] = useState(
    listToCsv(listing.attributes?.materials),
  );
  const [fabricUnit, setFabricUnit] = useState<FabricUnit | "">(
    listing.attributes?.fabric?.unit ?? "",
  );
  const [fabricUnitLabel, setFabricUnitLabel] = useState(
    listing.attributes?.fabric?.unitLabel ?? "",
  );
  const [fabricMinQty, setFabricMinQty] = useState(
    listing.attributes?.fabric?.minQuantity?.toString() ?? "",
  );
  const [fabricColourPattern, setFabricColourPattern] = useState(
    listing.attributes?.fabric?.colourPattern ?? "",
  );
  const [fabricSource, setFabricSource] = useState<FabricSource | "">(
    listing.attributes?.madeToFit?.fabricSource ?? "",
  );
  const [measurementMethod, setMeasurementMethod] = useState<
    MeasurementMethod | ""
  >(listing.attributes?.madeToFit?.measurementMethod ?? "");
  const [measurementLabel, setMeasurementLabel] = useState(
    listing.attributes?.madeToFit?.measurementMethodLabel ?? "",
  );
  const [turnaroundDays, setTurnaroundDays] = useState(
    (
      listing.attributes?.madeToFit?.turnaroundDays ??
      listing.attributes?.service?.turnaroundDays ??
      ""
    ).toString(),
  );
  const [customisationNotes, setCustomisationNotes] = useState(
    listing.attributes?.madeToFit?.customisationNotes ?? "",
  );
  const [appointmentInfo, setAppointmentInfo] = useState(
    listing.attributes?.service?.appointmentInfo ?? "",
  );
  const [negotiable, setNegotiable] = useState(listing.negotiable);
  const [servicePricingType, setServicePricingType] = useState<
    "FIXED" | "STARTING_FROM" | null
  >(listing.servicePricingType);
  const [listingMode, setListingMode] = useState<"SALE" | "RENT">(
    listing.listingMode ?? "SALE",
  );
  const [radiusKm, setRadiusKm] = useState(
    listing.discoveryRadiusKm?.toString() ?? "",
  );
  const [address, setAddress] = useState({
    addressLine: listing.location?.addressLine ?? "",
    city: listing.location?.city ?? "",
    state: listing.location?.state ?? "",
    country: listing.location?.country ?? "",
    postalCode: listing.location?.postalCode ?? "",
  });

  // ── Categories (filtered by type) ──
  const [categories, setCategories] = useState<Category[]>([]);
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all([fetchCategories("PRODUCT"), fetchCategories("SERVICE")])
        .then(([p, s]) => {
          if (!cancelled) setCategories(mergeCategoryTrees(p, s));
        })
        .catch(() => {});
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);
  const flatCategories = useMemo(
    () => flattenCategories(categories),
    [categories],
  );

  // Rent eligibility uses the category's own allowsRent — NOT subtree modes.
  // `modes` is subtree-aggregated; a parent with allowsRent=false but
  // rent-capable children carries modes=["SALE","RENT"], which caused D1.
  const selectedCategory = useMemo(
    () => findCategory(categories, categoryId),
    [categories, categoryId],
  );
  const categoryAllowsRent = categoryOwnAllowsRent(selectedCategory);

  // ── Media ──
  const [videos, setVideos] = useState(listing.videos);
  const [images, setImages] = useState(listing.images);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState<number | null>(null);

  // ── Status actions ──
  const [statusBusy, setStatusBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Media format — legacy rows (null) behave as VIDEO; both media kinds
  // may coexist regardless, so no branching is needed here.

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }

    // Assemble the canonical attributes JSON from the field states.
    const attrs: FashionAttributes = {};
    const audience = attributes.audience ?? [];
    if (audience.length) attrs.audience = audience;
    const sizes = csvToList(sizesText);
    const colours = csvToList(coloursText);
    const materials = csvToList(materialsText);
    if (sizes.length) attrs.sizes = sizes;
    if (colours.length) attrs.colours = colours;
    if (materials.length) attrs.materials = materials;
    if (type === "PRODUCT" && offerType === "FABRIC") {
      const fabric: NonNullable<FashionAttributes["fabric"]> = {};
      if (fabricUnit) fabric.unit = fabricUnit;
      if (fabricUnitLabel.trim()) fabric.unitLabel = fabricUnitLabel.trim();
      const qty = parseInt(fabricMinQty, 10);
      if (Number.isInteger(qty) && qty > 0) fabric.minQuantity = qty;
      if (fabricColourPattern.trim())
        fabric.colourPattern = fabricColourPattern.trim();
      if (Object.keys(fabric).length) attrs.fabric = fabric;
    }
    if (
      type === "PRODUCT" &&
      (offerType === "MADE_TO_FIT" || offerType === "CUSTOM_DESIGN")
    ) {
      const madeToFit: NonNullable<FashionAttributes["madeToFit"]> = {};
      if (fabricSource) madeToFit.fabricSource = fabricSource;
      if (measurementMethod) madeToFit.measurementMethod = measurementMethod;
      if (measurementLabel.trim())
        madeToFit.measurementMethodLabel = measurementLabel.trim();
      const days = parseInt(turnaroundDays, 10);
      if (Number.isInteger(days) && days > 0) madeToFit.turnaroundDays = days;
      if (customisationNotes.trim())
        madeToFit.customisationNotes = customisationNotes.trim();
      if (Object.keys(madeToFit).length) attrs.madeToFit = madeToFit;
    }
    if (type === "SERVICE") {
      const service: NonNullable<FashionAttributes["service"]> = {};
      const days = parseInt(turnaroundDays, 10);
      if (Number.isInteger(days) && days > 0) service.turnaroundDays = days;
      if (appointmentInfo.trim()) service.appointmentInfo = appointmentInfo.trim();
      if (Object.keys(service).length) attrs.service = service;
    }

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      type,
      categoryId: categoryId || undefined,
      price: price.trim() === "" ? null : Number(price),
      currency: currency || null,
      condition: type === "PRODUCT" ? condition : null,
      garmentCondition:
        type === "PRODUCT" && condition === "PRE_OWNED" ? garmentCondition : null,
      offerType: type === "PRODUCT" ? offerType : null,
      pricingType: type === "PRODUCT" ? pricingType : null,
      availability,
      attributes: Object.keys(attrs).length ? attrs : null,
      listingMode:
        type === "PRODUCT" && categoryAllowsRent ? listingMode : undefined,
      negotiable,
      servicePricingType:
        type === "SERVICE" ? servicePricingType : null,
      discoveryRadiusKm:
        radiusKm.trim() === "" ? null : Number(radiusKm),
      location: {
        addressLine: address.addressLine.trim() || null,
        city: address.city.trim() || null,
        state: address.state.trim() || null,
        country: address.country.trim() || null,
        postalCode: address.postalCode.trim() || null,
        // The editor has no coordinate picker — keep the stored coords,
        // the backend nulls any field omitted from this object. The API
        // serializes Decimal columns as strings, so coerce to Number for
        // the DTO's numeric validation.
        latitude:
          listing.location?.latitude != null
            ? Number(listing.location.latitude)
            : undefined,
        longitude:
          listing.location?.longitude != null
            ? Number(listing.location.longitude)
            : undefined,
      },
      // Keep media order in sync — index 0 is cover/primary. Both kinds
      // may coexist on one listing.
      imageOrder: images.map((i) => i.id),
      videoOrder: videos.map((v) => v.id),
    };

    setSubmitting(true);
    try {
      await updateListing(listing.id, payload);
      setSaved(true);
      await refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't save the listing. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusAction(action: "PUBLISHED" | "DRAFT" | "ARCHIVE") {
    setStatusBusy(true);
    setError(null);
    try {
      if (action === "ARCHIVE") {
        await archiveListing(listing.id);
      } else {
        await updateListing(listing.id, { status: action });
      }
      setConfirmArchive(false);
      await refresh();
      if (action === "ARCHIVE") router.push("/dashboard/listings");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "That action failed. Check the listing requirements and try again.",
      );
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleVideoUpload(file: File) {
    setMediaBusy(true);
    setMediaError(null);
    setVideoProgress(0);
    try {
      const video = await uploadListingVideo(listing.id, file, (p) =>
        setVideoProgress(p),
      );
      setVideos((prev) => [
        ...prev,
        {
          id: video.id,
          url: video.url,
          thumbnailUrl: video.thumbnailUrl ?? null,
          durationSeconds: video.durationSeconds ?? null,
        },
      ]);
      await refresh();
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Video upload failed.");
    } finally {
      setMediaBusy(false);
      setVideoProgress(null);
    }
  }

  async function handleImageUpload(file: File) {
    setMediaBusy(true);
    setMediaError(null);
    try {
      const image = await uploadListingImage(listing.id, file);
      setImages((prev) => [
        ...prev,
        { id: image.id, url: image.url, altText: image.altText ?? null },
      ]);
      await refresh();
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setMediaBusy(false);
    }
  }

  async function handleDeleteMedia(mediaId: string) {
    setMediaBusy(true);
    setMediaError(null);
    try {
      await deleteListingMedia(listing.id, mediaId);
      setVideos((prev) => prev.filter((v) => v.id !== mediaId));
      setImages((prev) => prev.filter((i) => i.id !== mediaId));
      await refresh();
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Couldn't remove media.");
    } finally {
      setMediaBusy(false);
    }
  }

  function moveVideo(index: number, dir: -1 | 1) {
    setVideos((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function moveImage(index: number, dir: -1 | 1) {
    setImages((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  const isPublished = listing.status === "PUBLISHED";
  const isArchived = listing.status === "ARCHIVED";

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Status banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-semibold text-foreground">Status:</span>
          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-muted">
            {listing.status.toLowerCase()}
          </span>
          {store && (
            <span className="text-xs text-muted">· {store.name}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isPublished && store && (
            <Link
              href={`/listings/${listing.slug}`}
              target="_blank"
              className="flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
            >
              <ArrowSquareOut size={13} aria-hidden="true" />
              View public page
            </Link>
          )}
          {isArchived ? (
            <button
              type="button"
              disabled={statusBusy}
              onClick={() => void handleStatusAction("DRAFT")}
              className="flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground disabled:opacity-60"
            >
              <ArrowCounterClockwise size={13} aria-hidden="true" />
              Restore to draft
            </button>
          ) : isPublished ? (
            confirmArchive ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={statusBusy}
                  onClick={() => void handleStatusAction("ARCHIVE")}
                  className="rounded-md bg-danger px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  Confirm archive
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmArchive(false)}
                  className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmArchive(true)}
                className="flex items-center gap-1 rounded-md border border-danger/50 px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger/10"
              >
                <Trash size={13} aria-hidden="true" />
                Archive
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={statusBusy}
              onClick={() => void handleStatusAction("PUBLISHED")}
              className="rounded-md bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground disabled:opacity-60"
            >
              {statusBusy ? "Publishing…" : "Publish"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      {saved && (
        <p className="flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2 text-sm text-foreground">
          <CheckCircle size={16} className="text-accent" aria-hidden="true" />
          Changes saved.
        </p>
      )}

      {/* ── Details ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Details</h2>
        <div className="mt-4 grid gap-4">
          <div>
            <label htmlFor="l-title" className={labelClass}>Title</label>
            <input
              id="l-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="l-desc" className={labelClass}>
              Description
            </label>
            <textarea
              id="l-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="l-type" className={labelClass}>Type</label>
              <select
                id="l-type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as "PRODUCT" | "SERVICE");
                  setCategoryId("");
                }}
                className={`${inputClass} mt-1`}
              >
                <option value="PRODUCT">Product</option>
                <option value="SERVICE">Service</option>
              </select>
            </div>
            <div>
              <label htmlFor="l-cat" className={labelClass}>Category</label>
              <select
                id="l-cat"
                value={categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCategoryId(nextId);
                  const nextCat = findCategory(categories, nextId);
                  if (!categoryOwnAllowsRent(nextCat)) setListingMode("SALE");
                }}
                className={`${inputClass} mt-1`}
              >
                <option value="">Select a category</option>
                {flatCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Pricing</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {type === "PRODUCT" ? (
            <>
              <div>
                <label htmlFor="l-price" className={labelClass}>Price</label>
                <input
                  id="l-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0.00"
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="l-currency" className={labelClass}>Currency</label>
                <select
                  id="l-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className={`${inputClass} mt-1`}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="l-condition" className={labelClass}>Condition</label>
                <select
                  id="l-condition"
                  value={condition ?? ""}
                  onChange={(e) =>
                    setCondition(
                      e.target.value === "" ? null : (e.target.value as ListingConditionValue),
                    )
                  }
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Not specified</option>
                  {CONDITION_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              {condition === "PRE_OWNED" && (
                <div>
                  <label htmlFor="l-garment" className={labelClass}>
                    Garment condition{" "}
                    <span className="text-muted">(optional)</span>
                  </label>
                  <select
                    id="l-garment"
                    value={garmentCondition ?? ""}
                    onChange={(e) =>
                      setGarmentCondition(
                        e.target.value === ""
                          ? null
                          : (e.target.value as GarmentCondition),
                      )
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="">Not graded</option>
                    {GARMENT_CONDITION_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>{g.label}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="l-offer" className={labelClass}>
                  Offer type
                </label>
                <select
                  id="l-offer"
                  value={offerType ?? ""}
                  onChange={(e) =>
                    setOfferType(
                      e.target.value === ""
                        ? null
                        : (e.target.value as ListingOfferType),
                    )
                  }
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Not specified</option>
                  {OFFER_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="l-ptype" className={labelClass}>
                  Price type
                </label>
                <select
                  id="l-ptype"
                  value={pricingType ?? ""}
                  onChange={(e) =>
                    setPricingType(
                      e.target.value === ""
                        ? null
                        : (e.target.value as ListingPricingType),
                    )
                  }
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Not specified</option>
                  {PRICING_TYPE_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
              {categoryAllowsRent && (
                <div>
                  <label htmlFor="l-mode" className={labelClass}>
                    Listing mode
                  </label>
                  <select
                    id="l-mode"
                    value={listingMode}
                    onChange={(e) =>
                      setListingMode(e.target.value as "SALE" | "RENT")
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="SALE">For sale</option>
                    <option value="RENT">For rent</option>
                  </select>
                </div>
              )}
            </>
          ) : (
            <div>
              <label htmlFor="l-spt" className={labelClass}>Pricing type</label>
              <select
                id="l-spt"
                value={servicePricingType ?? ""}
                onChange={(e) =>
                  setServicePricingType(
                    e.target.value === ""
                      ? null
                      : (e.target.value as "FIXED" | "STARTING_FROM"),
                  )
                }
                className={`${inputClass} mt-1`}
              >
                <option value="">Not specified</option>
                <option value="FIXED">Fixed price</option>
                <option value="STARTING_FROM">Starting from</option>
              </select>
            </div>
          )}
          <label className="flex items-center gap-2 self-end rounded-md border border-border px-3 py-2.5">
            <input
              type="checkbox"
              checked={negotiable}
              onChange={(e) => setNegotiable(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
            <span className="text-sm text-foreground">Price negotiable</span>
          </label>
          <div className="sm:col-span-2">
            <label htmlFor="l-avail" className={labelClass}>
              Availability{" "}
              <span className="text-muted">
                (manual — shoppers see this status)
              </span>
            </label>
            <select
              id="l-avail"
              value={availability}
              onChange={(e) =>
                setAvailability(e.target.value as ListingAvailability)
              }
              className={`${inputClass} mt-1 sm:max-w-64`}
            >
              {AVAILABILITY_OPTIONS.map((a) => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* ── Fashion details ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Fashion details
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          Optional attributes shoppers can filter on. Fields shown depend on
          the listing type and offer type.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {type === "PRODUCT" && (
            <>
              <fieldset className="sm:col-span-2">
                <legend className={labelClass}>Audience</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {AUDIENCE_OPTIONS.map((a) => {
                    const active = (attributes.audience ?? []).includes(a.value);
                    return (
                      <button
                        key={a.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setAttributes({
                            ...attributes,
                            audience: active
                              ? (attributes.audience ?? []).filter(
                                  (v) => v !== a.value,
                                )
                              : [...(attributes.audience ?? []), a.value],
                          })
                        }
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? "border-accent bg-accent-soft text-accent"
                            : "border-border text-foreground hover:border-border-strong"
                        }`}
                      >
                        {a.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              {offerType !== "FABRIC" && (
                <>
                  <div>
                    <label htmlFor="fa-sizes" className={labelClass}>
                      Sizes{" "}
                      <span className="text-muted">(comma separated)</span>
                    </label>
                    <input
                      id="fa-sizes"
                      value={sizesText}
                      onChange={(e) => setSizesText(e.target.value)}
                      placeholder="e.g. S, M, L, XL"
                      className={`${inputClass} mt-1`}
                    />
                  </div>
                  <div>
                    <label htmlFor="fa-colours" className={labelClass}>
                      Colours{" "}
                      <span className="text-muted">(comma separated)</span>
                    </label>
                    <input
                      id="fa-colours"
                      value={coloursText}
                      onChange={(e) => setColoursText(e.target.value)}
                      placeholder="e.g. Black, Ankara print"
                      className={`${inputClass} mt-1`}
                    />
                  </div>
                </>
              )}
              <div className={offerType === "FABRIC" ? "sm:col-span-2" : ""}>
                <label htmlFor="fa-materials" className={labelClass}>
                  {offerType === "FABRIC"
                    ? "Fabric type / material"
                    : "Materials"}{" "}
                  <span className="text-muted">(comma separated)</span>
                </label>
                <input
                  id="fa-materials"
                  value={materialsText}
                  onChange={(e) => setMaterialsText(e.target.value)}
                  placeholder={
                    offerType === "FABRIC"
                      ? "e.g. 100% cotton, Silk"
                      : "e.g. Cotton, Linen"
                  }
                  className={`${inputClass} mt-1`}
                />
              </div>
            </>
          )}
          {type === "PRODUCT" && offerType === "FABRIC" && (
            <>
              <div>
                <label htmlFor="fa-funit" className={labelClass}>
                  Price unit
                </label>
                <select
                  id="fa-funit"
                  value={fabricUnit}
                  onChange={(e) => setFabricUnit(e.target.value as FabricUnit | "")}
                  className={`${inputClass} mt-1`}
                >
                  <option value="">Not specified</option>
                  {FABRIC_UNIT_OPTIONS.map((u) => (
                    <option key={u.value} value={u.value}>{u.label}</option>
                  ))}
                </select>
              </div>
              {fabricUnit === "CUSTOM" && (
                <div>
                  <label htmlFor="fa-funitlabel" className={labelClass}>
                    Custom unit
                  </label>
                  <input
                    id="fa-funitlabel"
                    value={fabricUnitLabel}
                    onChange={(e) => setFabricUnitLabel(e.target.value)}
                    placeholder="e.g. Per 6 yards"
                    className={`${inputClass} mt-1`}
                  />
                </div>
              )}
              <div>
                <label htmlFor="fa-fminqty" className={labelClass}>
                  Minimum purchase
                </label>
                <input
                  id="fa-fminqty"
                  type="number"
                  min={1}
                  value={fabricMinQty}
                  onChange={(e) => setFabricMinQty(e.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="fa-fpattern" className={labelClass}>
                  Colour / pattern
                </label>
                <input
                  id="fa-fpattern"
                  value={fabricColourPattern}
                  onChange={(e) => setFabricColourPattern(e.target.value)}
                  placeholder="e.g. Red & gold Ankara"
                  className={`${inputClass} mt-1`}
                />
              </div>
            </>
          )}
          {type === "PRODUCT" &&
            (offerType === "MADE_TO_FIT" || offerType === "CUSTOM_DESIGN") && (
              <>
                <div>
                  <label htmlFor="fa-fsource" className={labelClass}>
                    Fabric source
                  </label>
                  <select
                    id="fa-fsource"
                    value={fabricSource}
                    onChange={(e) =>
                      setFabricSource(e.target.value as FabricSource | "")
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="">Not specified</option>
                    {FABRIC_SOURCE_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="fa-mmethod" className={labelClass}>
                    Measurements
                  </label>
                  <select
                    id="fa-mmethod"
                    value={measurementMethod}
                    onChange={(e) =>
                      setMeasurementMethod(e.target.value as MeasurementMethod | "")
                    }
                    className={`${inputClass} mt-1`}
                  >
                    <option value="">Not specified</option>
                    {MEASUREMENT_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
                {measurementMethod === "OTHER" && (
                  <div>
                    <label htmlFor="fa-mlabel" className={labelClass}>
                      Measurement arrangement
                    </label>
                    <input
                      id="fa-mlabel"
                      value={measurementLabel}
                      onChange={(e) => setMeasurementLabel(e.target.value)}
                      className={`${inputClass} mt-1`}
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="fa-tdays" className={labelClass}>
                    Turnaround (days)
                  </label>
                  <input
                    id="fa-tdays"
                    type="number"
                    min={1}
                    value={turnaroundDays}
                    onChange={(e) => setTurnaroundDays(e.target.value)}
                    className={`${inputClass} mt-1`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="fa-notes" className={labelClass}>
                    Customisation details
                  </label>
                  <textarea
                    id="fa-notes"
                    rows={2}
                    value={customisationNotes}
                    onChange={(e) => setCustomisationNotes(e.target.value)}
                    className={`${inputClass} mt-1`}
                  />
                </div>
              </>
            )}
          {type === "SERVICE" && (
            <>
              <div>
                <label htmlFor="fa-sdays" className={labelClass}>
                  Turnaround (days)
                </label>
                <input
                  id="fa-sdays"
                  type="number"
                  min={1}
                  value={turnaroundDays}
                  onChange={(e) => setTurnaroundDays(e.target.value)}
                  className={`${inputClass} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="fa-appt" className={labelClass}>
                  Appointments
                </label>
                <input
                  id="fa-appt"
                  value={appointmentInfo}
                  onChange={(e) => setAppointmentInfo(e.target.value)}
                  placeholder="e.g. By appointment only"
                  className={`${inputClass} mt-1`}
                />
              </div>
            </>
          )}
        </div>
      </section>

      {/* ── Location ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Location</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="ll-addr" className={labelClass}>Address</label>
            <input
              id="ll-addr"
              value={address.addressLine}
              onChange={(e) => setAddress({ ...address, addressLine: e.target.value })}
              maxLength={200}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="ll-city" className={labelClass}>City</label>
            <input
              id="ll-city"
              value={address.city}
              onChange={(e) => setAddress({ ...address, city: e.target.value })}
              maxLength={100}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="ll-state" className={labelClass}>State / Region</label>
            <input
              id="ll-state"
              value={address.state}
              onChange={(e) => setAddress({ ...address, state: e.target.value })}
              maxLength={100}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="ll-country" className={labelClass}>Country</label>
            <input
              id="ll-country"
              value={address.country}
              onChange={(e) => setAddress({ ...address, country: e.target.value })}
              maxLength={100}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor="ll-postal" className={labelClass}>Postal code</label>
            <input
              id="ll-postal"
              value={address.postalCode}
              onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
              maxLength={20}
              className={`${inputClass} mt-1`}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ll-radius" className={labelClass}>
              Discovery radius (km) <span className="text-muted">(optional)</span>
            </label>
            <input
              id="ll-radius"
              type="number"
              min={0}
              max={500}
              step={0.5}
              value={radiusKm}
              onChange={(e) => setRadiusKm(e.target.value)}
              className={`${inputClass} mt-1 sm:max-w-40`}
            />
          </div>
        </div>
      </section>

      {/* ── Media ── */}
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">Media</h2>
        <p className="mt-0.5 text-xs text-muted">
          Photos: up to 10 per listing — the cover on photo listings.
          Videos: up to 3 per listing, 30s–3min each — the primary on
          video listings. Both kinds can coexist.
        </p>

        {/* Photos — primary on IMAGE listings, supplementary on VIDEO */}
        <div className="mt-4">
          <p className={labelClass}>Photos ({images.length}/10)</p>
          <ul className="mt-2 space-y-2">
            {images.map((img, i) => (
              <li
                key={img.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-muted text-xs font-bold text-muted">
                  {i + 1}
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.altText ?? ""}
                  className="h-12 w-12 shrink-0 rounded-md border border-border object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-foreground">
                    {img.altText ?? "Photo"}
                    {i === 0 && (
                      <span className="ml-2 rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">
                        COVER
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[10px] text-muted">{img.url}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={mediaBusy || i === 0}
                    onClick={() => moveImage(i, -1)}
                    className="rounded p-1 text-muted hover:text-foreground disabled:opacity-30"
                    aria-label="Move photo up"
                  >
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={mediaBusy || i === images.length - 1}
                    onClick={() => moveImage(i, 1)}
                    className="rounded p-1 text-muted hover:text-foreground disabled:opacity-30"
                    aria-label="Move photo down"
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={mediaBusy}
                    onClick={() => void handleDeleteMedia(img.id)}
                    className="rounded p-1 text-muted hover:text-danger disabled:opacity-30"
                    aria-label="Delete photo"
                  >
                    <Trash size={14} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {images.length < 10 && (
            <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong">
              <ImageIcon size={14} aria-hidden="true" />
              Add photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={mediaBusy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImageUpload(f);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>

        {/* Videos — primary on VIDEO listings, supplementary on IMAGE */}
        <div className="mt-4">
          <p className={labelClass}>Videos ({videos.length}/3)</p>
          <ul className="mt-2 space-y-2">
            {videos.map((v, i) => (
              <li
                key={v.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-muted text-xs font-bold text-muted">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-foreground">
                    {v.durationSeconds
                      ? `${Math.floor(v.durationSeconds / 60)}:${String(v.durationSeconds % 60).padStart(2, "0")}`
                      : "Video"}
                    {i === 0 && (
                      <span className="ml-2 rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">
                        PRIMARY
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[10px] text-muted">{v.url}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={mediaBusy || i === 0}
                    onClick={() => moveVideo(i, -1)}
                    className="rounded p-1 text-muted hover:text-foreground disabled:opacity-30"
                    aria-label="Move video up"
                  >
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={mediaBusy || i === videos.length - 1}
                    onClick={() => moveVideo(i, 1)}
                    className="rounded p-1 text-muted hover:text-foreground disabled:opacity-30"
                    aria-label="Move video down"
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={mediaBusy}
                    onClick={() => void handleDeleteMedia(v.id)}
                    className="rounded p-1 text-muted hover:text-danger disabled:opacity-30"
                    aria-label="Delete video"
                  >
                    <Trash size={14} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {videos.length < 3 && (
            <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong">
              <VideoCamera size={14} aria-hidden="true" />
              {videoProgress !== null ? `Uploading ${videoProgress}%…` : "Add video"}
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm"
                className="sr-only"
                disabled={mediaBusy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleVideoUpload(f);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>

        {mediaError && (
          <p role="alert" className="mt-3 text-xs text-danger">{mediaError}</p>
        )}
      </section>

      {/* ── Submit ── */}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center gap-1.5 rounded-md bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          <UploadSimple size={15} aria-hidden="true" />
          {submitting ? "Saving…" : "Save changes"}
        </button>
        <button
          type="button"
          onClick={() => router.push("/dashboard/listings")}
          className="rounded-md border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
        >
          Back to listings
        </button>
        {!title.trim() && (
          <p className="flex items-center gap-1 text-xs text-muted">
            <Package size={12} aria-hidden="true" /> Title required
          </p>
        )}
      </div>
    </form>
  );
}
