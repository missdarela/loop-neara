"use client";

/**
 * Viewport-aware stage sizing for the desktop Window Shop theatre.
 * Wraps computeStageSize() in a useSyncExternalStore subscription so
 * the stage tracks window resizes without per-render object churn —
 * the snapshot is cached per (height, width, chrome, reserved) tuple.
 *
 * Server snapshot is null: consumers must treat null as "not measured
 * yet / below minimum" and fall back to the grid layout.
 */

import { useSyncExternalStore } from "react";
import {
  computeStageSize,
  DEFAULT_CHROME_HEIGHT_PX,
  type StageSize,
} from "@/lib/stage-size";

let cached: {
  height: number;
  width: number;
  chrome: number;
  reserved: number;
  result: StageSize | null;
} | null = null;

function getSnapshot(
  chromeHeight: number,
  reservedWidth: number,
): StageSize | null {
  const height = window.innerHeight;
  const width = window.innerWidth;
  if (
    !cached ||
    cached.height !== height ||
    cached.width !== width ||
    cached.chrome !== chromeHeight ||
    cached.reserved !== reservedWidth
  ) {
    cached = {
      height,
      width,
      chrome: chromeHeight,
      reserved: reservedWidth,
      result: computeStageSize(
        height,
        chromeHeight,
        reservedWidth > 0 ? width - reservedWidth : undefined,
      ),
    };
  }
  return cached.result;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

/**
 * @param chromeHeight persistent UI height subtracted from the viewport
 *                     (top bar + filter row + banner allowance). Defaults
 *                     to the spec's conservative 120px.
 * @param reservedWidth horizontal pixels claimed outside the stage's
 *                      centre column (nav rail + discovery panel +
 *                      gutters); the stage is clamped inside the rest.
 * @returns stage pixel size, or null when the stage would be too
 *          narrow — the caller should render the grid fallback instead.
 */
export function useStageSize(
  chromeHeight: number = DEFAULT_CHROME_HEIGHT_PX,
  reservedWidth: number = 0,
): StageSize | null {
  return useSyncExternalStore(
    subscribe,
    () => getSnapshot(chromeHeight, reservedWidth),
    () => null,
  );
}
