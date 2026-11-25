"use client";

/**
 * Step 3 — Appearance
 * Store logo and cover image. Media uploads require Cloudinary integration
 * which is out of scope for this phase. The step informs the vendor they
 * can add images after the store is created and shows any already-persisted
 * URLs from a resumed draft.
 */

import { Image as ImageIcon, Storefront } from "@phosphor-icons/react";
import type { DraftForm } from "./types";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function validateStep3(_: DraftForm): Record<string, string> {
  return {};
}

interface Props {
  form: DraftForm;
  errors: Record<string, string>;
}

export function Step3Appearance({ form }: Props) {
  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* Logo preview / placeholder */}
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

      {/* Cover preview / placeholder */}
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
          You can skip this step and add your logo and cover image from your
          store settings after completing setup. A store without images still
          appears in search results.
        </p>
      </div>
    </div>
  );
}
