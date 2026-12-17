"use client";

/**
 * Bottom sheet shown when an anonymous user tries a gated action
 * (like, comment). Prompts them to sign up or log in.
 *
 * Post-auth context: login/register accept a `?next=` target. When the
 * caller doesn't supply one, the sheet defaults to the current URL so
 * the shopper lands back where they were; callers with a concrete
 * destination (e.g. "Message" → /messages/new?storeId=…) pass `next`.
 */

import Link from "next/link";
import { X } from "@phosphor-icons/react";

interface AuthPromptSheetProps {
  open: boolean;
  onClose: () => void;
  /** Short label for what requires auth, e.g. "like listings" */
  action?: string;
  /** Root-relative path to return to after auth. Defaults to the
      current URL (pathname + search + hash). */
  next?: string;
}

export function AuthPromptSheet({
  open,
  onClose,
  action = "do that",
  next,
}: AuthPromptSheetProps) {
  if (!open) return null;

  const target =
    next ??
    (typeof window !== "undefined"
      ? window.location.pathname + window.location.search + window.location.hash
      : null);
  const qs = target ? `?next=${encodeURIComponent(target)}` : "";

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sign in required"
        className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl border-t border-border bg-surface px-6 pb-10 pt-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
        >
          <X size={18} weight="bold" />
        </button>

        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border" />

        <h2 className="text-xl font-semibold text-foreground">
          Sign in to {action}
        </h2>
        <p className="mt-1 text-sm text-muted">
          Join FYND to interact with listings and support local sellers.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href={`/register${qs}`}
            onClick={onClose}
            className="flex items-center justify-center rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Create account
          </Link>
          <Link
            href={`/login${qs}`}
            onClick={onClose}
            className="flex items-center justify-center rounded-md border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
          >
            Log in
          </Link>
        </div>
      </div>
    </>
  );
}
