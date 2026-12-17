"use client";

/**
 * Account email-verification card — shown on the account hub while
 * user.emailVerifiedAt is null. Offers a resend action backed by
 * POST /auth/email-verification/resend (rate limited server-side).
 * Verified email is required before publishing stores, listings or
 * creator content; browsing and account settings stay available.
 */

import { PaperPlaneTilt } from "@phosphor-icons/react";
import { useState } from "react";
import { ApiError } from "@/lib/api";
import { resendEmailVerification } from "@/lib/auth-api";
import { getStoredToken } from "@/lib/token-storage";
import { useAuth } from "@/components/auth/AuthContext";

type SendState = "idle" | "sending" | "sent" | "already" | "error";

export function EmailVerificationSection() {
  const { user, refreshSession } = useAuth();
  const [state, setState] = useState<SendState>("idle");
  const [error, setError] = useState("");

  if (!user || user.emailVerifiedAt) return null;

  async function handleResend() {
    const token = getStoredToken();
    if (!token) return;
    setState("sending");
    setError("");
    try {
      const result = await resendEmailVerification(token);
      setState(result.status === "already-verified" ? "already" : "sent");
      // Pick up emailVerifiedAt if the backend reports already-verified.
      if (result.status === "already-verified") refreshSession();
    } catch (e) {
      setState("error");
      setError(
        e instanceof ApiError
          ? e.message
          : "Couldn't send the email. Please try again.",
      );
    }
  }

  return (
    <section
      aria-labelledby="verify-email-heading"
      className="w-full rounded-lg border border-border bg-surface p-6"
    >
      <h2
        id="verify-email-heading"
        className="text-base font-semibold text-foreground"
      >
        Verify your email
      </h2>
      <p className="mt-1 text-sm text-muted">
        We sent a verification link to{" "}
        <span className="font-medium text-foreground">{user.email}</span>.
        Verify it to publish stores, listings and creator content — you can
        keep browsing and using your account in the meantime.
      </p>

      {state === "sent" && (
        <p className="mt-3 text-sm font-medium text-accent" role="status">
          Verification email sent — check your inbox (and spam folder).
        </p>
      )}
      {state === "already" && (
        <p className="mt-3 text-sm font-medium text-accent" role="status">
          Your email is already verified.
        </p>
      )}
      {state === "error" && (
        <p className="mt-3 text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleResend}
        disabled={state === "sending"}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-border px-4 py-3 text-sm font-bold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
      >
        <PaperPlaneTilt size={16} aria-hidden="true" />
        {state === "sending" ? "Sending…" : "Resend verification email"}
      </button>
    </section>
  );
}
