"use client";

/**
 * User media preferences — prefers-reduced-motion and data-saving.
 * Both disable automatic playback; data-saving additionally pins
 * preload to "none". Read via useSyncExternalStore so SSR/hydration
 * is consistent (server snapshot = permissive defaults; the client
 * re-reads immediately after hydration).
 */

import { useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeMediaQuery(query: string, onChange: () => void) {
  const mql = window.matchMedia(query);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => subscribeMediaQuery(REDUCED_MOTION_QUERY, onChange),
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

function getConnection(): NetworkInformationLike | undefined {
  return (
    navigator as Navigator & { connection?: NetworkInformationLike }
  ).connection;
}

function readDataSaving(): boolean {
  const conn = getConnection();
  if (!conn) return false;
  return (
    conn.saveData === true ||
    conn.effectiveType === "slow-2g" ||
    conn.effectiveType === "2g"
  );
}

export function useDataSaving(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const conn = getConnection();
      if (!conn?.addEventListener) return () => {};
      conn.addEventListener("change", onChange);
      return () => conn.removeEventListener?.("change", onChange);
    },
    readDataSaving,
    () => false,
  );
}

export function usePlaybackPrefs() {
  const reducedMotion = usePrefersReducedMotion();
  const dataSaving = useDataSaving();
  return {
    reducedMotion,
    dataSaving,
    /** Automatic playback is allowed only when neither preference is set. */
    autoplayAllowed: !reducedMotion && !dataSaving,
  };
}
