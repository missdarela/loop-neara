/**
 * Pure helpers for the vendor onboarding Store URL (slug) field.
 *
 * Mirrors the backend rules in vendors.service.ts / onboarding-draft.dto.ts:
 *   pattern  ^[a-z0-9]+(?:-[a-z0-9]+)*$
 *   max length 70
 */

export const SLUG_MAX_LENGTH = 70;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Generate a URL-friendly slug from a store name.
 * Lowercases, strips diacritics, collapses unsupported characters into
 * single hyphens and trims leading/trailing hyphens. Capped at the
 * backend's 70-character limit (trailing hyphen re-trimmed after slice).
 */
export function slugifyStoreName(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
  return base;
}

export type SlugValidation =
  | { ok: true }
  | { ok: false; message: string };

/** Validate a manually entered slug against the backend rules. */
export function validateSlug(slug: string): SlugValidation {
  const trimmed = slug.trim();
  if (!trimmed) {
    return { ok: false, message: "Enter a store URL." };
  }
  if (trimmed.length > SLUG_MAX_LENGTH) {
    return {
      ok: false,
      message: `Store URL must be ${SLUG_MAX_LENGTH} characters or fewer.`,
    };
  }
  if (!SLUG_PATTERN.test(trimmed)) {
    return {
      ok: false,
      message:
        "Use lowercase letters, numbers and hyphens only — no spaces, leading/trailing or repeated hyphens.",
    };
  }
  return { ok: true };
}

/** Step 3 validation — slug is optional (backend auto-generates) but must be valid when set. */
export function validateSlugField(slug: string): Record<string, string> {
  const trimmed = slug.trim();
  if (!trimmed) return {};
  const result = validateSlug(trimmed);
  return result.ok ? {} : { slug: result.message };
}
