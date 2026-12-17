"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { CheckCircle, ShieldWarning } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { confirmEmailVerification } from "@/lib/auth-api";
import { FyndLogo } from "../brand/FyndLogo";
import { useAuth } from "./AuthContext";

type Status = "working" | "success" | "error";

/**
 * Landing page for the account verification link emailed at
 * registration (/verify-email?token=…). Redeems the single-use token
 * via POST /auth/email-verification/confirm — public, since the token
 * itself is the credential. On success the signed-in session is
 * refreshed so emailVerifiedAt propagates without a re-login.
 */
function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get("token");
  const { refreshSession } = useAuth();
  const [status, setStatus] = useState<Status>("working");
  const [message, setMessage] = useState("");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const fail = (msg: string) => {
      const id = window.setTimeout(() => {
        setStatus("error");
        setMessage(msg);
      }, 0);
      return () => window.clearTimeout(id);
    };

    if (!token) {
      return fail("This verification link is incomplete.");
    }

    confirmEmailVerification(token)
      .then(() => {
        // Pick up emailVerifiedAt on the active session, if any.
        refreshSession();
        setStatus("success");
        setMessage("Your email address is verified.");
      })
      .catch((e) => {
        setStatus("error");
        setMessage(
          e instanceof ApiError
            ? e.message
            : "Couldn't verify that link. It may have expired — request a new one from your account settings.",
        );
      });
  }, [token, refreshSession]);

  return (
    <div className="flex w-full max-w-sm flex-col items-center rounded-lg border border-border bg-surface p-8 text-center">
      <FyndLogo height={32} className="mb-4" />
      {status === "working" && (
        <>
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-border-strong border-t-accent" />
          <p className="mt-4 text-sm text-muted">Verifying…</p>
        </>
      )}
      {status === "success" && (
        <>
          <CheckCircle size={40} className="text-accent" weight="fill" />
          <h1 className="mt-3 text-lg font-semibold text-foreground">
            Email verified
          </h1>
          <p className="mt-1 text-sm text-muted">{message}</p>
          <Link
            href="/account"
            className="mt-5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Continue to FYND
          </Link>
        </>
      )}
      {status === "error" && (
        <>
          <ShieldWarning size={40} className="text-danger" weight="fill" />
          <h1 className="mt-3 text-lg font-semibold text-foreground">
            Verification failed
          </h1>
          <p className="mt-1 text-sm text-muted">{message}</p>
          <div className="mt-5 flex gap-3">
            <Link
              href="/account"
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              Account settings
            </Link>
            <Link
              href="/"
              className="rounded-md border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
            >
              Home
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

export function VerifyEmail() {
  return (
    <Suspense
      fallback={
        <div className="h-48 w-full max-w-sm animate-pulse rounded-lg bg-surface-muted" />
      }
    >
      <VerifyEmailInner />
    </Suspense>
  );
}
