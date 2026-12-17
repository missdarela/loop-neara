"use client";

/**
 * Feed-scoped playback coordinator. Opt-in: only mounted where a
 * <PlaybackCoordinator> provider wraps the feed. Detail pages and
 * permalinks render VideoPlayer without `coordinated`, so they stay
 * independently playable with native controls.
 *
 * Players register an imperative handle plus a visibility flag. The
 * coordinator keeps exactly one active player — the visible one that
 * most recently intersected — and pauses every other registered
 * player. Unmounting unregisters and promotes the next candidate.
 */

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { pickActiveId, type VisibilityCandidate } from "./playback-utils";

export interface CoordinatedVideoHandle {
  play(): void;
  pause(): void;
  element(): HTMLVideoElement | null;
}

interface RegisteredPlayer extends VisibilityCandidate {
  video: CoordinatedVideoHandle;
}

export interface PlaybackCoordinatorApi {
  register(id: string, video: CoordinatedVideoHandle): () => void;
  setVisible(id: string, visible: boolean): void;
}

const PlaybackCoordinatorContext = createContext<PlaybackCoordinatorApi | null>(
  null,
);

export function PlaybackCoordinator({ children }: { children: ReactNode }) {
  const players = useRef(new Map<string, RegisteredPlayer>());
  const seqRef = useRef(0);
  const activeIdRef = useRef<string | null>(null);

  const reconcile = useCallback(() => {
    const next = pickActiveId(players.current.values());
    if (next === activeIdRef.current) return;
    activeIdRef.current = next;
    for (const [id, player] of players.current) {
      if (id === next) player.video.play();
      else player.video.pause();
    }
  }, []);

  const register = useCallback(
    (id: string, video: CoordinatedVideoHandle) => {
      players.current.set(id, { id, video, visible: false, seq: 0 });
      reconcile();
      return () => {
        const wasActive = activeIdRef.current === id;
        players.current.delete(id);
        if (wasActive) activeIdRef.current = null;
        reconcile();
      };
    },
    [reconcile],
  );

  const setVisible = useCallback(
    (id: string, visible: boolean) => {
      const player = players.current.get(id);
      if (!player || player.visible === visible) return;
      player.visible = visible;
      if (visible) player.seq = ++seqRef.current;
      reconcile();
    },
    [reconcile],
  );

  const api = useMemo<PlaybackCoordinatorApi>(
    () => ({ register, setVisible }),
    [register, setVisible],
  );

  return (
    <PlaybackCoordinatorContext.Provider value={api}>
      {children}
    </PlaybackCoordinatorContext.Provider>
  );
}

/** Null outside a feed scope — callers treat that as "no coordination". */
export function usePlaybackCoordinator(): PlaybackCoordinatorApi | null {
  return useContext(PlaybackCoordinatorContext);
}
