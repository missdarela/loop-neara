"use client";

/**
 * Shared shell for the Create Listing wizard.
 *
 * Every step renders through this: header (wordmark on step 1, back
 * arrow afterwards) + progress indicator + step counter, a constrained
 * content column, the heading block, and the sticky coral "Next →" CTA.
 * All colors come from the semantic theme tokens so the shell works in
 * both light and dark mode unchanged.
 */

import { ArrowLeft, ArrowRight, CircleNotch } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { CreateListingProgress } from "./CreateListingProgress";

interface ListingWizardShellProps {
  step: number;
  title: string;
  subtitle: string;
  /** Route for the back button. Omit on step 1 — shows the wordmark instead. */
  backHref?: string;
  backLabel?: string;
  onNext: () => void;
  /** Required-step guard; keeps the CTA visibly disabled. */
  nextDisabled?: boolean;
  /** Screen-reader explanation shown while the CTA is disabled. */
  nextDisabledHint?: string;
  /** CTA label — defaults to "Next". Screen 7 uses "Publish listing". */
  nextLabel?: string;
  /** Show a spinner on the CTA and disable it — e.g. while a video uploads. */
  loading?: boolean;
  /** Label shown next to the spinner when loading. Defaults to "Please wait…" */
  loadingLabel?: string;
  /** Wider content column for Screen 1's two-column desktop layout. */
  wide?: boolean;
  totalSteps?: number;
  children: ReactNode;
}

export function ListingWizardShell({
  step,
  title,
  subtitle,
  backHref,
  backLabel = "Back",
  onNext,
  nextDisabled = false,
  nextDisabledHint,
  nextLabel = "Next",
  loading = false,
  loadingLabel = "Please wait…",
  wide = false,
  totalSteps = 7,
  children,
}: ListingWizardShellProps) {
  const router = useRouter();
  const width = wide ? "max-w-5xl" : "max-w-lg";

  return (
    <div className="flex min-h-full flex-1 flex-col overflow-x-clip bg-background text-foreground">
      {/* Header: wordmark · progress · step counter */}
      <div
        className={`mx-auto flex w-full ${width} items-center justify-between gap-4 px-5 py-4`}
      >
        {backHref ? (
          <button
            type="button"
            onClick={() => router.push(backHref)}
            aria-label={backLabel}
            className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft size={22} weight="bold" aria-hidden="true" />
          </button>
        ) : (
          /* Spacer — keeps the progress indicator centred, same slot the
             back button occupies on later steps. */
          <span aria-hidden="true" className="h-9 w-9" />
        )}
        <CreateListingProgress currentStep={step} totalSteps={totalSteps} />
        <span className="text-sm tabular-nums text-muted">
          {step}/{totalSteps}
        </span>
      </div>

      <main
        className={`mx-auto flex w-full ${wide ? "max-w-5xl" : "max-w-lg"} flex-1 flex-col px-5 pb-28`}
      >
        <header className="mt-1">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        </header>
        {children}
      </main>

      {/* Sticky CTA — pale coral until the step's requirement is met */}
      <div className="sticky bottom-0 z-20 border-t border-border bg-background/95 px-5 py-4 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-lg">
          <button
            type="button"
            onClick={onNext}
            disabled={nextDisabled || loading}
            aria-disabled={nextDisabled || loading}
            aria-describedby={nextDisabled && nextDisabledHint ? "next-hint" : undefined}
            className={`flex w-full items-center justify-center gap-2 rounded-full py-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              loading
                ? "cursor-wait bg-accent/70 text-accent-foreground"
                : nextDisabled
                  ? "cursor-not-allowed bg-cta-disabled text-accent-foreground"
                  : "bg-accent text-accent-foreground hover:bg-accent-hover"
            }`}
          >
            {loading ? (
              <>
                <CircleNotch size={20} weight="bold" className="animate-spin" aria-hidden="true" />
                {loadingLabel}
              </>
            ) : (
              <>
                {nextLabel}
                <ArrowRight size={20} weight="bold" aria-hidden="true" />
              </>
            )}
          </button>
          {nextDisabled && nextDisabledHint && (
            <p id="next-hint" className="sr-only">
              {nextDisabledHint}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
