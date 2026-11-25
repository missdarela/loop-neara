"use client";

/**
 * Step 6 — Review & Submit
 * Shows a summary of all entered data and requires terms acceptance
 * before the wizard can complete onboarding.
 */

import type { DraftForm } from "./types";

const errorClass = "mt-1 text-xs text-accent";

export function validateStep6(form: DraftForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.termsAccepted) {
    errors.termsAccepted = "You must accept the terms to continue.";
  }
  return errors;
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
  submitError: string | null;
}

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd className="text-right text-sm text-foreground">
        {value || <span className="text-muted italic">Not set</span>}
      </dd>
    </div>
  );
}

export function Step6Review({ form, onChange, errors, submitError }: Props) {
  const hasLocation =
    form.location.city ||
    form.location.state ||
    form.location.country ||
    form.location.addressLine;

  const locationSummary = hasLocation
    ? [
        form.location.addressLine,
        form.location.city,
        form.location.neighbourhood,
        form.location.state,
        form.location.country,
      ]
        .filter(Boolean)
        .join(", ")
    : null;

  const visibilityLabel =
    form.locationVisibility === "EXACT"
      ? "Full address visible"
      : form.locationVisibility === "GENERAL"
        ? "City & neighbourhood only"
        : "Hidden";

  return (
    <div className="mt-6 flex flex-col gap-6">
      {submitError && (
        <p role="alert" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-danger">
          {submitError}
        </p>
      )}

      {/* Summary */}
      <section>
        <h2 className="text-base font-semibold text-foreground">Your store</h2>
        <dl className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface px-4">
          <Row label="Name" value={form.storeName} />
          <Row label="Category" value={form.primaryCategoryName || null} />
          <Row
            label="Type"
            value={
              form.businessTypes.length
                ? form.businessTypes
                    .map((t) =>
                      t === "PHYSICAL"
                        ? "Physical shop"
                        : t === "ONLINE"
                          ? "Online only"
                          : "Home-based",
                    )
                    .join(", ")
                : null
            }
          />
          {form.description && (
            <Row label="Description" value={form.description.slice(0, 80) + (form.description.length > 80 ? "…" : "")} />
          )}
        </dl>
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">Location</h2>
        <dl className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface px-4">
          <Row label="Address" value={locationSummary} />
          <Row label="Visibility" value={visibilityLabel} />
        </dl>
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">Contact</h2>
        <dl className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface px-4">
          <Row label="Email" value={form.contactEmail || null} />
          <Row label="Phone" value={form.contactPhone || null} />
          <Row
            label="Fulfilment"
            value={[
              form.deliveryAvailable ? "Delivery" : "",
              form.pickupAvailable ? "Pickup" : "",
            ]
              .filter(Boolean)
              .join(", ") || null}
          />
        </dl>
      </section>

      {/* Terms */}
      <div>
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={form.termsAccepted}
            onChange={(e) => onChange({ termsAccepted: e.target.checked })}
            className="mt-0.5 h-4 w-4 accent-accent"
          />
          <span className="text-sm text-foreground">
            I agree to the LOOP NEARA{" "}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:text-accent-hover underline underline-offset-2"
            >
              Seller Terms & Conditions
            </a>{" "}
            and confirm that my store information is accurate.
          </span>
        </label>
        {errors.termsAccepted ? (
          <p className={errorClass} role="alert">{errors.termsAccepted}</p>
        ) : null}
      </div>

      <p className="text-xs text-muted">
        Your contact details will need to be verified before your first listing
        is published. You will receive verification instructions by email or SMS.
      </p>
    </div>
  );
}
