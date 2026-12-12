"use client";

/**
 * Step 4 — Location
 * All fields are optional. locationVisibility controls how much of the
 * address is shown publicly: EXACT = full address, GENERAL = city +
 * neighbourhood only, HIDDEN = no location shown.
 */

import type { DraftForm, LocationVisibility } from "./types";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-sm font-medium text-foreground";

const VISIBILITY_OPTIONS: {
  value: LocationVisibility;
  label: string;
  hint: string;
}[] = [
  {
    value: "EXACT",
    label: "Full address",
    hint: "Show exact street address and postcode publicly.",
  },
  {
    value: "GENERAL",
    label: "City & neighbourhood",
    hint: "Show only city and neighbourhood, with no street or postcode.",
  },
  {
    value: "HIDDEN",
    label: "Hidden",
    hint: "Do not show any location details publicly.",
  },
];

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function validateStep4(_: DraftForm): Record<string, string> {
  return {};
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
}

type LocationKey = keyof DraftForm["location"];

export function Step4Location({ form, onChange }: Props) {
  function setLoc(key: LocationKey, value: string) {
    onChange({ location: { ...form.location, [key]: value } });
  }

  return (
    <div className="mt-6 flex flex-col gap-5">
      <p className="text-sm text-muted">
        All location fields are optional. Add as much or as little as you like.
      </p>

      {/* Address */}
      <div>
        <label htmlFor="ob-address" className={labelClass}>
          Street address <span className="text-muted">(optional)</span>
        </label>
        <input
          id="ob-address"
          type="text"
          value={form.location.addressLine}
          onChange={(e) => setLoc("addressLine", e.target.value)}
          maxLength={200}
          placeholder="12 Example Street"
          autoComplete="street-address"
          className={`${inputClass} mt-1`}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="ob-city" className={labelClass}>
            City
          </label>
          <input
            id="ob-city"
            type="text"
            value={form.location.city}
            onChange={(e) => setLoc("city", e.target.value)}
            maxLength={100}
            placeholder="Lagos"
            autoComplete="address-level2"
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor="ob-neighbourhood" className={labelClass}>
            Neighbourhood
          </label>
          <input
            id="ob-neighbourhood"
            type="text"
            value={form.location.neighbourhood}
            onChange={(e) => setLoc("neighbourhood", e.target.value)}
            maxLength={100}
            placeholder="Ikeja"
            className={`${inputClass} mt-1`}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="ob-state" className={labelClass}>
            State / region
          </label>
          <input
            id="ob-state"
            type="text"
            value={form.location.state}
            onChange={(e) => setLoc("state", e.target.value)}
            maxLength={100}
            placeholder="Lagos"
            autoComplete="address-level1"
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor="ob-country" className={labelClass}>
            Country
          </label>
          <input
            id="ob-country"
            type="text"
            value={form.location.country}
            onChange={(e) => setLoc("country", e.target.value)}
            maxLength={100}
            placeholder="Nigeria"
            autoComplete="country-name"
            className={`${inputClass} mt-1`}
          />
        </div>
      </div>

      <div>
        <label htmlFor="ob-postcode" className={labelClass}>
          Postal code <span className="text-muted">(optional)</span>
        </label>
        <input
          id="ob-postcode"
          type="text"
          value={form.location.postalCode}
          onChange={(e) => setLoc("postalCode", e.target.value)}
          maxLength={20}
          placeholder="100001"
          autoComplete="postal-code"
          className={`${inputClass} mt-1`}
        />
      </div>

      {/* Visibility */}
      <fieldset>
        <legend className={`${labelClass} mb-2`}>
          Location privacy
        </legend>
        <div className="flex flex-col gap-2">
          {VISIBILITY_OPTIONS.map(({ value, label, hint }) => {
            const checked = form.locationVisibility === value;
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
                  type="radio"
                  name="locationVisibility"
                  value={value}
                  checked={checked}
                  onChange={() => onChange({ locationVisibility: value })}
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
