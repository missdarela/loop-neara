"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { CheckCircle, ShieldWarning } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { FyndLogo } from "../brand/FyndLogo";
import { confirmContactVerification } from "@/lib/vendors";
import { getStoredToken } from "@/lib/token-storage";

type Status = "working" | "success" | "error";

/**
 * Landing page for the verification link emailed to vendors
 * (/verify-contact?storeId=…&token=…). Confirms the token against
 * POST /vendors/me/stores/:storeId/verify/confirm — the token itself is
 * never rendered back to the page.
 */
function VerifyContactInner() {
  const params = useSearchParams();
  const storeId = params.get("storeId");
  const token = params.get("token");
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

    const auth = getStoredToken();
    if (!auth) {
      return fail("Please log in to verify your contact method.");
    }
    if (!storeId || !token) {
      return fail("This verification link is incomplete.");
    }

    confirmContactVerification(auth, storeId, token)
      .then(() => {
        setStatus("success");
        setMessage("Your contact method is verified.");
      })
      .catch((e) => {
        setStatus("error");
        setMessage(
          e instanceof ApiError
            ? e.message
            : "Couldn't verify that link. It may have expired — request a new one.",
        );
      });
  }, [storeId, token]);

  return (
    <div className="flex w-full max-w-sm flex-col items-center rounded-lg border border-border bg-surface p-8 text-center">
      <FyndLogo height={26} className="mb-4" />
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
            Contact verified
          </h1>
          <p className="mt-1 text-sm text-muted">{message}</p>
          <Link
            href="/sell"
            className="mt-5 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            Back to selling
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
          <Link
            href="/sell"
            className="mt-5 rounded-md border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong"
          >
            Go to selling
          </Link>
        </>
      )}
    </div>
  );
}

export function VerifyContact() {
  return (
    <Suspense
      fallback={
        <div className="h-48 w-full max-w-sm animate-pulse rounded-lg bg-surface-muted" />
      }
    >
      <VerifyContactInner />
    </Suspense>
  );
}
