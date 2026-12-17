"use client";

/**
 * Create Listing — Screen 5: "Set your price"
 *
 * For PRODUCT: price input, condition (New/Used), negotiable toggle.
 * For SERVICE: pricing type (Fixed/Starting from), price input, negotiable toggle.
 *
 * Values persist in the shared wizard draft (context) on every change.
 */

import {
  ArrowsLeftRight,
  CurrencyNgn,
  Sparkle,
  Recycle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useEffect, type ChangeEvent } from "react";
import type {
  GarmentCondition,
  ListingCondition,
  ListingPricingType,
  ServicePricingType,
} from "@/types/listing";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 6;

const GARMENT_CONDITIONS: { value: GarmentCondition; label: string; hint: string }[] = [
  { value: "LIKE_NEW", label: "Like new", hint: "Worn once or twice, no flaws" },
  { value: "GOOD", label: "Good", hint: "Light wear, still looks great" },
  { value: "FAIR", label: "Fair", hint: "Visible wear — priced accordingly" },
];

const CURRENCIES = [
  { code: "NGN", symbol: "₦", name: "Nigerian Naira" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "EUR", symbol: "€", name: "Euro" },
] as const;

/** Format a numeric string with thousand separators. */
function formatPrice(value: string): string {
  const num = value.replace(/[^\d.]/g, "");
  const parts = num.split(".");
  const intPart = parts[0] || "";
  const decPart = parts[1];
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart !== undefined ? `${formatted}.${decPart}` : formatted;
}

/** Parse formatted price back to raw numeric string. */
function parsePrice(value: string): string {
  return value.replace(/,/g, "");
}

