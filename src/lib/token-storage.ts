/**
 * Access-token persistence.
 *
 * The JWT returned by POST /api/auth/register and POST /api/auth/login is
 * stored in localStorage so the session survives page refreshes and browser
 * restarts. Only the token string is persisted — never credentials.
 *
 * NOTE: localStorage is readable by any JS on the origin, so XSS would expose
 * the token. If stronger guarantees are needed later, move to httpOnly
 * cookies (requires backend support for cookie-based auth).
 */

import { ACTIVE_STORE_KEY } from "./active-store";

const TOKEN_KEY = "loop_neara.access_token";

const isBrowser = () => typeof window !== "undefined";

/**
 * Store selections belong to an account — drop them at every auth
 * boundary so one vendor's pick can't leak into another account on the
 * same browser. The dashboard re-persists a valid id on its next load.
 */
function clearActiveStoreSelection(): void {
  window.localStorage.removeItem(ACTIVE_STORE_KEY);
}

export function getStoredToken(): string | null {
  if (!isBrowser()) return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(TOKEN_KEY, token);
  clearActiveStoreSelection();
}

export function clearStoredToken(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(TOKEN_KEY);
  clearActiveStoreSelection();
}
