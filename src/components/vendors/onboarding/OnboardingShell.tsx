"use client";

/**
 * Full-screen shell for the vendor onboarding wizard.
 * Mirrors the visual pattern of ListingWizardShell but uses
 * onboarding-appropriate labels and 6-step progress.
 */

import { ArrowLeft, ArrowRight, CircleNotch } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { STEP_COUNT } from "./types";

interface OnboardingShellProps {
  step: number;
  title: string;
  subtitle: string;
  onBack?: () => void;
  onContinue: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  saving?: boolean;
  children: ReactNode;
}

export function OnboardingShell({
  step,
  title,
  subtitle,
  onBack,
  onContinue,
  continueDisabled = false,
  continueLabel = "Continue",
  saving = false,
  children,
}: OnboardingShellProps) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-background text-foreground">
      {/* Header: back · progress dots · step counter */}
      <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-4 px-5 py-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go to previous step"
            className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ArrowLeft size={22} weight="bold" aria-hidden="true" />
          </button>
        ) : (
          <span aria-hidden="true" className="h-9 w-9" />
        )}

        {/* Progress dots */}
        <div
          role="group"
          aria-label={`Store setup progress: step ${step} of ${STEP_COUNT}`}
          className="flex items-center"
        >
          {Array.from({ length: STEP_COUNT }, (_, i) => {
            const s = i + 1;
            const reached = s <= step;
            return (
              <div key={s} className="flex items-center">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    reached ? "bg-accent" : "bg-progress-inactive"
                  }`}
                />
                {s < STEP_COUNT && (
                  <span
                    aria-hidden="true"
                    className={`h-px w-5 transition-colors ${
                      s < step ? "bg-accent" : "bg-progress-inactive"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        <span className="text-sm tabular-nums text-muted">
          {step}/{STEP_COUNT}
        </span>
      </div>

      {/* Step content */}
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pb-28">
        <header className="mt-1">
          <h1 className="text-3xl font-bold leading-tight tracking-tight">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        </header>
        {children}
      </main>

      {/* Sticky CTA */}
      <div className="sticky bottom-0 z-20 border-t border-border bg-background/95 px-5 py-4 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-lg">
          <button
            type="button"
            onClick={onContinue}
            disabled={continueDisabled || saving}
            aria-disabled={continueDisabled || saving}
            className={`flex w-full items-center justify-center gap-2 rounded-full py-4 text-base font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              saving
                ? "cursor-wait bg-accent/70 text-accent-foreground"
                : continueDisabled
                  ? "cursor-not-allowed bg-cta-disabled text-accent-foreground"
                  : "bg-accent text-accent-foreground hover:bg-accent-hover"
            }`}
          >
            {saving ? (
              <>
                <CircleNotch
                  size={20}
                  weight="bold"
                  className="animate-spin"
                  aria-hidden="true"
                />
                Saving…
              </>
            ) : (
              <>
                {continueLabel}
                <ArrowRight size={20} weight="bold" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
