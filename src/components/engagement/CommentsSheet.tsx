"use client";

/**
 * Instagram-style comments — bottom sheet on mobile, centred dialog on
 * desktop. Thin chrome wrapper around the shared CommentsBody (Phase
 * 1B): the desktop Window Shop panel renders the same body inline, so
 * there is exactly one comments implementation.
 */

import { X } from "@phosphor-icons/react";
import { CommentsBody } from "./CommentsBody";
import type { EngagementTargetType } from "@/lib/engagement-api";

export function CommentsSheet({
  targetType,
  targetId,
  open,
  onClose,
  onCountChange,
}: {
  targetType: EngagementTargetType;
  targetId: string;
  open: boolean;
  onClose: () => void;
  /** Fired after creates/deletes so the card's comment count stays true. */
  onCountChange?: (count: number) => void;
}) {
  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Comments"
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-2xl border-t border-border bg-surface shadow-2xl md:inset-0 md:m-auto md:h-[70vh] md:max-w-lg md:rounded-2xl md:border"
      >
        {/* Header */}
        <div className="relative flex items-center justify-center border-b border-border px-4 py-3">
          <div className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 rounded-full bg-border md:hidden" />
          <h2 className="text-sm font-semibold">Comments</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="absolute right-3 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-foreground"
          >
            <X size={18} weight="bold" />
          </button>
        </div>

        <CommentsBody
          targetType={targetType}
          targetId={targetId}
          onCountChange={onCountChange}
        />
      </div>
    </>
  );
}
