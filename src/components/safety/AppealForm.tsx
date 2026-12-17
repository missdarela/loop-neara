"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  listMyAppeals,
  submitAppeal,
  type AppealStatus,
} from "@/lib/moderation-api";
import { getStoredToken } from "@/lib/token-storage";

interface MyAppeal {
  id: string;
  reason: string;
  status: AppealStatus;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

const STATUS_LABEL: Record<AppealStatus, string> = {
  PENDING: "Pending review",
  GRANTED: "Granted",
  DENIED: "Denied",
};

/**
 * User-facing appeal form — reachable at /appeal without the usual
 * account guards so a suspended user (whose token only works on the
 * appeals endpoints) can still file and track an appeal.
 */
export function AppealForm() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [appeals, setAppeals] = useState<MyAppeal[] | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await listMyAppeals();
      setAppeals(res.items as MyAppeal[]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setToken(null);
      } else {
        setError(
          err instanceof ApiError ? err.message : "Couldn't load appeals.",
        );
      }
    }
  }, []);

  useEffect(() => {
    // Deferred — setToken is synchronous setState, which
    // set-state-in-effect rejects.
    queueMicrotask(() => {
      const t = getStoredToken();
      setToken(t);
      if (t) void load();
    });
  }, [load]);

  const submit = async () => {
    const trimmed = reason.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await submitAppeal({ reason: trimmed });
      setReason("");
      setMessage("Appeal submitted — our team will review it.");
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Couldn't submit appeal.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (token === undefined) {
    return <p className="text-sm text-muted">Loading…</p>;
  }

  if (token === null) {
    return (
      <div className="space-y-3 text-sm text-muted">
        <p>You need to be signed in to file an appeal.</p>
        <Link href="/login" className="text-accent hover:text-accent-hover">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">File an appeal</h2>
        <p className="text-sm text-muted">
          If your account was suspended or content was removed, explain why
          the decision should be reviewed.
        </p>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={5}
          maxLength={2000}
          placeholder="Describe what happened and why the decision should be reconsidered…"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={submitting || !reason.trim()}
          className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Submitting…" : "Submit appeal"}
        </button>
        {message && <p className="text-sm text-green-600">{message}</p>}
        {error && <p className="text-sm text-red-500">{error}</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Your appeals</h2>
        {appeals === null ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : appeals.length === 0 ? (
          <p className="text-sm text-muted">No appeals yet.</p>
        ) : (
          <ul className="space-y-3">
            {appeals.map((a) => (
              <li
                key={a.id}
                className="rounded-xl border border-border p-4 text-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-medium">{STATUS_LABEL[a.status]}</span>
                  <span className="text-xs text-muted">
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-1 text-muted">{a.reason}</p>
                {a.decisionNote && (
                  <p className="mt-2 text-muted">
                    <span className="font-medium">Decision note:</span>{" "}
                    {a.decisionNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
