"use client";

/**
 * Per-item engagement state — the single source of truth a card or
 * detail view binds to. Holds { reaction, saved, total, commentCount };
 * counts seed from the card payload, viewer state arrives either via
 * props (batched /engagement/state from the feed) or one lazy
 * /engagement/summary fetch when the viewer signs in.
 *
 * Local mutations are authoritative: once applySummary/setSaved lands,
 * a viewer refresh whose server snapshot predates the mutation must not
 * stomp the newer state (that race is what made remove→re-add appear
 * one step behind). The guard resets on sign-out so a new session's
 * viewer state syncs normally.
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

type ViewerState = { reaction: ReactionType | null; saved: boolean };

interface MutatedFields {
  reaction: boolean;
  saved: boolean;
}

/**
 * Pure sync decision, exported for tests: a viewer refresh may adopt a
 * field only when no local mutation has claimed it since.
 */
export function adoptViewerFields(
  local: ViewerState,
  incoming: ViewerState | null | undefined,
  mutated: MutatedFields,
): ViewerState {
  return {
    reaction: mutated.reaction
      ? local.reaction
      : (incoming?.reaction ?? null),
    saved: mutated.saved ? local.saved : (incoming?.saved ?? false),
  };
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
  // Fields a user mutation owns — a viewer refresh may not overwrite them.
  // State copy for the render-phase sync check; the ref mirror is the
  // one async callbacks read (refs aren't allowed during render).
  const [mutated, setMutated] = useState<MutatedFields>({
    reaction: false,
    saved: false,
  });
  const mutatedRef = useRef(mutated);
  const markMutated = useCallback((patch: Partial<MutatedFields>) => {
    mutatedRef.current = { ...mutatedRef.current, ...patch };
    setMutated(mutatedRef.current);
  }, []);

  // Sync batched viewer state down (feed pages pass it once loaded) —
  // adjust-during-render, not an effect (react-hooks/set-state-in-effect).
  // Fields a local mutation claimed keep the newer local value.
  const [prevViewer, setPrevViewer] = useState(viewer);
  if (viewer !== undefined && viewer !== prevViewer) {
    setPrevViewer(viewer);
    if (!mutated.reaction || !mutated.saved) {
      setState((s) => ({
        ...s,
        ...adoptViewerFields(
          { reaction: s.reaction, saved: s.saved },
          viewer,
          mutated,
        ),
      }));
    }
  }

  // A different session owns the next viewer state — let it sync.
  useEffect(() => {
    if (status === "authenticated") return;
    const t = setTimeout(() => {
      mutatedRef.current = { reaction: false, saved: false };
      setMutated({ reaction: false, saved: false });
    }, 0);
    return () => clearTimeout(t);
  }, [status]);

  // Lazy summary for surfaces that don't batch (detail pages, search,
  // store grids) — one request per card the first time auth resolves.
  // The key carries the session so signing in again refetches.
  useEffect(() => {
    if (viewer !== undefined || status !== "authenticated") return;
    const key = `${status}:${targetId}`;
    if (fetchedFor.current === key) return;
    fetchedFor.current = key;
    let cancelled = false;
    getEngagementSummary(targetType, targetId)
      .then((s) => {
        if (cancelled) return;
        const m = mutatedRef.current;
        setState((prev) => ({
          ...prev,
          ...adoptViewerFields(
            { reaction: prev.reaction, saved: prev.saved },
            s.viewer,
            m,
          ),
          // total is reaction-derived — a landed mutation already set it.
          total: m.reaction ? prev.total : s.total,
          commentCount: s.commentCount,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [viewer, status, targetType, targetId]);

  const applySummary = useCallback(
    (s: EngagementSummary) => {
      markMutated({ reaction: true, saved: true });
      setState({
        reaction: s.viewer?.reaction ?? null,
        saved: s.viewer?.saved ?? false,
        total: s.total,
        commentCount: s.commentCount,
      });
    },
    [markMutated],
  );

  const setSaved = useCallback(
    (saved: boolean) => {
      markMutated({ saved: true });
      setState((s) => ({ ...s, saved }));
    },
    [markMutated],
  );

  const setCommentCount = useCallback((commentCount: number) => {
    setState((s) => ({ ...s, commentCount }));
  }, []);

  return { state, applySummary, setSaved, setCommentCount };
}
