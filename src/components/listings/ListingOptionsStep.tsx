"use client";

/**
 * Create Listing — Screen 3: "The details"
 *
 * Conditional fashion attributes driven by the listing type and offer
 * type picked on Screen 1:
 *   PRODUCT + READY_TO_WEAR  → audience, sizes, colours, materials
 *   PRODUCT + FABRIC         → fabric unit, minimum quantity, colour/pattern
 *   PRODUCT + MADE_TO_FIT /
 *   CUSTOM_DESIGN            → fabric source, measurement, turnaround
 *   SERVICE                  → turnaround / appointment info
 * Every listing also gets a manual availability status.
 *
 * Values live in the shared wizard draft (`attributes` JSON + the
 * scalar fashion fields) and are submitted at publish time.
 */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type {
  FabricSource,
  FabricUnit,
  FashionAttributes,
  FashionAudience,
  ListingAvailability,
  ListingOfferType,
  MeasurementMethod,
} from "@/types/listing";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 3;

const OFFER_TYPES: {
  value: ListingOfferType;
  title: string;
  description: string;
}[] = [
  {
    value: "READY_TO_WEAR",
    title: "Ready-to-Wear",
    description: "Finished pieces sold as they are",
  },
  {
    value: "MADE_TO_FIT",
    title: "Made-to-Fit",
    description: "Tailored to the customer's measurements",
  },
  {
    value: "FABRIC",
    title: "Fabric",
    description: "Sold by the yard, metre or piece",
  },
  {
    value: "CUSTOM_DESIGN",
    title: "Custom Design",
    description: "Designed and made from scratch",
  },
];

const AUDIENCES: { value: FashionAudience; label: string }[] = [
  { value: "WOMEN", label: "Women" },
  { value: "MEN", label: "Men" },
  { value: "UNISEX", label: "Unisex" },
  { value: "BABY", label: "Baby" },
  { value: "CHILDREN", label: "Children" },
];

const SIZE_PRESETS = [
  "XXS",
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "3XL",
  "4XL",
  "5XL",
];

const COLOUR_PRESETS = [
  "Black",
  "White",
  "Navy",
  "Blue",
  "Red",
  "Green",
  "Yellow",
  "Pink",
  "Purple",
  "Orange",
  "Brown",
  "Beige",
  "Grey",
  "Gold",
  "Silver",
];

const FABRIC_UNITS: { value: FabricUnit; label: string }[] = [
  { value: "YARD", label: "Per yard" },
  { value: "METRE", label: "Per metre" },
  { value: "PIECE", label: "Per piece" },
  { value: "CUSTOM", label: "Other unit" },
];

const FABRIC_SOURCES: { value: FabricSource; label: string; hint: string }[] = [
  { value: "VENDOR", label: "I supply the fabric", hint: "You provide the material." },
  { value: "CUSTOMER", label: "Customer supplies", hint: "They bring their own fabric." },
];

const MEASUREMENT_METHODS: { value: MeasurementMethod; label: string }[] = [
  { value: "IN_PERSON", label: "In person" },
  { value: "SELF", label: "Self-measurement guide" },
  { value: "VIDEO_CALL", label: "Video call" },
  { value: "OTHER", label: "Other" },
];

const AVAILABILITY: {
  value: ListingAvailability;
  label: string;
  hint: string;
}[] = [
  { value: "AVAILABLE", label: "Available", hint: "Ready to sell or take orders" },
  { value: "ON_ORDER", label: "On order", hint: "You accept orders and source it" },
  {
    value: "LIMITED_AVAILABILITY",
    label: "Limited availability",
    hint: "Only a few left or few slots",
  },
  { value: "OUT_OF_STOCK", label: "Out of stock", hint: "Not currently taking orders" },
];

const labelClass = "block text-sm font-semibold text-foreground";
const inputClass =
  "w-full rounded-xl border border-border bg-surface px-4 py-3 text-base text-foreground placeholder:text-muted transition-colors focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const sectionClass = "flex flex-col gap-4 border-t border-border pt-6";

