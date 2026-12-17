/**
 * Pure playback helpers — kept DOM/React-free so vitest (node env) can
 * cover the coordinator selection rule and the preload policy directly.
 */

export const VIDEO_VISIBLE_THRESHOLD = 0.6;
export const PRELOAD_ROOT_MARGIN = "400px";

export type VideoPreload = "none" | "metadata" | "auto";

/**
 * Effective preload for a <video>: data-saving users and anything not
 * yet near the viewport get "none" (the poster still renders; the
 * browser fetches nothing until play()).
 */
export function resolvePreload(opts: {
  dataSaving: boolean;
  nearViewport: boolean;
  requested?: VideoPreload;
}): VideoPreload {
  if (opts.dataSaving || !opts.nearViewport) return "none";
  return opts.requested ?? "metadata";
}

export interface VisibilityCandidate {
  id: string;
  visible: boolean;
  /** Monotonic sequence — the most recently intersected player wins. */
  seq: number;
}

/**
 * The single active feed player: the visible candidate with the highest
 * sequence number (i.e. the one that most recently entered the viewport).
 * Returns null when nothing eligible is visible.
 */
export function pickActiveId(
  players: Iterable<VisibilityCandidate>,
): string | null {
  let best: string | null = null;
  let bestSeq = -1;
  for (const p of players) {
    if (p.visible && p.seq > bestSeq) {
      best = p.id;
      bestSeq = p.seq;
    }
  }
  return best;
}