export function ListingPriceStep() {
  const router = useRouter();
  const { draft, setPricing, setFashion } = useCreateListing();
  const isProduct = draft.type === "PRODUCT";

  // Local state for form fields
  const [price, setPrice] = useState(draft.price);
  const [currency, setCurrency] = useState(draft.currency || "NGN");
  const [condition, setCondition] = useState<ListingCondition | null>(
    draft.condition,
  );
  const [garmentCondition, setGarmentCondition] =
    useState<GarmentCondition | null>(draft.garmentCondition);
  const [pricingType, setPricingType] = useState<ListingPricingType | null>(
    draft.pricingType,
  );
  const [negotiable, setNegotiable] = useState(draft.negotiable);
  const [servicePricingType, setServicePricingType] =
    useState<ServicePricingType | null>(draft.servicePricingType);

  // Validation state
  const [touched, setTouched] = useState({
    price: false,
    condition: false,
    pricingType: false,
    servicePricingType: false,
  });

  // Sync to context on change
  useEffect(() => {
    setPricing({
      price: parsePrice(price),
      currency,
      condition: isProduct ? condition : null,
      negotiable,
      servicePricingType: isProduct ? null : servicePricingType,
    });
  }, [price, currency, condition, negotiable, servicePricingType, isProduct, setPricing]);

  // garmentCondition only survives on PRE_OWNED products.
  useEffect(() => {
    setFashion({
      garmentCondition:
        isProduct && condition === "PRE_OWNED" ? garmentCondition : null,
      pricingType: isProduct ? pricingType : null,
    });
  }, [isProduct, condition, garmentCondition, pricingType, setFashion]);

  // Validation
  const priceNum = parseFloat(parsePrice(price));
  const priceError =
    touched.price && (!price.trim() || isNaN(priceNum) || priceNum <= 0)
      ? "Enter a valid price."
      : null;
  const conditionError =
    isProduct && touched.condition && !condition
      ? "Select a condition."
      : null;
  const pricingTypeError =
    isProduct && touched.pricingType && !pricingType
      ? "Choose how your price works."
      : null;
  const servicePricingTypeError =
    !isProduct && touched.servicePricingType && !servicePricingType
      ? "Select how you charge."
      : null;

  const isValid =
    price.trim() &&
    !isNaN(priceNum) &&
    priceNum > 0 &&
    (isProduct
      ? condition !== null && pricingType !== null
      : servicePricingType !== null);

  function handlePriceChange(e: ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value.replace(/[^\d.,]/g, "");
    setPrice(formatPrice(raw));
  }

  function handleNext() {
    setTouched({
      price: true,
      condition: true,
      pricingType: true,
      servicePricingType: true,
    });
    if (!isValid) return;
    router.push("/listings/new/location");
  }

  const subtitle = isProduct
    ? "Choose a price and condition for your item."
    : "Choose how you charge for this service.";

  return (
    <ListingWizardShell
      step={STEP}
      title="Set your price"
      subtitle={subtitle}
      backHref="/listings/new/details"
      backLabel="Back to details"
      onNext={handleNext}
      nextDisabled={!isValid}
      nextDisabledHint={
        isProduct
          ? "Enter a price, choose how it works and select condition to continue."
          : "Enter a price and select pricing type to continue."
      }
    >
      {/* Type badge */}
      <div className="mt-4">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            isProduct
              ? "bg-accent/10 text-accent"
              : "bg-blue-500/10 text-blue-600 dark:text-blue-400"
          }`}
        >
          {isProduct ? "Product listing" : "Service listing"}
        </span>
      </div>

      <div className="mt-8 flex flex-col gap-8">
        {/* SERVICE: Pricing type */}
        {!isProduct && (
          <div>
            <label className="block text-sm font-semibold text-foreground">
              Pricing type <span className="text-accent">*</span>
            </label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setServicePricingType("FIXED");
                  setTouched((t) => ({ ...t, servicePricingType: true }));
                }}
                className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                  servicePricingType === "FIXED"
                    ? "border-accent bg-accent/5"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <span className="text-sm font-bold text-foreground">
                  Fixed price
                </span>
                <span className="mt-1 text-xs text-muted">
                  One clear price for this service.
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setServicePricingType("STARTING_FROM");
                  setTouched((t) => ({ ...t, servicePricingType: true }));
                }}
                className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                  servicePricingType === "STARTING_FROM"
                    ? "border-accent bg-accent/5"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <span className="text-sm font-bold text-foreground">
                  Starting from
                </span>
                <span className="mt-1 text-xs text-muted">
                  Base price, may vary by scope.
                </span>
              </button>
            </div>
            {servicePricingTypeError && (
              <p className="mt-2 text-xs font-medium text-danger">
                {servicePricingTypeError}
              </p>
            )}
          </div>
        )}

        {/* Price input */}
        <div>
          <label
            htmlFor="listing-price"
            className="block text-sm font-semibold text-foreground"
          >
            Price <span className="text-accent">*</span>
          </label>
          <div className="mt-2 flex gap-2">
            {/* Currency selector */}
            <div className="relative">
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="h-12 appearance-none rounded-xl border border-border bg-surface pl-4 pr-10 text-sm font-medium text-foreground transition-colors focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                aria-label="Currency"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
              <CurrencyNgn
                size={16}
                weight="bold"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
            </div>
            {/* Amount input */}
            <input
              id="listing-price"
              type="text"
              inputMode="decimal"
              placeholder={isProduct ? "e.g. 25,000" : "e.g. 50,000"}
              value={price}
              onChange={handlePriceChange}
              onBlur={() => setTouched((t) => ({ ...t, price: true }))}
              aria-invalid={priceError !== null}
              className={`h-12 flex-1 rounded-xl border bg-surface px-4 text-base text-foreground placeholder:text-muted transition-colors focus:outline-none ${
                priceError
                  ? "border-danger focus:border-danger"
                  : "border-border focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              }`}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {isProduct
              ? "Set a clear and fair price for your item."
              : "Set a clear and fair price for your service."}
          </p>
          {priceError && (
            <p className="mt-1.5 text-xs font-medium text-danger">
              {priceError}
            </p>
          )}
        </div>

        {/* PRODUCT: Pricing mode — fixed vs starting price */}
        {isProduct && (
          <div>
            <label className="block text-sm font-semibold text-foreground">
              How does your price work? <span className="text-accent">*</span>
            </label>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setPricingType("FIXED_PRICE");
                  setTouched((t) => ({ ...t, pricingType: true }));
                }}
                className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                  pricingType === "FIXED_PRICE"
                    ? "border-accent bg-accent/5"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <span className="text-sm font-bold text-foreground">
                  Fixed price
                </span>
                <span className="mt-1 text-xs text-muted">
                  The listed amount is the price.
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPricingType("STARTING_PRICE");
                  setTouched((t) => ({ ...t, pricingType: true }));
                }}
                className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                  pricingType === "STARTING_PRICE"
                    ? "border-accent bg-accent/5"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <span className="text-sm font-bold text-foreground">
                  Starting price
                </span>
                <span className="mt-1 text-xs text-muted">
                  The listed amount is the minimum starting cost.
                </span>
              </button>
            </div>
            {pricingTypeError && (
              <p className="mt-2 text-xs font-medium text-danger">
                {pricingTypeError}
              </p>
            )}
          </div>
        )}

        {/* PRODUCT: Condition — New / Pre-owned (thrift) */}
        {isProduct && (
          <div>
            <label className="block text-sm font-semibold text-foreground">
              Condition <span className="text-accent">*</span>
            </label>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setCondition("NEW");
                  setGarmentCondition(null);
                  setTouched((t) => ({ ...t, condition: true }));
                }}
                className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                  condition === "NEW"
                    ? "border-accent bg-accent/5"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-accent/10">
                  <Sparkle
                    size={18}
                    weight="duotone"
                    className="text-accent"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-sm font-bold text-foreground">New</span>
                <span className="mt-1 text-xs text-muted">
                  Brand new · Never worn
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCondition("PRE_OWNED");
                  setTouched((t) => ({ ...t, condition: true }));
                }}
                className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition-colors ${
                  condition === "PRE_OWNED"
                    ? "border-accent bg-accent/5"
                    : "border-border bg-surface hover:border-border-strong"
                }`}
              >
                <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-accent/10">
                  <Recycle
                    size={18}
                    weight="duotone"
                    className="text-accent"
                    aria-hidden="true"
                  />
                </span>
                <span className="text-sm font-bold text-foreground">
                  Pre-owned
                </span>
                <span className="mt-1 text-xs text-muted">
                  Previously owned — describe the wear honestly.
                </span>
              </button>
            </div>
            {conditionError && (
              <p className="mt-2 text-xs font-medium text-danger">
                {conditionError}
              </p>
            )}

            {/* Garment grade — only for pre-owned pieces */}
            {condition === "PRE_OWNED" && (
              <div className="mt-4">
                <span className="block text-sm font-semibold text-foreground">
                  Garment condition{" "}
                  <span className="font-normal text-muted">(optional)</span>
                </span>
                <div className="mt-2 grid grid-cols-3 gap-3">
                  {GARMENT_CONDITIONS.map((g) => {
                    const selected = garmentCondition === g.value;
                    return (
                      <button
                        key={g.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setGarmentCondition(selected ? null : g.value)
                        }
                        className={`rounded-xl border-2 px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                          selected
                            ? "border-accent bg-accent-soft"
                            : "border-border bg-surface hover:border-border-strong"
                        }`}
                      >
                        <span className="block text-sm font-bold text-foreground">
                          {g.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                          {g.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Service hint */}
        {!isProduct && (
          <div className="flex items-start gap-3 rounded-xl bg-amber-500/10 p-4">
            <ArrowsLeftRight
              size={20}
              weight="duotone"
              className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <p className="text-sm text-amber-700 dark:text-amber-300">
              You can always discuss the final price with the buyer after they
              contact you.
            </p>
          </div>
        )}

        {/* Negotiable toggle */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4">
          <div>
            <span className="block text-sm font-semibold text-foreground">
              Negotiable
            </span>
            <span className="mt-0.5 block text-xs text-muted">
              Let buyers know if the price is open to offers.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={negotiable}
            onClick={() => setNegotiable((n) => !n)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              negotiable ? "bg-accent" : "bg-border"
            }`}
          >
            <span
              className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                negotiable ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>
    </ListingWizardShell>
  );
}
