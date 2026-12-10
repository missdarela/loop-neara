"use client";

/**
 * Live availability feedback line under a username input — renders the
 * state produced by useUsernameAvailability: format errors, the
 * "checking…" placeholder, available/taken outcomes and unreachable
 * checks. Returns null while idle or unchanged.
 */

import { CheckCircle, Spinner, XCircle } from "@phosphor-icons/react";
import type { UsernameAvailabilityState } from "@/lib/use-username-availability";
import { USERNAME_RULE_MESSAGE } from "@/lib/username";

const baseClass = "mt-1 flex items-center gap-1.5 text-xs";

export function UsernameAvailabilityHint({
  state,
}: {
  state: UsernameAvailabilityState;
}) {
  switch (state.status) {
    case "idle":
    case "unchanged":
      return null;
    case "invalid":
      return (
        <p className={`${baseClass} text-muted`} aria-live="polite">
          {USERNAME_RULE_MESSAGE}
        </p>
      );
    case "checking":
      return (
        <p className={`${baseClass} text-muted`} aria-live="polite">
          <Spinner size={12} className="animate-spin" aria-hidden="true" />
          Checking availability…
        </p>
      );
    case "available":
      return (
        <p
          className={`${baseClass} text-green-600 dark:text-green-400`}
          aria-live="polite"
        >
          <CheckCircle size={12} weight="fill" aria-hidden="true" />@
          {state.username} is available
        </p>
      );
    case "taken":
      return (
        <p
          className={`${baseClass} text-red-600 dark:text-red-400`}
          aria-live="polite"
        >
          <XCircle size={12} weight="fill" aria-hidden="true" />@
          {state.username} is already taken
        </p>
      );
    case "error":
      return (
        <p className={`${baseClass} text-muted`} aria-live="polite">
          Couldn&apos;t check availability — you can still continue.
        </p>
      );
  }
}
