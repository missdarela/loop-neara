"use client";

/**
 * Desktop Window Shop video theatre (Phase 1A) — renders exactly one
 * feed item at a time inside a fluid 9:16 stage.
 *
 * - Stage size comes from computeStageSize() via the parent's
 *   useStageSize hook; null size means the parent renders the grid
 *   fallback instead — the theatre never mounts undersized.
 * - Navigation: edge chevrons, Arrow keys (all four) and wheel/trackpad
 *   scroll. The feed owns the index; this component is stateless.
 * - Exactly one card mounts at a time, so PlaybackCoordinator trivially
 *   keeps a single player active — no duplicate videos per item.
 * - Mute is controlled by the parent so it survives item changes.
 */

import { useCallback, useEffect, useRef } from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { UnifiedFeedItem } from "@/lib/creators-api";
import type { StageSize } from "@/lib/stage-size";
import type { ReactionType } from "@/lib/engagement-api";
import { itemKey } from "@/lib/unified-feed";
import { FeedCard } from "./FeedCard";
import { CreatorFeedCard } from "./CreatorFeedCard";

export interface TheatreViewerState {
  reaction: ReactionType | null;
  saved: boolean;
}

export interface VideoTheatreProps {
  items: UnifiedFeedItem[];
  /** Current item index (already clamped by the parent). */
  index: number;
  /** Whether another cursor page exists beyond the loaded items. */
  hasMore: boolean;
  loadingMore: boolean;
  onNavigate: (delta: 1 | -1) => void;
  viewerState: Record<string, TheatreViewerState | undefined>;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  stageSize: StageSize;
  /** Persistent chrome height used to fit the theatre to the viewport. */
  chromeHeight: number;
}

const WHEEL_LOCK_MS = 280;

export function VideoTheatre({
  items,
  index,
  hasMore,
  loadingMore,
  onNavigate,
  viewerState,
  muted,
  onMutedChange,
  stageSize,
  chromeHeight,
}: VideoTheatreProps) {
  const item = items[index];
  const wheelLockRef = useRef(0);

  // Keyboard navigation — window-level so it works without focusing the
  // stage. Skips editable targets and anything inside an open dialog,
  // menu or listbox (comments sheet, picker) to avoid hijacking their
  // arrow-key behaviour.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"], [role="listbox"]',
        )
      ) {
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        onNavigate(-1);
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        onNavigate(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNavigate]);

  const onWheel = useCallback(
    (e: React.WheelEvent) => {
      const now = Date.now();
      if (now - wheelLockRef.current < WHEEL_LOCK_MS) return;
      wheelLockRef.current = now;
      onNavigate(e.deltaY > 0 ? 1 : -1);
    },
    [onNavigate],
  );

  if (!item) return null;

  const viewer = viewerState[item.id] ?? null;
  const canPrev = index > 0;
  const canNext = index < items.length - 1 || hasMore;

  return (
    <div
      className="flex w-full items-center justify-center overflow-hidden"
      style={{ height: `calc(100dvh - ${chromeHeight}px)` }}
      onWheel={onWheel}
    >
      <div
        className="group relative"
        style={{ width: stageSize.width, height: stageSize.height }}
      >
        {/* Stage frame — 9:16 card, letterboxed by the flex centre. */}
        <div className="h-full w-full overflow-hidden rounded-2xl border border-border bg-black">
          {item.kind === "listing" ? (
            <FeedCard
              key={itemKey(item)}
              card={item.card}
              viewer={viewer}
              muted={muted}
              onMutedChange={onMutedChange}
            />
          ) : (
            <CreatorFeedCard
              key={itemKey(item)}
              post={item.post}
              viewer={viewer}
              muted={muted}
              onMutedChange={onMutedChange}
            />
          )}
        </div>

        {/* Item counter — announced politely to screen readers. */}
        <p
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur"
        >
          Item {index + 1} of {items.length}
          {hasMore ? "+" : ""}
          {loadingMore ? " · loading…" : ""}
        </p>

        {/* Prev / next chevrons — hover-reveal, always visible on focus. */}
        <button
          type="button"
          onClick={() => onNavigate(-1)}
          disabled={!canPrev}
          aria-label="Previous item"
          className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/60 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-hover:opacity-100 disabled:opacity-0"
        >
          <CaretLeft size={20} weight="bold" />
        </button>
        <button
          type="button"
          onClick={() => onNavigate(1)}
          disabled={!canNext}
          aria-label="Next item"
          className="absolute right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/60 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-hover:opacity-100 disabled:opacity-0"
        >
          <CaretRight size={20} weight="bold" />
        </button>
      </div>
    </div>
  );
}