/** Merge two string lists, deduped case-insensitively, order preserved. */
function mergeTags(base: string[], extra: string[]): string[] {
  const seen = new Set(base.map((v) => v.toLowerCase()));
  const out = [...base];
  for (const v of extra) {
    const t = v.trim();
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out;
}

/**
 * Multi-select chips: preset toggles plus a free-text input for values
 * outside the presets (e.g. " Ankara print ", "38", "One size").
 */
function ChipSelect({
  label,
  presets,
  selected,
  onChange,
  placeholder,
}: {
  label: string;
  presets: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [custom, setCustom] = useState("");

  function toggle(value: string) {
    const lower = value.toLowerCase();
    onChange(
      selected.some((s) => s.toLowerCase() === lower)
        ? selected.filter((s) => s.toLowerCase() !== lower)
        : [...selected, value],
    );
  }

  function addCustom() {
    const parts = custom
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length) onChange(mergeTags(selected, parts));
    setCustom("");
  }

  const all = mergeTags(presets, selected);
  return (
    <div>
      <span className={labelClass}>{label}</span>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={label}>
        {all.map((value) => {
          const active = selected.some((s) => s.toLowerCase() === value.toLowerCase());
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(value)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                active
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border bg-surface text-foreground hover:border-border-strong"
              }`}
            >
              {value}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder={placeholder}
          aria-label={`Add custom ${label.toLowerCase()}`}
          className={`${inputClass} !py-2.5 text-sm`}
        />
        <button
          type="button"
          onClick={addCustom}
          disabled={!custom.trim()}
          className="shrink-0 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-40"
        >
          Add
        </button>
      </div>
    </div>
  );
}

export function ListingOptionsStep() {
  const router = useRouter();
  const { draft, setOfferType, setFashion } = useCreateListing();
  const isProduct = draft.type === "PRODUCT";
  const offerType = draft.offerType;

  // Local field state — synced into the draft on every change.
  const [audience, setAudience] = useState<FashionAudience[]>(
    draft.attributes?.audience ?? [],
  );
  const [sizes, setSizes] = useState<string[]>(draft.attributes?.sizes ?? []);
  const [colours, setColours] = useState<string[]>(draft.attributes?.colours ?? []);
  const [materials, setMaterials] = useState(draft.attributes?.materials?.join(", ") ?? "");
  const [fabricUnit, setFabricUnit] = useState<FabricUnit | "">(
    draft.attributes?.fabric?.unit ?? "",
  );
  const [fabricUnitLabel, setFabricUnitLabel] = useState(
    draft.attributes?.fabric?.unitLabel ?? "",
  );
  const [fabricMinQty, setFabricMinQty] = useState(
    draft.attributes?.fabric?.minQuantity?.toString() ?? "",
  );
  const [fabricColourPattern, setFabricColourPattern] = useState(
    draft.attributes?.fabric?.colourPattern ?? "",
  );
  const [fabricSource, setFabricSource] = useState<FabricSource | "">(
    draft.attributes?.madeToFit?.fabricSource ?? "",
  );
  const [measurementMethod, setMeasurementMethod] = useState<MeasurementMethod | "">(
    draft.attributes?.madeToFit?.measurementMethod ?? "",
  );
  const [measurementLabel, setMeasurementLabel] = useState(
    draft.attributes?.madeToFit?.measurementMethodLabel ?? "",
  );
  const [turnaroundDays, setTurnaroundDays] = useState(
    (draft.attributes?.madeToFit?.turnaroundDays ??
      draft.attributes?.service?.turnaroundDays ??
      "").toString(),
  );
  const [customisationNotes, setCustomisationNotes] = useState(
    draft.attributes?.madeToFit?.customisationNotes ?? "",
  );
  const [appointmentInfo, setAppointmentInfo] = useState(
    draft.attributes?.service?.appointmentInfo ?? "",
  );
  const [availability, setAvailability] = useState<ListingAvailability>(
    draft.availability,
  );

  const isFabric = isProduct && offerType === "FABRIC";
  const isMadeToFit =
    isProduct &&
    (offerType === "MADE_TO_FIT" || offerType === "CUSTOM_DESIGN");
  const isService = !isProduct;

  // Build the canonical attributes object and persist on every change.
  const attributes = useMemo<FashionAttributes>(() => {
    const attrs: FashionAttributes = {};
    if (isProduct) {
      if (audience.length) attrs.audience = audience;
      if (sizes.length) attrs.sizes = sizes;
      if (colours.length) attrs.colours = colours;
      const mats = materials
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean);
      if (mats.length) attrs.materials = mats;
    }
    if (isFabric) {
      const fabric: NonNullable<FashionAttributes["fabric"]> = {};
      if (fabricUnit) fabric.unit = fabricUnit;
      if (fabricUnitLabel.trim()) fabric.unitLabel = fabricUnitLabel.trim();
      const qty = parseInt(fabricMinQty, 10);
      if (Number.isInteger(qty) && qty > 0) fabric.minQuantity = qty;
      if (fabricColourPattern.trim())
        fabric.colourPattern = fabricColourPattern.trim();
      if (Object.keys(fabric).length) attrs.fabric = fabric;
    }
    if (isMadeToFit) {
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
    if (isService) {
      const service: NonNullable<FashionAttributes["service"]> = {};
      const days = parseInt(turnaroundDays, 10);
      if (Number.isInteger(days) && days > 0) service.turnaroundDays = days;
      if (appointmentInfo.trim()) service.appointmentInfo = appointmentInfo.trim();
      if (Object.keys(service).length) attrs.service = service;
    }
    return attrs;
  }, [
    isProduct,
    isFabric,
    isMadeToFit,
    isService,
    audience,
    sizes,
    colours,
    materials,
    fabricUnit,
    fabricUnitLabel,
    fabricMinQty,
    fabricColourPattern,
    fabricSource,
    measurementMethod,
    measurementLabel,
    turnaroundDays,
    customisationNotes,
    appointmentInfo,
  ]);

  // Persist whenever the derived state changes.
  useEffect(() => {
    setFashion({ availability, attributes });
  }, [availability, attributes, setFashion]);

  // Offer-type changes also prune attributes that no longer apply.
  function pickOfferType(value: ListingOfferType) {
    setOfferType(value);
  }

  function handleNext() {
    router.push(
      draft.mediaMode === "IMAGE" ? "/listings/new/images" : "/listings/new/video",
    );
  }

  const subtitle = isService
    ? "Tell shoppers about your service."
    : "Tell shoppers about your piece — everything here is optional except availability.";

  return (
    <ListingWizardShell
      step={STEP}
      title="The details"
      subtitle={subtitle}
      backHref="/listings/new/category"
      backLabel="Back to category selection"
      onNext={handleNext}
    >
      <div className="mt-6 flex flex-col gap-8">
        {/* Offer type — PRODUCT only; preselected by the entry shortcut */}
        {isProduct && (
          <section aria-label="Offer type" className={sectionClass}>
            <div>
              <span className={labelClass}>What are you offering?</span>
              <p className="mt-0.5 text-xs text-muted">
                Picked on the previous step — change it here if needed.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {OFFER_TYPES.map((o) => {
                const selected = offerType === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => pickOfferType(o.value)}
                    className={`rounded-2xl border-2 p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      selected
                        ? "border-accent bg-accent-soft"
                        : "border-border bg-surface hover:border-border-strong"
                    }`}
                  >
                    <span className="block text-sm font-bold text-foreground">
                      {o.title}
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      {o.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Audience — all product types */}
        {isProduct && (
          <section aria-label="Audience" className={sectionClass}>
            <div>
              <span className={labelClass}>Who is it for?</span>
              <p className="mt-0.5 text-xs text-muted">
                Select every audience this fits — helps shoppers filter.
              </p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Audience">
              {AUDIENCES.map((a) => {
                const active = audience.includes(a.value);
                return (
                  <button
                    key={a.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setAudience(
                        active
                          ? audience.filter((v) => v !== a.value)
                          : [...audience, a.value],
                      )
                    }
                    className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-border bg-surface text-foreground hover:border-border-strong"
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Sizes and colours — wearable products (not fabrics) */}
        {isProduct && offerType !== "FABRIC" && (
          <section aria-label="Sizing and colours" className={sectionClass}>
            <ChipSelect
              label="Sizes"
              presets={SIZE_PRESETS}
              selected={sizes}
              onChange={setSizes}
              placeholder="e.g. 38, One size, Custom"
            />
            <ChipSelect
              label="Colours"
              presets={COLOUR_PRESETS}
              selected={colours}
              onChange={setColours}
              placeholder="e.g. Ankara print, Ivory"
            />
          </section>
        )}

        {/* Materials — every product, including fabrics */}
        {isProduct && (
          <section aria-label="Materials" className={sectionClass}>
            <div>
              <label htmlFor="listing-materials" className={labelClass}>
                {isFabric ? "Fabric type / material" : "Materials"}
              </label>
              <input
                id="listing-materials"
                type="text"
                value={materials}
                onChange={(e) => setMaterials(e.target.value)}
                placeholder={
                  isFabric
                    ? "e.g. 100% cotton, Silk blend, Lace"
                    : "e.g. Cotton, Linen, Ankara print — comma separated"
                }
                className={`${inputClass} mt-2`}
              />
              <p className="mt-1.5 text-xs text-muted">
                {isFabric
                  ? "The fabric composition or type."
                  : "Separate multiple materials with commas."}
              </p>
            </div>
          </section>
        )}

        {/* Fabric details — FABRIC offer type */}
        {isFabric && (
          <section aria-label="Fabric details" className={sectionClass}>
            <div>
              <span className={labelClass}>Price unit</span>
              <p className="mt-0.5 text-xs text-muted">
                The unit your price applies to.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                {FABRIC_UNITS.map((u) => {
                  const selected = fabricUnit === u.value;
                  return (
                    <button
                      key={u.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFabricUnit(selected ? "" : u.value)}
                      className={`rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                        selected
                          ? "border-accent bg-accent-soft text-accent"
                          : "border-border bg-surface text-foreground hover:border-border-strong"
                      }`}
                    >
                      {u.label}
                    </button>
                  );
                })}
              </div>
              {fabricUnit === "CUSTOM" && (
                <input
                  type="text"
                  value={fabricUnitLabel}
                  onChange={(e) => setFabricUnitLabel(e.target.value)}
                  placeholder="e.g. Per 6 yards, Per roll"
                  aria-label="Custom price unit"
                  className={`${inputClass} mt-3`}
                />
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="fabric-min-qty" className={labelClass}>
                  Minimum purchase
                </label>
                <input
                  id="fabric-min-qty"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={fabricMinQty}
                  onChange={(e) => setFabricMinQty(e.target.value)}
                  placeholder="e.g. 2"
                  className={`${inputClass} mt-2`}
                />
                <p className="mt-1.5 text-xs text-muted">
                  Smallest quantity a buyer can order.
                </p>
              </div>
              <div>
                <label htmlFor="fabric-pattern" className={labelClass}>
                  Colour / pattern
                </label>
                <input
                  id="fabric-pattern"
                  type="text"
                  value={fabricColourPattern}
                  onChange={(e) => setFabricColourPattern(e.target.value)}
                  placeholder="e.g. Red & gold Ankara print"
                  className={`${inputClass} mt-2`}
                />
              </div>
            </div>
          </section>
        )}

        {/* Made-to-fit / custom-design details */}
        {isMadeToFit && (
          <section aria-label="Made-to-fit details" className={sectionClass}>
            <div>
              <span className={labelClass}>Who supplies the fabric?</span>
              <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FABRIC_SOURCES.map((s) => {
                  const selected = fabricSource === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setFabricSource(selected ? "" : s.value)}
                      className={`rounded-2xl border-2 p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                        selected
                          ? "border-accent bg-accent-soft"
                          : "border-border bg-surface hover:border-border-strong"
                      }`}
                    >
                      <span className="block text-sm font-bold text-foreground">
                        {s.label}
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {s.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="measurement-method" className={labelClass}>
                  Measurements
                </label>
                <select
                  id="measurement-method"
                  value={measurementMethod}
                  onChange={(e) =>
                    setMeasurementMethod(e.target.value as MeasurementMethod | "")
                  }
                  className={`${inputClass} mt-2`}
                >
                  <option value="">Choose how measurements happen</option>
                  {MEASUREMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                {measurementMethod === "OTHER" && (
                  <input
                    type="text"
                    value={measurementLabel}
                    onChange={(e) => setMeasurementLabel(e.target.value)}
                    placeholder="Describe the arrangement"
                    aria-label="Measurement arrangement"
                    className={`${inputClass} mt-2`}
                  />
                )}
              </div>
              <div>
                <label htmlFor="turnaround-days" className={labelClass}>
                  Turnaround time (days)
                </label>
                <input
                  id="turnaround-days"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={turnaroundDays}
                  onChange={(e) => setTurnaroundDays(e.target.value)}
                  placeholder="e.g. 14"
                  className={`${inputClass} mt-2`}
                />
                <p className="mt-1.5 text-xs text-muted">
                  Typical days from order to ready.
                </p>
              </div>
            </div>
            <div>
              <label htmlFor="customisation-notes" className={labelClass}>
                Customisation details
              </label>
              <textarea
                id="customisation-notes"
                rows={3}
                value={customisationNotes}
                onChange={(e) => setCustomisationNotes(e.target.value)}
                placeholder="e.g. Choose your fabric, neckline and sleeve style — tell buyers what they can customise."
                className={`${inputClass} mt-2 resize-y`}
              />
            </div>
          </section>
        )}

        {/* Service details */}
        {isService && (
          <section aria-label="Service details" className={sectionClass}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="service-turnaround" className={labelClass}>
                  Turnaround (days)
                </label>
                <input
                  id="service-turnaround"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={turnaroundDays}
                  onChange={(e) => setTurnaroundDays(e.target.value)}
                  placeholder="e.g. 7"
                  className={`${inputClass} mt-2`}
                />
                <p className="mt-1.5 text-xs text-muted">
                  Typical days to complete the service.
                </p>
              </div>
              <div>
                <label htmlFor="appointment-info" className={labelClass}>
                  Appointments
                </label>
                <input
                  id="appointment-info"
                  type="text"
                  value={appointmentInfo}
                  onChange={(e) => setAppointmentInfo(e.target.value)}
                  placeholder="e.g. By appointment only, Mon–Sat"
                  className={`${inputClass} mt-2`}
                />
              </div>
            </div>
          </section>
        )}

        {/* Availability — every listing */}
        <section aria-label="Availability" className={sectionClass}>
          <div>
            <span className={labelClass}>Availability</span>
            <p className="mt-0.5 text-xs text-muted">
              You control this manually — it never updates itself.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {AVAILABILITY.map((a) => {
              const selected = availability === a.value;
              return (
                <button
                  key={a.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setAvailability(a.value)}
                  className={`rounded-2xl border-2 p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    selected
                      ? "border-accent bg-accent-soft"
                      : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <span className="block text-sm font-bold text-foreground">
                    {a.label}
                  </span>
                  <span className="mt-1 block text-xs text-muted">{a.hint}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </ListingWizardShell>
  );
}
