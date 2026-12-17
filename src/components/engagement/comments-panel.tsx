"use client";

/**
 * Discovery-panel comments bridge (Phase 1B).
 *
 * On ≥xl desktop the Window Shop right panel hosts comments inline, so
 * the video rail's comment button must select the panel's Comments tab
 * instead of opening CommentsSheet — one shared tab state in
 * WindowShopFeed, no second comments surface.
 *
 * The context also carries a comment-count handler registry: the
 * EngagementBar inside the theatre card owns the badge count, while the
 * CommentsBody lives in the panel. Panel comment mutations emit through
 * `emitCount` so the rail badge stays truthful.
 *
 * Outside the shell (mobile, tablet, browse tabs, detail pages) there
 * is no provider — `available` is false and every consumer keeps the
 * existing sheet behaviour.
 */

import { createContext, useContext } from "react";
import type { EngagementTargetType } from "@/lib/engagement-api";

export interface CommentsPanelValue {
  /** True only when the desktop panel can host comments right now. */
  available: boolean;
  /** Rail comment button → select the panel's Comments tab. */
  openComments: (targetType: EngagementTargetType, targetId: string) => void;
  /** EngagementBar registers its count setter; returns unregister. */
  registerCountHandler: (
    key: string,
    fn: (count: number) => void,
  ) => () => void;
  /** Panel CommentsBody reports a new count for `key`. */
  emitCount: (key: string, count: number) => void;
}

const INERT: CommentsPanelValue = {
  available: false,
  openComments: () => {},
  registerCountHandler: () => () => {},
  emitCount: () => {},
};

export const CommentsPanelContext =
  createContext<CommentsPanelValue>(INERT);

export function useCommentsPanel(): CommentsPanelValue {
  return useContext(CommentsPanelContext);
}
