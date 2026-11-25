"use client";

/**
 * Step 5 — Contact & Operations
 * At least one of contactEmail or contactPhone is required.
 * Delivery/pickup availability and service coverage are optional.
 */

import type { DraftForm } from "./types";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";
const errorClass = "mt-1 text-xs text-accent";

export function validateStep5(form: DraftForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.contactEmail.trim() && !form.contactPhone.trim()) {
    errors.contactEmail = "Provide at least one contact method (email or phone).";
  }
  return errors;
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
}

export function Step5Contact({ form, onChange, errors }: Props) {
  return (
    <div className="mt-6 flex flex-col gap-5">
      {/* Contact email */}
      <div>
        <label htmlFor="ob-contact-email" className={labelClass}>
          Contact email{" "}
          <span className="text-muted">(required if no phone)</span>
        </label>
        <input
          id="ob-contact-email"
          type="email"
          value={form.contactEmail}
          onChange={(e) => onChange({ contactEmail: e.target.value })}
          placeholder="store@example.com"
          autoComplete="email"
          className={`${inputClass} mt-1`}
        />
        {errors.contactEmail ? (
          <p className={errorClass} role="alert">{errors.contactEmail}</p>
        ) : null}
      </div>

      {/* Contact phone */}
      <div>
        <label htmlFor="ob-contact-phone" className={labelClass}>
          Contact phone{" "}
          <span className="text-muted">(required if no email)</span>
        </label>
        <input
          id="ob-contact-phone"
          type="tel"
          value={form.contactPhone}
          onChange={(e) => onChange({ contactPhone: e.target.value })}
          placeholder="+234 800 000 0000"
          autoComplete="tel"
          className={`${inputClass} mt-1`}
        />
        {errors.contactPhone ? (
          <p className={errorClass} role="alert">{errors.contactPhone}</p>
        ) : null}
      </div>

      <p className="text-xs text-muted">
        Contact details must be verified before your store goes live. You will
        receive a verification code after setup.
      </p>

      <hr className="border-border" />

      {/* Fulfilment */}
      <fieldset>
        <legend className={`${labelClass} mb-2`}>Fulfilment options</legend>
        <div className="flex flex-col gap-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 transition-colors hover:border-accent/50">
            <input
              type="checkbox"
              checked={form.deliveryAvailable}
              onChange={(e) => onChange({ deliveryAvailable: e.target.checked })}
              className="h-4 w-4 accent-accent"
            />
            <span>
              <span className="block text-sm font-medium text-foreground">Delivery available</span>
              <span className="block text-xs text-muted">You can deliver items or services to customers.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 transition-colors hover:border-accent/50">
            <input
              type="checkbox"
              checked={form.pickupAvailable}
              onChange={(e) => onChange({ pickupAvailable: e.target.checked })}
              className="h-4 w-4 accent-accent"
            />
            <span>
              <span className="block text-sm font-medium text-foreground">Pickup available</span>
              <span className="block text-xs text-muted">Customers can collect from you directly.</span>
            </span>
          </label>
        </div>
      </fieldset>

      {/* Coverage radius */}
      <div>
        <label htmlFor="ob-coverage-radius" className={labelClass}>
          Delivery radius <span className="text-muted">(km, optional)</span>
        </label>
        <input
          id="ob-coverage-radius"
          type="number"
          min={0}
          max={500}
          step={1}
          value={form.coverageRadiusKm}
          onChange={(e) => onChange({ coverageRadiusKm: e.target.value })}
          placeholder="e.g. 20"
          className={`${inputClass} mt-1`}
        />
        <p className="mt-1 text-xs text-muted">
          Used to match your listings with nearby buyers.
        </p>
      </div>

      {/* Named areas */}
      <div>
        <label htmlFor="ob-coverage-areas" className={labelClass}>
          Service areas <span className="text-muted">(optional, comma-separated)</span>
        </label>
        <input
          id="ob-coverage-areas"
          type="text"
          value={form.coverageNamedAreas}
          onChange={(e) => onChange({ coverageNamedAreas: e.target.value })}
          placeholder="Ikeja, Victoria Island, Lekki"
          className={`${inputClass} mt-1`}
        />
        <p className="mt-1 text-xs text-muted">
          Named areas, districts or neighbourhoods you serve.
        </p>
      </div>
    </div>
  );
}
