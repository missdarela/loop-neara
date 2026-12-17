"use client";

/**
 * matchMedia-backed media query hook for responsive mounting decisions.
 * SSR/hydration consistent: the server snapshot is `ssrValue` (default
 * false) and the client re-reads matchMedia immediately after hydration.
 */

import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string, ssrValue = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => ssrValue,
  );
}
