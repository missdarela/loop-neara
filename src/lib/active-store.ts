import { ApiError } from "./api";

/**
 * The vendor dashboard's selected store is persisted under this key so
 * surfaces outside VendorDashboardProvider — notably the listing wizard
 * at /listings/new — can attach new drafts to the store the vendor is
 * actually managing, not just their first ACTIVE store.
 */
export const ACTIVE_STORE_KEY = "fynd.dashboard.activeStoreId";

/**
 * The store id currently selected in the vendor dashboard, or null when
 * none has been stored (e.g. the wizard is opened before the dashboard,
 * or in SSR). Callers should treat null as "let the backend pick the
 * vendor's default ACTIVE store" — matching the dashboard's own
 * first-store fallback.
 */
export function getActiveStoreId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_STORE_KEY);
}

/**
 * Maps a draft-creation failure caused by a stale persisted selection
 * (the backend 404s when the stored store is gone or no longer owned)
 * to an actionable message. Returns null for unrelated failures so the
 * caller can surface the original error.
 *
 * Note the selection is NOT cleared here — an invalid explicit pick
 * must never silently fall back to the default store. The vendor clears
 * it by choosing another store in the dashboard (which also normalises
 * the key on load).
 */
export function toStoreSelectionError(error: unknown): Error | null {
  if (error instanceof ApiError && error.status === 404) {
    return new Error(
      "The selected store is no longer available — open the dashboard and choose a different store.",
    );
  }
  return null;
}
