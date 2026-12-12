/**
 * Account-boundary safety — the persisted dashboard store selection
 * must be dropped whenever the session token is replaced or cleared,
 * so one vendor's pick can never leak into another account on the
 * same browser.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTIVE_STORE_KEY } from "./active-store";
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from "./token-storage";

const TOKEN_KEY = "loop_neara.access_token";

/** Minimal localStorage stand-in — vitest runs under environment: "node". */
function stubStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    },
  });
  return map;
}

describe("token storage ↔ store selection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("round-trips the token", () => {
    stubStorage();
    setStoredToken("jwt-1");
    expect(getStoredToken()).toBe("jwt-1");
    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });

  it("drops the store selection on logout (clearStoredToken)", () => {
    const map = stubStorage({
      [TOKEN_KEY]: "jwt-1",
      [ACTIVE_STORE_KEY]: "store-b",
    });
    clearStoredToken();
    expect(map.has(ACTIVE_STORE_KEY)).toBe(false);
  });

  it("drops the store selection on login (setStoredToken) — account switch", () => {
    const map = stubStorage({
      [TOKEN_KEY]: "vendor-a-jwt",
      [ACTIVE_STORE_KEY]: "vendor-a-store",
    });
    // Vendor B signs in on the same browser — A's pick must not survive.
    setStoredToken("vendor-b-jwt");
    expect(map.get(TOKEN_KEY)).toBe("vendor-b-jwt");
    expect(map.has(ACTIVE_STORE_KEY)).toBe(false);
  });

  it("is a no-op server-side", () => {
    vi.stubGlobal("window", undefined);
    expect(() => {
      setStoredToken("jwt");
      clearStoredToken();
      getStoredToken();
    }).not.toThrow();
  });
});
