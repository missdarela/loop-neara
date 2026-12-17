/**
 * Window Shop feed tab identifiers — single source of truth shared by the
 * feed component, the `?tab=` URL parser and navigation surfaces (rail,
 * menus). Unknown values must fall back to the default tab, never render.
 */

export const FEED_TAB_IDS = [
  "foryou",
  "nearby",
  "following",
  "products",
  "services",
  "stores",
] as const;

export type FeedTab = (typeof FEED_TAB_IDS)[number];

/** Sort modes shared by the unified and listing-only feed queries. */
export type FeedSort =
  | "recommended"
  | "newest"
  | "nearest"
  | "price_asc"
  | "price_desc";

const TAB_SET = new Set<string>(FEED_TAB_IDS);

/**
 * Parse a `?tab=` search-param value into a FeedTab. Accepts the single
 * string form Next.js produces for `?tab=x`; arrays and unknown values
 * return null so callers fall back to the default tab.
 */
export function parseFeedTab(
  value: string | string[] | null | undefined,
): FeedTab | null {
  if (typeof value !== "string" || !TAB_SET.has(value)) return null;
  return value as FeedTab;
}
