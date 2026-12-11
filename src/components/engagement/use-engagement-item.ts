"use client";

/**
 * Per-item engagement state — the single source of truth a card or
 * detail view binds to. Holds { reaction, saved, total, commentCount };
 * counts seed from the card payload, viewer state arrives either via
 * props (batched /engagement/state from the feed) or one lazy
 * /engagement/summary fetch when the viewer signs in.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import {
  getEngagementSummary,
  type EngagementSummary,
  type EngagementTargetType,
  type ReactionType,
} from "@/lib/engagement-api";

export interface EngagementItemState {
  reaction: ReactionType | null;
  saved: boolean;
  total: number;
  commentCount: number;
}

export function useEngagementItem(
  targetType: EngagementTargetType,
  targetId: string,
  initial: { total: number; commentCount: number },
  viewer?: { reaction: ReactionType | null; saved: boolean } | null,
) {
  const { status } = useAuth();
  const [state, setState] = useState<EngagementItemState>({
    reaction: null,
    saved: false,
    total: initial.total,
    commentCount: initial.commentCount,
  });
  const fetchedFor = useRef<string | null>(null);

  // Sync batched viewer state down (feed pages pass it once loaded) —
  // adjust-during-render, not an effect (react-hooks/set-state-in-effect).
  const [prevViewer, setPrevViewer] = useState(viewer);
  if (viewer !== undefined && viewer !== prevViewer) {
    setPrevViewer(viewer);
    setState((s) => ({
      ...s,
      reaction: viewer?.reaction ?? null,
      saved: viewer?.saved ?? false,
    }));
  }

  // Lazy summary for surfaces that don't batch (detail pages, search,
  // store grids) — one request per card the first time auth resolves.
  useEffect(() => {
    if (viewer !== undefined || status !== "authenticated") return;
    if (fetchedFor.current === targetId) return;
    fetchedFor.current = targetId;
    let cancelled = false;
    getEngagementSummary(targetType, targetId)
      .then((s) => {
        if (cancelled) return;
        setState((prev) => ({
          ...prev,
          reaction: s.viewer?.reaction ?? null,
          saved: s.viewer?.saved ?? false,
          total: s.total,
          commentCount: s.commentCount,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewer, status, targetType, targetId]);

  const applySummary = useCallback((s: EngagementSummary) => {
    setState({
      reaction: s.viewer?.reaction ?? null,
      saved: s.viewer?.saved ?? false,
      total: s.total,
      commentCount: s.commentCount,
    });
  }, []);

  const setSaved = useCallback((saved: boolean) => {
    setState((s) => ({ ...s, saved }));
  }, []);

  const setCommentCount = useCallback((commentCount: number) => {
    setState((s) => ({ ...s, commentCount }));
  }, []);

  return { state, applySummary, setSaved, setCommentCount };
}
