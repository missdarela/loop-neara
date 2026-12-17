"use client";

/**
 * Danger-zone account deletion — two-step confirmation:
 *  1. Reveal the form (explicit intent).
 *  2. Type the account email (+ password when the account has one)
 *     and confirm. The backend re-verifies both before anonymising.
 *
 * On success the stored token is cleared and the user returns home —
 * outstanding sessions die server-side immediately.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { deleteAccount } from "@/lib/auth-api";
import { getStoredToken } from "@/lib/token-storage";
import { useAuth } from "@/components/auth/AuthContext";

export function DeleteAccountSection() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const emailMatches =
    confirmEmail.trim().toLowerCase() === user.email.toLowerCase();

  async function handleDelete() {
    const token = getStoredToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(token, {
        confirmEmail: confirmEmail.trim(),
        ...(password ? { password } : {}),
      });
      logout();
      router.replace("/");
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Could not delete your account. Please try again.",
      );
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 w-full rounded-md border border-danger/40 px-4 py-2 text-sm font-semibold text-danger transition-colors hover:border-danger"
      >
        Delete account
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-md border border-danger/40 p-4">
      <div className="flex items-start gap-2">
        <Warning size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-foreground">
            Delete your account?
          </p>
          <p className="mt-1 text-xs text-muted">
            This permanently removes your profile, messages, reviews and
            saves, deactivates your stores and archives your listings.
            This cannot be undone.
          </p>
        </div>
      </div>

      <label className="mt-3 block text-xs font-medium text-muted">
        Type your email to confirm
        <input
          type="email"
          value={confirmEmail}
          onChange={(e) => setConfirmEmail(e.target.value)}
          disabled={busy}
          autoComplete="off"
          className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
        />
      </label>
      <label className="mt-3 block text-xs font-medium text-muted">
        Password{" "}
        <span className="font-normal">(required if you registered with one)</span>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
          autoComplete="current-password"
          className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
        />
      </label>

      {error ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          disabled={busy}
          className="flex-1 rounded-md border border-border px-3 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={busy || !emailMatches}
          className="flex-1 rounded-md bg-danger px-3 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Deleting…" : "Permanently delete"}
        </button>
      </div>
    </div>
  );
}
