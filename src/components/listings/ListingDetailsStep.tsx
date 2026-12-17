"use client";

/**
 * Create Listing — Screen 4: "Tell buyers about it"
 *
 * Collects the two text fields buyers see first: the listing title and
 * its description. Values live in the shared wizard draft (context) on
 * every keystroke, so navigating back and forward preserves them.
 *
 * UI limits are stricter than the API (title ≤100 here, ≤200 on the
 * backend) — the stricter client rule is intentional product design.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 5;

const TITLE_MAX = 100;
const DESCRIPTION_MAX = 1000;

const TITLE_PLACEHOLDER = "e.g. Ankara Two-Piece Outfit, Size M";
const DESCRIPTION_PLACEHOLDER =
  "Tell buyers what makes this special, its key features, condition, size, materials, or anything else they should know.";

const labelClass = "block text-sm font-semibold text-foreground";
const baseInputClass =
  "w-full rounded-xl border bg-surface px-4 py-3 text-base text-foreground placeholder:text-muted transition-colors focus:outline-none";
const okBorder =
  "border-border focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const errorBorder = "border-danger focus:border-danger";
const counterClass = "mt-1.5 text-right text-xs tabular-nums text-muted";
const errorClass = "mt-1.5 text-xs font-medium text-danger";

export function ListingDetailsStep() {
  const router = useRouter();
  const { draft, setDetails } = useCreateListing();

  // Errors surface on blur or after a submit attempt — not while typing.
  const [touched, setTouched] = useState({ title: false, description: false });

  const title = draft.title;
  const description = draft.description;

  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();

  const titleError =
    touched.title && trimmedTitle.length === 0
      ? "Give your listing a title."
      : null;
  const descriptionError =
    touched.description && trimmedDescription.length === 0
      ? "Add a short description for buyers."
      : null;

  const isValid = trimmedTitle.length > 0 && trimmedDescription.length > 0;

  function handleNext() {
    setTouched({ title: true, description: true });
    if (!isValid) return;
    router.push("/listings/new/price");
  }

  return (
    <ListingWizardShell
      step={STEP}
      title="Tell buyers about it"
      subtitle="Give buyers the details they need to know."
      backHref={draft.mediaMode === "IMAGE" ? "/listings/new/images" : "/listings/new/video"}
      onNext={handleNext}
      nextDisabled={!isValid}
      nextDisabledHint="Add a title and description to continue."
    >
      <form
        className="mt-8 flex flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          handleNext();
        }}
      >
        {/* Title */}
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor="listing-title" className={labelClass}>
              Title
            </label>
            <span className={counterClass} aria-hidden="true">
              {title.length}/{TITLE_MAX}
            </span>
          </div>
          <input
            id="listing-title"
            type="text"
            autoComplete="off"
            required
            maxLength={TITLE_MAX}
            value={title}
            placeholder={TITLE_PLACEHOLDER}
            aria-invalid={titleError !== null}
            aria-describedby={titleError ? "listing-title-error" : undefined}
            onChange={(event) =>
              setDetails(event.target.value, description)
            }
            onBlur={() => setTouched((t) => ({ ...t, title: true }))}
            className={`${baseInputClass} mt-2 ${
              titleError ? errorBorder : okBorder
            }`}
          />
          {titleError ? (
            <p id="listing-title-error" role="alert" className={errorClass}>
              {titleError}
            </p>
          ) : null}
        </div>

        {/* Description */}
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor="listing-description" className={labelClass}>
              Description
            </label>
            <span className={counterClass} aria-hidden="true">
              {description.length}/{DESCRIPTION_MAX}
            </span>
          </div>
          <textarea
            id="listing-description"
            required
            maxLength={DESCRIPTION_MAX}
            rows={7}
            value={description}
            placeholder={DESCRIPTION_PLACEHOLDER}
            aria-invalid={descriptionError !== null}
            aria-describedby={
              descriptionError ? "listing-description-error" : undefined
            }
            onChange={(event) =>
              setDetails(title, event.target.value)
            }
            onBlur={() => setTouched((t) => ({ ...t, description: true }))}
            className={`${baseInputClass} mt-2 resize-y leading-relaxed ${
              descriptionError ? errorBorder : okBorder
            }`}
          />
          {descriptionError ? (
            <p
              id="listing-description-error"
              role="alert"
              className={errorClass}
            >
              {descriptionError}
            </p>
          ) : null}
        </div>

        {/* Keeps Enter-key submission working inside the form while the
            visible CTA lives in the wizard shell's sticky footer. */}
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1}>
          Next
        </button>
      </form>
    </ListingWizardShell>
  );
}
