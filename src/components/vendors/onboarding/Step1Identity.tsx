"use client";

/**
 * Step 1 — Business Identity
 * Fields: storeName (required), description (optional), businessTypes (optional)
 */

import { slugifyStoreName } from "@/lib/onboarding-slugs";
import type { DraftForm, BusinessType } from "./types";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";
const errorClass = "mt-1 text-xs text-accent";

const BUSINESS_TYPES: { value: BusinessType; label: string; hint: string }[] = [
  { value: "PHYSICAL", label: "Physical shop", hint: "You have a fixed storefront customers can visit." },
  { value: "ONLINE", label: "Online only", hint: "You sell and deliver remotely." },
  { value: "HOME_BASED", label: "Home-based", hint: "You operate from your home." },
];

export function validateStep1(form: DraftForm): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.storeName.trim()) {
    errors.storeName = "Store name is required.";
  } else if (form.storeName.trim().length > 100) {
    errors.storeName = "Store name must be 100 characters or fewer.";
  }
  if (form.description.length > 2000) {
    errors.description = "Description must be 2000 characters or fewer.";
  }
  return errors;
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
}

export function Step1Identity({ form, onChange, errors }: Props) {
  function toggleType(type: BusinessType) {
    const next = form.businessTypes.includes(type)
      ? form.businessTypes.filter((t) => t !== type)
      : [...form.businessTypes, type];
    onChange({ businessTypes: next });
  }

  return (
    <div className="mt-6 flex flex-col gap-5">
      {/* Store name */}
      <div>
        <label htmlFor="ob-store-name" className={labelClass}>
          Store name <span className="text-accent" aria-hidden="true">*</span>
        </label>
        <input
          id="ob-store-name"
          type="text"
          value={form.storeName}
          onChange={(e) => {
            const storeName = e.target.value;
            // Auto-generate the Store URL until the vendor customizes it
            // manually in Step 3.
            onChange(
              form.slugCustomized
                ? { storeName }
                : { storeName, slug: slugifyStoreName(storeName) },
            );
          }}
          maxLength={100}
          placeholder="e.g. Ada's Thrift Corner"
          autoComplete="organization"
          className={`${inputClass} mt-1`}
        />
        {errors.storeName ? (
          <p className={errorClass} role="alert">{errors.storeName}</p>
        ) : (
          <p className="mt-1 text-xs text-muted">This is the name customers will see.</p>
        )}
      </div>

      {/* Description */}
      <div>
        <label htmlFor="ob-description" className={labelClass}>
          Description <span className="text-muted">(optional)</span>
        </label>
        <textarea
          id="ob-description"
          value={form.description}
          onChange={(e) => onChange({ description: e.target.value })}
          maxLength={2000}
          rows={4}
          placeholder="Tell customers what you sell and what makes your store special…"
          className={`${inputClass} mt-1 resize-none`}
        />
        <p className="mt-1 text-xs text-muted text-right">
          {form.description.length}/2000
        </p>
        {errors.description ? (
          <p className={errorClass} role="alert">{errors.description}</p>
        ) : null}
      </div>

      {/* Business type */}
      <fieldset>
        <legend className={`${labelClass} mb-2`}>
          Business type <span className="text-muted">(optional, select all that apply)</span>
        </legend>
        <div className="flex flex-col gap-2">
          {BUSINESS_TYPES.map(({ value, label, hint }) => {
            const checked = form.businessTypes.includes(value);
            return (
              <label
                key={value}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors ${
                  checked
                    ? "border-accent bg-accent-soft"
                    : "border-border bg-surface hover:border-accent/50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleType(value)}
                  className="mt-0.5 h-4 w-4 accent-accent"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">{label}</span>
                  <span className="block text-xs text-muted">{hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
