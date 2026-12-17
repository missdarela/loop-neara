"use client";

/**
 * Shared trust & safety report dialog — reason picker + optional
 * explanation + confirmation. Default submission posts to /reports for
 * listings, stores, creator posts and users; dedicated report endpoints
 * (comments, reviews, conversations) pass their own onSubmit.
 * Auth-gated: anonymous viewers get the sign-in prompt instead.
 */

import { useEffect, useState } from "react";
import { CheckCircle, Flag, X } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { AuthPromptSheet } from "@/components/auth/AuthPromptSheet";
import { ApiError } from "@/lib/api";
import {
  submitContentReport,
  TRUST_REPORT_REASONS,
  type ReportTargetType,
  type TrustReportReason,
} from "@/lib/reports-api";

export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
  heading,
  onSubmit,
  successMessage,
}: {
  open: boolean;
  onClose: () => void;
  /** Required unless onSubmit is provided. */
  targetType?: ReportTargetType;
  targetId?: string;
  /** Human label for the reported thing, e.g. the listing title. */
  targetLabel: string;
  heading?: string;
  /** Custom submit — overrides the default POST /reports call. */
  onSubmit?: (reason: TrustReportReason, details?: string) => Promise<unknown>;
  successMessage?: string;
}) {
  const { status } = useAuth();
  const isAuthed = status === "authenticated";
  const [reason, setReason] = useState<TrustReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Deferred — the resets call setState synchronously, which
  // set-state-in-effect rejects; a microtask keeps them out of the
  // effect body.
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setReason(null);
      setDetails("");
      setDone(false);
      setError(null);
    });
  }, [open]);

  if (!open) return null;

  const close = () => {
    if (!submitting) onClose();
  };

  const submit = async () => {
    if (!reason || submitting) return;
    if (!onSubmit && (!targetType || !targetId)) return;
    setSubmitting(true);
    setError(null);
    try {
      if (onSubmit) {
        await onSubmit(reason, details.trim() || undefined);
      } else {
        await submitContentReport({
          targetType: targetType!,
          targetId: targetId!,
          reason,
          details: details.trim() || undefined,
        });
      }
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't submit the report. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!isAuthed) {
    return <AuthPromptSheet open onClose={onClose} action="report this" />;
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 px-6"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={heading ?? `Report ${targetLabel}`}
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {done ? (
          <div className="flex flex-col items-center py-4 text-center">
            <CheckCircle
              size={40}
              weight="fill"
              className="text-accent"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-semibold text-foreground">
              Report submitted
            </h3>
            <p className="mt-1 text-sm text-muted">
              {successMessage ??
                "Thanks — our team will review it. Reporter details stay private."}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-foreground"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Flag size={18} className="text-muted" aria-hidden="true" />
                <h3 className="text-base font-semibold text-foreground">
                  {heading ?? `Report ${targetLabel}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close report dialog"
                className="rounded-full p-1 text-muted transition-colors hover:text-foreground"
              >
                <X size={18} />
              </button>
            </div>

            <div
              className="mt-4 space-y-1.5"
              role="radiogroup"
              aria-label="Report reason"
            >
              {TRUST_REPORT_REASONS.map((r) => (
                <label
                  key={r.value}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                    reason === r.value
                      ? "border-accent bg-accent-soft/50 text-foreground"
                      : "border-border text-foreground hover:border-border-strong"
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => setReason(r.value)}
                    className="accent-[var(--color-accent)]"
                  />
                  {r.label}
                </label>
              ))}
            </div>

            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Anything else we should know? (optional)"
              aria-label="Additional details"
              className="mt-3 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent"
            />

            {error && (
              <p className="mt-2 text-sm text-red-500" role="alert">
                {error}
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={close}
                disabled={submitting}
                className="flex-1 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={!reason || submitting}
                className="flex-1 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Submit report"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
