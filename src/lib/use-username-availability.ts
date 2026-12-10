/**
 * Debounced live username-availability check against
 * GET /auth/username-availability. Used by the registration form, the
 * post-login username setup gate and the account profile editor.
 */

import { useEffect, useRef, useState } from "react";
import { checkUsernameAvailability } from "./auth-api";
import { normalizeUsername, USERNAME_PATTERN } from "./username";

export type UsernameAvailability =
  | "idle" // empty input
  | "invalid" // fails the format rule — no request sent
  | "checking" // debounce fired, request in flight
  | "available"
  | "taken"
  | "unchanged" // equals `current` — the user's own existing handle
  | "error"; // network/server failure — availability unknown

export interface UsernameAvailabilityState {
  status: UsernameAvailability;
  /** Normalized username the status refers to. */
  username: string;
}

interface CheckResult {
  username: string;
  status: "available" | "taken" | "error";
}

/**
 * Watches `raw` and resolves availability after a short debounce.
 * `current` is the caller's existing username — re-entering it skips the
 * check and reports "unchanged" so editors don't flag the user's own
 * handle as taken.
 */
export function useUsernameAvailability(
  raw: string,
  { current, debounceMs = 350 }: { current?: string | null; debounceMs?: number } = {},
): UsernameAvailabilityState {
  const normalized = normalizeUsername(raw);
  const normalizedCurrent = current ? normalizeUsername(current) : null;

  const checkable =
    normalized !== "" &&
    normalized !== normalizedCurrent &&
    USERNAME_PATTERN.test(normalized);

  // Only the async outcome lives in state — synchronous statuses
  // (idle/invalid/unchanged/checking) are derived during render so the
  // effect never calls setState in its body.
  const [result, setResult] = useState<CheckResult | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!checkable) return;
    const requestId = ++requestIdRef.current;
    const timer = window.setTimeout(() => {
      checkUsernameAvailability(normalized)
        .then((r) => {
          if (requestId !== requestIdRef.current) return;
          setResult({
            username: r.username,
            status: r.available ? "available" : "taken",
          });
        })
        .catch(() => {
          if (requestId !== requestIdRef.current) return;
          setResult({ username: normalized, status: "error" });
        });
    }, debounceMs);
    return () => window.clearTimeout(timer);
  }, [checkable, normalized, debounceMs]);

  if (!normalized) return { status: "idle", username: normalized };
  if (normalized === normalizedCurrent) {
    return { status: "unchanged", username: normalized };
  }
  if (!USERNAME_PATTERN.test(normalized)) {
    return { status: "invalid", username: normalized };
  }
  if (result && result.username === normalized) {
    return { status: result.status, username: normalized };
  }
  return { status: "checking", username: normalized };
}
