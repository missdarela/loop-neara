"use client";

/**
 * The engagement controls as one bar — reaction, comments, save,
 * share — used inside feed cards and on detail pages. Owns the
 * CommentsSheet; comment-count changes propagate back into the
 * item state so the card badge stays truthful.
 */

import { useState } from "react";
import { ChatCircle } from "@phosphor-icons/react";
import { ReactionButton } from "./ReactionButton";
import { SaveButton } from "./SaveButton";
import { ShareButton } from "./ShareButton";
import { CommentsSheet } from "./CommentsSheet";
import { useEngagementItem } from "./use-engagement-item";
import type {
  EngagementTargetType,
  ReactionType,
} from "@/lib/engagement-api";

export function EngagementBar({
  targetType,
  targetId,
  shareUrl,
  shareTitle,
  initialTotal,
  initialCommentCount,
  viewer,
  variant = "row",
}: {
  targetType: EngagementTargetType;
  targetId: string;
  shareUrl: string;
  shareTitle: string;
  initialTotal: number;
  initialCommentCount: number;
  /** Batched viewer state from /engagement/state; undefined = lazy fetch. */
  viewer?: { reaction: ReactionType | null; saved: boolean } | null;
  variant?: "row" | "rail";
}) {
  const [commentsOpen, setCommentsOpen] = useState(false);
  const { state, applySummary, setSaved, setCommentCount } = useEngagementItem(
    targetType,
    targetId,
    { total: initialTotal, commentCount: initialCommentCount },
    viewer,
  );

  return (
    <div
      className={
        variant === "rail"
          ? "flex flex-col items-center gap-5"
          : "flex items-center gap-5"
      }
    >
      <ReactionButton
        targetType={targetType}
        targetId={targetId}
        reaction={state.reaction}
        total={state.total}
        onApplied={applySummary}
        variant={variant}
      />
      <button
        type="button"
        aria-label={`Comments — ${state.commentCount}`}
        onClick={() => setCommentsOpen(true)}
        className={`flex flex-col items-center gap-1 transition-opacity hover:opacity-80 ${
          variant === "rail" ? "text-white" : "text-foreground"
        }`}
      >
        <ChatCircle size={26} />
        <span className="text-[11px] font-medium tabular-nums">
          {state.commentCount > 0 ? state.commentCount : "Comment"}
        </span>
      </button>
      <SaveButton
        targetType={targetType}
        targetId={targetId}
        saved={state.saved}
        onChange={setSaved}
        variant={variant}
      />
      <ShareButton url={shareUrl} title={shareTitle} variant={variant} />

      <CommentsSheet
        targetType={targetType}
        targetId={targetId}
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCountChange={setCommentCount}
      />
    </div>
  );
}
