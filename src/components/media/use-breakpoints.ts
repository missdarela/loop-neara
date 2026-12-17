"use client";

/**
 * Named responsive-breakpoint hooks built on the existing matchMedia
 * subscription (useMediaQuery). SSR/hydration consistent: hooks return
 * their `ssrValue` on the server and first client render, then correct
 * after hydration — same contract as useMediaQuery.
 *
 * Only the active layout's tree should mount consumers, so breakpoint
 * crossings intentionally remount the subtree (existing feed behaviour).
 */

import { useMediaQuery } from "./use-media-query";

/** FYND layout breakpoints (design spec §4.6). */
export const BREAKPOINTS = {
  /** Mobile → tablet: existing snap feed below, grid at/above. */
  md: 768,
  /** Desktop shell (nav rail + theatre) appears. */
  lg: 1024,
  /** Wide panel (discovery column) appears. */
  xl: 1280,
} as const;

/** Generic min-width hook — `(min-width: Npx)`. */
export function useMinWidth(px: number, ssrValue = false): boolean {
  return useMediaQuery(`(min-width: ${px}px)`, ssrValue);
}

/** ≥768 px — the existing desktop/grid breakpoint used by the feed. */
export function useIsDesktop(ssrValue = false): boolean {
  return useMinWidth(BREAKPOINTS.md, ssrValue);
}

/** ≥1024 px — desktop shell with navigation rail. */
export function useIsDesktopShell(ssrValue = false): boolean {
  return useMinWidth(BREAKPOINTS.lg, ssrValue);
}

/** ≥1280 px — wide layout with the right discovery panel. */
export function useIsWidePanel(ssrValue = false): boolean {
  return useMinWidth(BREAKPOINTS.xl, ssrValue);
}
