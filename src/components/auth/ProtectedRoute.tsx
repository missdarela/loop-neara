"use client";

/**
 * Client-side route guard. Wraps protected content and redirects
 * unauthenticated visitors to /login, preserving the intended destination
 * in ?next= so they can be sent back after signing in.
 *
 * With requireVendor, an authenticated user must also have a Vendor
 * account (GET /vendors/me) — non-vendors are redirected to /sell to
 * onboard. This is UX hardening only: the backend remains the final
 * authority and rejects listing mutations for non-vendors.
 *
 * Username gate: every account needs the global username (accounts that
 * predate it — Google sign-ups, legacy shoppers — have NULL). Users
 * without one are redirected to /setup/username before reaching any
 * protected page; the target page is preserved in ?next=.
 */

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { getMyVendor } from "@/lib/vendors";
import { getStoredToken } from "@/lib/token-storage";
import { useAuth } from "./AuthContext";

type VendorGate = "idle" | "loading" | "vendor" | "none" | "error";

export function ProtectedRoute({
  children,
  requireVendor = false,
}: {
  children: ReactNode;
  /** Also require a Vendor account — shoppers get sent to /sell to onboard. */
  requireVendor?: boolean;
}) {
  const { status, user, sessionError, refreshSession } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [vendorGate, setVendorGate] = useState<VendorGate>("idle");
  const [vendorError, setVendorError] = useState<string | null>(null);

  const needsUsername =
    status === "authenticated" &&
    !!user &&
    !user.username &&
    pathname !== "/setup/username";

  useEffect(() => {
    if (status !== "unauthenticated") return;
    // Don't kick the user out if the session check only hit a transient error.
    if (sessionError) return;

    router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, sessionError, pathname, router]);

  // Existing accounts without a global username are completed first —
  // every other protected destination waits behind /setup/username.
  useEffect(() => {
    if (!needsUsername) return;
    router.replace(`/setup/username?next=${encodeURIComponent(pathname)}`);
  }, [needsUsername, pathname, router]);

  /** Resolve the caller's Vendor record — 404 means "not a vendor yet". */
  const checkVendor = useCallback(async () => {
    setVendorGate("loading");
    setVendorError(null);
    const token = getStoredToken();
    if (!token) {
      setVendorGate("none");
      return;
    }
    try {
      await getMyVendor(token);
      setVendorGate("vendor");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setVendorGate("none");
      } else {
        setVendorError(
          "We could not verify your vendor account. Check your connection or try again.",
        );
        setVendorGate("error");
      }
    }
  }, []);

  useEffect(() => {
    if (!requireVendor || status !== "authenticated" || needsUsername) return;
    // Defer so the state updates don't run synchronously inside the effect.
    const timer = window.setTimeout(() => void checkVendor(), 0);
    return () => window.clearTimeout(timer);
  }, [requireVendor, status, needsUsername, checkVendor]);

  // Authenticated shopper without a Vendor record → onboarding entry point.
  useEffect(() => {
    if (vendorGate === "none") {
      router.replace("/sell");
    }
  }, [vendorGate, router]);

  if (status === "loading") {
    return (
      <main className="flex flex-1 items-center justify-center px-6">
        <p className="text-sm text-muted">Checking your session…</p>
      </main>
    );
  }

  if (status === "unauthenticated") {
    if (sessionError) {
      return (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="max-w-md text-sm text-muted">{sessionError}</p>
          <button
            type="button"
            onClick={refreshSession}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover"
          >
            Try again
          </button>
        </main>
      );
    }
    // Redirect is in flight — render nothing to avoid flashing protected UI.
    return null;
  }

  if (needsUsername) {
    // Redirect to /setup/username is in flight — render nothing.
    return null;
  }

  if (requireVendor) {
    if (vendorGate === "error") {
      return (
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="max-w-md text-sm text-muted">{vendorError}</p>
          <button
            type="button"
            onClick={() => void checkVendor()}
            className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover"
          >
            Try again
          </button>
        </main>
      );
    }
    if (vendorGate === "none") {
      // Redirect to /sell is in flight — render nothing.
      return null;
    }
    if (vendorGate !== "vendor") {
      return (
        <main className="flex flex-1 items-center justify-center px-6">
          <p className="text-sm text-muted">Checking your account…</p>
        </main>
      );
    }
  }

  return <>{children}</>;
}
