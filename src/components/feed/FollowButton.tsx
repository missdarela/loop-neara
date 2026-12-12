"use client";

/**
 * Follow/unfollow button for a creator handle. Anonymous users get the
 * auth prompt; authenticated users toggle via the creators API. Follow
 * state is fetched lazily per button (only when signed in).
 */

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";
import {
  followCreator,
  getFollowStatus,
  unfollowCreator,
} from "@/lib/creators-api";

export function FollowButton({
  username,
  className = "",
  initialFollowing,
  isOwner = false,
}: {
  username: string;
  className?: string;
  /** Seed from the profile payload (CS-06) — the lazy follow-status
      fetch still reconciles the authoritative state. */
  initialFollowing?: boolean;
  /** Profile owner never follows themselves — the button is hidden. */
  isOwner?: boolean;
}) {
  const { status } = useAuth();
  const [following, setFollowing] = useState<boolean | null>(
    initialFollowing ?? null,
  );
  const [busy, setBusy] = useState(false);
  const [prompt, setPrompt] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    getFollowStatus(username)
      .then((s) => {
        if (!cancelled) setFollowing(s.following);
      })
      .catch(() => {
        if (!cancelled) setFollowing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, username]);

  const toggle = async () => {
    if (status !== "authenticated") {
      setPrompt(true);
      return;
    }
    if (busy || following === null) return;
    setBusy(true);
    const next = !following;
    setFollowing(next); // optimistic
    try {
      if (next) await followCreator(username);
      else await unfollowCreator(username);
    } catch {
      setFollowing(!next); // revert
    } finally {
      setBusy(false);
    }
  };

  const label =
    status !== "authenticated" || following === null
      ? "Follow"
      : following
        ? "Following"
        : "Follow";

  if (isOwner) return null;

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-pressed={following === true}
        className={`inline-flex items-center justify-center rounded-full px-4 py-1.5 text-sm font-semibold transition-colors disabled:opacity-60 ${
          following
            ? "border border-border bg-transparent text-foreground hover:border-border-strong"
            : "bg-accent text-accent-foreground hover:bg-accent-hover"
        } ${className}`}
      >
        {label}
      </button>
      <AuthPromptSheet
        open={prompt}
        onClose={() => setPrompt(false)}
        action="follow creators"
      />
    </>
  );
}
