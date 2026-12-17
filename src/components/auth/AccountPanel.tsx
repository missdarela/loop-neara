"use client";

/**
 * Account hub — the authenticated user's landing area: identity summary
 * with a link into the universal profile editor, the capability switcher
 * (messages, creator studio, vendor selling) and sign-out.
 *
 * Also surfaces a "continue setup" prompt when the user has an unfinished
 * vendor onboarding draft. Detection uses the read-only
 * GET /vendors/onboarding/draft/status endpoint — it never creates a draft.
 */

import {
  ArrowRight,
  BookmarkSimple,
  ChatCircle,
  FilmSlate,
  PencilSimple,
  Star,
  Storefront,
  UserCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { getMyCreatorProfile } from "@/lib/creators-api";
import {
  getDraftStatus,
  shouldResumeOnboarding,
  type DraftStatusInfo,
} from "@/lib/onboarding-api";
import { getStoredToken } from "@/lib/token-storage";
import { getMyVendor } from "@/lib/vendors";
import { useAuth } from "./AuthContext";
import { DeleteAccountSection } from "@/components/account/DeleteAccountSection";
import { EmailVerificationSection } from "@/components/account/EmailVerificationSection";

const TOTAL_STEPS = 6;

const linkClass =
  "flex w-full items-center justify-center gap-2 rounded-full border border-border px-4 py-3 text-sm font-bold text-foreground transition-colors hover:border-border-strong";
const accentLinkClass =
  "flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover";

export function AccountPanel() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [draftStatus, setDraftStatus] = useState<DraftStatusInfo | null>(null);
  const [isVendor, setIsVendor] = useState<boolean | null>(null);
  const [isCreator, setIsCreator] = useState<boolean | null>(null);

  // Read-only capability checks — failures are silent so the hub always
  // renders; a 404 simply means the capability is absent.
  useEffect(() => {
    if (!user) return;
    const token = getStoredToken();
    if (!token) return;
    let cancelled = false;
    const not404 = (e: unknown) =>
      !(e instanceof ApiError && e.status === 404);
    getDraftStatus(token)
      .then((info) => {
        if (!cancelled) setDraftStatus(info);
      })
      .catch(() => {
        // Non-fatal: the prompt simply doesn't appear.
      });
    getMyVendor(token)
      .then(() => {
        if (!cancelled) setIsVendor(true);
      })
      .catch((e) => {
        if (!cancelled) setIsVendor(not404(e));
      });
    getMyCreatorProfile()
      .then(() => {
        if (!cancelled) setIsCreator(true);
      })
      .catch((e) => {
        if (!cancelled) setIsCreator(not404(e));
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

  const displayName =
    user.displayName ?? `${user.firstName} ${user.lastName}`.trim();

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

      {/* Identity summary + profile editor entry */}
      <section className="w-full rounded-lg border border-border bg-surface p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-muted">
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatarUrl}
                alt={displayName}
                className="h-full w-full object-cover"
              />
            ) : (
              <UserCircle size={30} className="text-muted" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold text-foreground">
              {displayName}
            </h1>
            {user.username ? (
              <p className="truncate text-sm text-muted">@{user.username}</p>
            ) : null}
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
        </div>
        <Link
          href="/account/profile"
          className={`${linkClass} mt-4`}
        >
          <PencilSimple size={16} aria-hidden="true" />
          Edit profile
        </Link>
      </section>

      <EmailVerificationSection />

      {/* Experience navigation — same session, no re-login */}
      <section className="flex w-full flex-col gap-2">
        <Link href="/messages" className={linkClass}>
          <ChatCircle size={18} aria-hidden="true" />
          Messages
        </Link>
        <Link href="/account/saved" className={linkClass}>
          <BookmarkSimple size={18} aria-hidden="true" />
          Saved
        </Link>
        <Link href="/account/reviews" className={linkClass}>
          <Star size={18} aria-hidden="true" />
          Your reviews
        </Link>
        {isCreator ? (
          <Link href="/creator" className={linkClass}>
            <FilmSlate size={18} aria-hidden="true" />
            Creator Studio
          </Link>
        ) : (
          <Link href="/creator" className={linkClass}>
            <FilmSlate size={18} aria-hidden="true" />
            Become a creator
          </Link>
        )}
        {isVendor ? (
          <Link href="/dashboard" className={accentLinkClass}>
            <Storefront size={18} weight="duotone" aria-hidden="true" />
            Vendor Dashboard
          </Link>
        ) : (
          <Link href="/sell" className={accentLinkClass}>
            <Storefront size={18} weight="duotone" aria-hidden="true" />
            Start Selling
          </Link>
        )}
      </section>

      <section className="w-full rounded-lg border border-border bg-surface p-6">
        <dl className="space-y-3 text-sm">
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

        <DeleteAccountSection />
      </section>
    </div>
  );
}
