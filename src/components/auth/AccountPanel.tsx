"use client";

/**
 * Simple protected-area placeholder: shows the authenticated user's profile
 * fields and a log-out action. Replaced by the real account UI in later tasks.
 *
 * Also surfaces a "continue setup" prompt when the user has an unfinished
 * vendor onboarding draft. Detection uses the read-only
 * GET /vendors/onboarding/draft/status endpoint — it never creates a draft.
 */

import {
  ArrowRight,
  ChatCircle,
  Storefront,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  getDraftStatus,
  shouldResumeOnboarding,
  type DraftStatusInfo,
} from "@/lib/onboarding-api";
import { getStoredToken } from "@/lib/token-storage";
import { getMyVendor } from "@/lib/vendors";
import { useAuth } from "./AuthContext";

const TOTAL_STEPS = 6;

export function AccountPanel() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [draftStatus, setDraftStatus] = useState<DraftStatusInfo | null>(null);
  const [isVendor, setIsVendor] = useState<boolean | null>(null);

  // Read-only draft status check — failures are silent so the dashboard
  // always renders normally.
  useEffect(() => {
    if (!user) return;
    const token = getStoredToken();
    if (!token) return;
    let cancelled = false;
    getDraftStatus(token)
      .then((info) => {
        if (!cancelled) setDraftStatus(info);
      })
      .catch(() => {
        // Non-fatal: the prompt simply doesn't appear.
      });
    // Vendor capability check — 404 means shopper-only account.
    getMyVendor(token)
      .then(() => {
        if (!cancelled) setIsVendor(true);
      })
      .catch((e) => {
        if (!cancelled) {
          setIsVendor(!(e instanceof ApiError && e.status === 404));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!user) return null; // ProtectedRoute guarantees authenticated

  function handleLogout() {
    logout();
    router.replace("/");
  }

  const showResumePrompt = shouldResumeOnboarding(draftStatus);
  const currentStep = draftStatus?.draft?.currentStep;
  const hasValidStep =
    typeof currentStep === "number" &&
    Number.isInteger(currentStep) &&
    currentStep >= 1 &&
    currentStep <= TOTAL_STEPS;

  return (
    <div className="flex w-full max-w-sm flex-col gap-4">
      {showResumePrompt && (
        <section
          aria-labelledby="resume-onboarding-heading"
          className="rounded-lg border border-border bg-surface p-6"
        >
          <h2
            id="resume-onboarding-heading"
            className="text-base font-semibold text-foreground"
          >
            Continue setting up your store
          </h2>
          <p className="mt-1 text-sm text-muted">
            Your store setup is not finished. Pick up where you left off.
          </p>
          {hasValidStep && (
            <p className="mt-2 text-xs font-medium text-muted">
              Step {currentStep} of {TOTAL_STEPS}
            </p>
          )}
          <Link
            href="/sell/onboarding"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Continue setup
            <ArrowRight size={16} weight="bold" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Experience navigation — same session, no re-login */}
      <section className="flex w-full flex-col gap-2">
        <Link
          href="/messages"
          className="flex w-full items-center justify-center gap-2 rounded-full border border-border px-4 py-3 text-sm font-bold text-foreground transition-colors hover:border-border-strong"
        >
          <ChatCircle size={18} aria-hidden="true" />
          Messages
        </Link>
        {isVendor ? (
          <Link
            href="/dashboard"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Storefront size={18} weight="duotone" aria-hidden="true" />
            Vendor Dashboard
          </Link>
        ) : (
          <Link
            href="/sell"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <Storefront size={18} weight="duotone" aria-hidden="true" />
            Start Selling
          </Link>
        )}
      </section>

      <section className="w-full rounded-lg border border-border bg-surface p-6">
      <h1 className="text-xl font-semibold text-foreground">Account</h1>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-muted">Name</dt>
          <dd className="text-foreground">
            {user.displayName ?? `${user.firstName} ${user.lastName}`}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Email</dt>
          <dd className="text-foreground">{user.email}</dd>
        </div>
        <div>
          <dt className="text-muted">Member since</dt>
          <dd className="text-foreground">
            {new Date(user.createdAt).toLocaleDateString()}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Here to</dt>
          <dd className="text-foreground">
            {user.primaryIntent === "SELLER"
              ? "Sell products & services"
              : "Find products & services"}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 w-full rounded-md border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
      >
        Log out
      </button>
      </section>
    </div>
  );
}
