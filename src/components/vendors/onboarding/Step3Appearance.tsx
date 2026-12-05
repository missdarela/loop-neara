"use client";

/**
 * Step 3 — Appearance
 * Store logo and cover image placeholders, plus the editable public
 * Store URL (slug). Media uploads require Cloudinary integration which
 * is out of scope; the step informs the vendor they can add images
 * after the store is created.
 */

import { useEffect, useState } from "react";
import {
  CheckCircle,
  CircleNotch,
  Image as ImageIcon,
  LinkSimple,
  Storefront,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { checkSlugAvailability, type SlugAvailability } from "@/lib/onboarding-api";
import { getStoredToken } from "@/lib/token-storage";
import {
  SLUG_MAX_LENGTH,
  slugifyStoreName,
  validateSlugField,
} from "@/lib/onboarding-slugs";
import type { DraftForm } from "./types";

export function validateStep3(form: DraftForm): Record<string, string> {
  return validateSlugField(form.slug);
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
}

type AvailabilityState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "done"; result: SlugAvailability }
  | { status: "error" };

const labelClass = "block text-sm font-medium text-foreground";
const errorClass = "mt-1 text-xs text-danger";

const AVAILABILITY_DEBOUNCE_MS = 400;

export function Step3Appearance({ form, onChange, errors }: Props) {
  const [availability, setAvailability] = useState<AvailabilityState>({
    status: "idle",
  });

  const slug = form.slug.trim();
  const slugValid = slug.length > 0 && !errors.slug;
  const suggestedSlug = slugifyStoreName(form.storeName);

  // Debounced availability check — fires only for a syntactically valid,
  // non-empty slug. The result is advisory; the backend revalidates on
  // completion.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!slugValid) {
        if (!cancelled) setAvailability({ status: "idle" });
        return;
      }
      const token = getStoredToken();
      if (!token) {
        if (!cancelled) setAvailability({ status: "idle" });
        return;
      }
      setAvailability({ status: "checking" });
      try {
        const result = await checkSlugAvailability(token, slug);
        if (!cancelled) setAvailability({ status: "done", result });
      } catch (e) {
        if (!cancelled) {
          // A 400 means the slug is malformed — surface it as invalid
          // rather than a generic failure.
          if (e instanceof ApiError && e.status === 400) {
            setAvailability({
              status: "done",
              result: { available: false, reason: "invalid" },
            });
          } else {
            setAvailability({ status: "error" });
          }
        }
      }
    }, AVAILABILITY_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug, slugValid]);

  function handleSlugChange(value: string) {
    // Slugs are lowercase-only; strip anything else as the vendor types.
    const cleaned = value.toLowerCase();
    onChange({ slug: cleaned, slugCustomized: true });
  }

  function regenerateSlug() {
    onChange({ slug: suggestedSlug, slugCustomized: false });
  }

  const previewPath = slug || suggestedSlug || "your-store";

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* ── Store URL ─────────────────────────────────────────── */}
      <section aria-labelledby="store-url-heading">
        <h2
          id="store-url-heading"
          className="flex items-center gap-2 text-sm font-semibold text-foreground"
        >
          <LinkSimple size={16} aria-hidden="true" className="text-muted" />
          Store URL
        </h2>
        <p className="mt-1 text-sm text-muted">
          This is your store&apos;s public address — customers will find you at
          this link.
        </p>

        <div className="mt-3">
          <label htmlFor="ob-store-slug" className={labelClass}>
            Store URL <span className="text-accent" aria-hidden="true">*</span>
          </label>
          <div className="mt-1 flex items-stretch overflow-hidden rounded-md border border-border bg-background focus-within:border-accent">
            <span
              aria-hidden="true"
              className="flex items-center border-r border-border bg-surface-muted px-3 text-sm text-muted"
            >
              /stores/
            </span>
            <input
              id="ob-store-slug"
              type="text"
              value={form.slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              maxLength={SLUG_MAX_LENGTH}
              placeholder={suggestedSlug || "your-store"}
              autoComplete="off"
              spellCheck={false}
              className="w-full bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
            />
          </div>
          <p className="mt-1 text-xs text-muted">
            Lowercase letters, numbers and hyphens only · max {SLUG_MAX_LENGTH}{" "}
            characters
            {form.slugCustomized && suggestedSlug && slug !== suggestedSlug && (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={regenerateSlug}
                  className="font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  Use suggested: {suggestedSlug}
                </button>
              </>
            )}
          </p>

          {/* Public URL preview */}
          <p className="mt-2 break-all text-sm text-foreground">
            <span className="text-muted">Your store will live at </span>
            <span className="font-medium">
              {typeof window !== "undefined"
                ? `${window.location.origin}/stores/${previewPath}`
                : `/stores/${previewPath}`}
            </span>
          </p>

          {/* Validation error */}
          {errors.slug && (
            <p className={errorClass} role="alert">
              {errors.slug}
            </p>
          )}

          {/* Availability status */}
          {!errors.slug && slugValid && (
            <AvailabilityStatus state={availability} slug={slug} />
          )}
        </div>
      </section>

      {/* ── Logo ──────────────────────────────────────────────── */}
      <div>
        <p className="block text-sm font-medium text-foreground">Store logo</p>
        <div className="mt-2 flex items-center gap-4">
          {form.logoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={form.logoUrl}
              alt="Store logo"
              className="h-20 w-20 rounded-xl object-cover"
            />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted text-muted">
              <Storefront size={28} weight="duotone" aria-hidden="true" />
            </span>
          )}
          <div>
            <p className="text-sm text-foreground">
              {form.logoUrl ? "Logo saved from a previous session." : "No logo yet."}
            </p>
            <p className="mt-1 text-xs text-muted">
              Logo upload will be available from your store dashboard after setup.
            </p>
          </div>
        </div>
      </div>

      {/* ── Cover ─────────────────────────────────────────────── */}
      <div>
        <p className="block text-sm font-medium text-foreground">Cover image</p>
        <div className="mt-2">
          {form.coverUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={form.coverUrl}
              alt="Store cover"
              className="h-32 w-full rounded-xl object-cover"
            />
          ) : (
            <span className="flex h-32 w-full items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted text-muted">
              <ImageIcon size={28} weight="duotone" aria-hidden="true" />
            </span>
          )}
          <p className="mt-2 text-xs text-muted">
            Cover upload will be available from your store dashboard after setup.
          </p>
        </div>
      </div>

      {/* Informational note */}
      <div className="rounded-lg border border-border bg-surface px-4 py-3">
        <p className="text-sm text-muted">
          You can skip the images and add your logo and cover image from your
          store settings after completing setup. A store without images still
          appears in search results.
        </p>
      </div>
    </div>
  );
}

function AvailabilityStatus({
  state,
  slug,
}: {
  state: AvailabilityState;
  slug: string;
}) {
  if (state.status === "idle") return null;

  if (state.status === "checking") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted" role="status">
        <CircleNotch size={14} className="animate-spin" aria-hidden="true" />
        Checking availability…
      </p>
    );
  }

  if (state.status === "error") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted" role="status">
        <WarningCircle size={14} aria-hidden="true" />
        Couldn&apos;t check availability — we&apos;ll verify it when you launch.
      </p>
    );
  }

  const { result } = state;
  if (result.available) {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-green-600" role="status">
        <CheckCircle size={14} weight="fill" aria-hidden="true" />
        <span className="font-medium">{slug}</span> is available.
      </p>
    );
  }
  if (result.reason === "invalid") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-danger" role="alert">
        <XCircle size={14} weight="fill" aria-hidden="true" />
        This URL isn&apos;t valid — use lowercase letters, numbers and hyphens.
      </p>
    );
  }
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs text-danger" role="alert">
      <XCircle size={14} weight="fill" aria-hidden="true" />
      <span className="font-medium">{slug}</span> is already taken — try another.
    </p>
  );
}
