"use client";

/**
 * Sticky bottom banner shown to anonymous visitors.
 * Disappears once the user signs in or manually dismisses it.
 */

import { useState } from "react";
import Link from "next/link";
import { X } from "@phosphor-icons/react";
import { useAuth } from "./auth/AuthContext";

export function AnonBanner() {
  const { status } = useAuth();
  const [dismissed, setDismissed] = useState(false);

  if (status !== "unauthenticated" || dismissed) return null;

  return (
    <div className="sticky bottom-0 z-30 flex items-center gap-3 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-sm">
      <p className="min-w-0 flex-1 truncate text-sm">
        <span className="font-semibold text-foreground">Join LOOP NEARA</span>
        <span className="text-muted"> — like, save and sell locally.</span>
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          href="/login"
          className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
        >
          Log in
        </Link>
        <Link
          href="/register"
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          Sign up
        </Link>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss banner"
          className="ml-1 flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:text-foreground"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}
