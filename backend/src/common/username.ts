/**
 * Global account username rules — one username per account shared across
 * Shopper, Creator and Vendor identities. Enforced on NEW usernames at
 * every write boundary (registration, profile edit, availability check).
 *
 * Legacy usernames that predate these rules (e.g. >20 chars migrated from
 * CreatorProfile) remain valid stored values — the pattern only gates new
 * writes, never what already exists in the database.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

/** lowercase letters, digits, underscores — 3–20 chars. */
export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export const USERNAME_RULE_MESSAGE =
  'username must be 3-20 characters of lowercase letters, numbers and underscores';

/** Normalize a raw username input for storage/lookup: trim + lowercase. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}
