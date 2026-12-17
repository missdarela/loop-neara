"use client";

/**
 * Mandatory 18+ declaration gate for pre-existing accounts.
 *
 * Accounts created before the declaration requirement (or any account
 * whose ageConfirmedAt is still null) can sign in but cannot use
 * account-restricted features — the backend enforces this on every
 * JWT-guarded route. This overlay is the only reachable UI until the
 * declaration is recorded via POST /users/me/age-confirmation.
 */

import { useState } from "react";
import { ApiError } from "@/lib/api";
import { confirmAgeDeclaration } from "@/lib/auth-api";
import { getStoredToken } from "@/lib/token-storage";
import { useAuth } from "./AuthContext";

export function AgeConfirmationGate() {
  const { status, user, refreshSession } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status !== "authenticated" || !user || user.ageConfirmedAt) {
    return null;
  }

  async function handleConfirm() {
    const token = getStoredToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await confirmAgeDeclaration(token);
      refreshSession();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Could not save your confirmation. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm"
    >
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6">
        <h2
          id="age-gate-heading"
          className="text-lg font-semibold text-foreground"
        >
          Confirm your age
        </h2>
        <p className="mt-2 text-sm text-muted">
          FYND is for people 18 years and older. Please confirm to continue
          using your account.
        </p>
        <p className="mt-4 rounded-md bg-surface-muted px-3 py-2 text-sm text-foreground">
          I confirm that I am 18 years or older.
        </p>
        {error ? (
          <p role="alert" className="mt-2 text-xs text-danger">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={busy}
          className="mt-4 w-full rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Confirming…" : "I confirm — continue"}
        </button>
      </div>
    </div>
  );
}
