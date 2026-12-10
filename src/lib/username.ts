/**
 * Global account username rules — one username per account shared across
 * Shopper, Creator and Vendor identities. Mirrors
 * backend/src/common/username.ts — keep in sync.
 *
 * These rules gate NEW usernames only (registration, username setup,
 * profile edit). Legacy usernames that predate them (e.g. >20 chars
 * migrated from CreatorProfile) remain valid stored values.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

/** lowercase letters, digits, underscores — 3–20 chars. */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export const USERNAME_RULE_MESSAGE =
  "3–20 characters: lowercase letters, numbers and underscores.";

/** Normalize a raw username input for storage/lookup: trim + lowercase. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}
