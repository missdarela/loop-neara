"use client";

/**
 * Vendor dashboard state — loads the caller's Vendor profile (all stores)
 * and their listings once, then shares them with every /dashboard page.
 * The "active store" is a UI selection persisted in localStorage; it is
 * NOT a backend concept — every mutation still targets an explicit
 * storeId and ownership is enforced server-side.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError } from "@/lib/api";
import { getMyListings, type VendorListing } from "@/lib/listings-api";
import { getStoredToken } from "@/lib/token-storage";
import {
  getMyVendor,
  type StoreProfile,
  type VendorProfile,
} from "@/lib/vendors";

const ACTIVE_STORE_KEY = "fynd.dashboard.activeStoreId";

interface DashboardContextValue {
  vendor: VendorProfile | null;
  stores: StoreProfile[];
  /** Currently selected store — falls back to the first store. */
  activeStore: StoreProfile | null;
  activeStoreId: string | null;
  setActiveStoreId: (id: string) => void;
  listings: VendorListing[] | null;
  loading: boolean;
  error: string | null;
  /** Re-fetch vendor + listings (after mutations). */
  refresh: () => Promise<void>;
  /** Replace the cached vendor profile after a store mutation. */
  patchStore: (store: StoreProfile) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

function readStoredStoreId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_STORE_KEY);
}

export function VendorDashboardProvider({ children }: { children: ReactNode }) {
  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [listings, setListings] = useState<VendorListing[] | null>(null);
  const [activeStoreId, setActiveStoreIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setActiveStoreId = useCallback((id: string) => {
    setActiveStoreIdState(id);
    window.localStorage.setItem(ACTIVE_STORE_KEY, id);
  }, []);

  const refresh = useCallback(async () => {
    const token = getStoredToken();
    if (!token) return;
    try {
      const [v, l] = await Promise.all([getMyVendor(token), getMyListings()]);
      setVendor(v);
      setListings(l);
      setError(null);

      // Keep the active store valid: stored id → first store → null.
      setActiveStoreIdState((current) => {
        const valid =
          current && v.stores.some((s) => s.id === current)
            ? current
            : (v.stores[0]?.id ?? null);
        if (valid) window.localStorage.setItem(ACTIVE_STORE_KEY, valid);
        return valid;
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError("vendor-not-found");
      } else {
        setError("Couldn't load your dashboard. Check your connection.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Restore the persisted selection + kick off the fetch — deferred so
    // state updates don't run synchronously inside the effect.
    const timer = window.setTimeout(() => {
      const stored = readStoredStoreId();
      if (stored) setActiveStoreIdState(stored);
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const stores = useMemo(() => vendor?.stores ?? [], [vendor]);
  const activeStore = useMemo(
    () => stores.find((s) => s.id === activeStoreId) ?? stores[0] ?? null,
    [stores, activeStoreId],
  );

  const patchStore = useCallback((store: StoreProfile) => {
    setVendor((v) =>
      v
        ? {
            ...v,
            stores: v.stores.map((s) => (s.id === store.id ? store : s)),
            store: v.stores[0]?.id === store.id ? store : v.store,
          }
        : v,
    );
  }, []);

  const value = useMemo<DashboardContextValue>(
    () => ({
      vendor,
      stores,
      activeStore,
      activeStoreId: activeStore?.id ?? null,
      setActiveStoreId,
      listings,
      loading,
      error,
      refresh,
      patchStore,
    }),
    [
      vendor,
      stores,
      activeStore,
      setActiveStoreId,
      listings,
      loading,
      error,
      refresh,
      patchStore,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useVendorDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) {
    throw new Error(
      "useVendorDashboard must be used inside <VendorDashboardProvider>",
    );
  }
  return ctx;
}
