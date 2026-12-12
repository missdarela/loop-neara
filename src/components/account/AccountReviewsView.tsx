"use client";

/**
 * /account/reviews — the shopper's submitted reviews with edit and
 * delete. Reviews are customer-submitted experiences; there is no
 * purchase-confirmation flow on FYND.
 */

import { useCallback, useEffect, useState } from "react";
import { Trash } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { ReviewForm, Stars } from "@/components/reviews/ReviewForm";
import {
  deleteStoreReview,
  getMyStoreReviews,
  updateStoreReview,
  type MyStoreReview,
} from "@/lib/reviews-api";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function AccountReviewsView() {
  const [mine, setMine] = useState<MyStoreReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const m = await getMyStoreReviews();
      setMine(m.items);
    } catch {
      setError("Could not load your reviews — try again.");
    }
  }, []);

  // Deferred — load sets state, which is not allowed synchronously
  // inside an effect body.
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);

  const remove = async (id: string) => {
    setDeleting(id);
    setError(null);
    try {
      await deleteStoreReview(id);
      setMine((m) => m?.filter((r) => r.id !== id) ?? null);
      setConfirmingDelete(null);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Could not delete — try again.",
      );
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-xl font-semibold text-foreground">Your reviews</h1>
      <p className="mt-1 text-sm text-muted">
        Ratings and reviews you&rsquo;ve shared about stores — they help
        other shoppers and build each store&rsquo;s reputation.
      </p>

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      {mine === null && !error ? (
        <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading reviews">
          <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
          <div className="h-20 animate-pulse rounded-xl bg-surface-muted" />
        </div>
      ) : mine && mine.length === 0 ? (
        <p className="mt-6 text-sm text-muted">
          You haven&rsquo;t written any reviews yet. Visit a store page
          and tap &ldquo;Rate this store&rdquo; to share your experience.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {mine?.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Stars rating={r.rating} />
                  <span className="text-sm font-medium text-foreground">
                    {r.store?.name}
                  </span>
                </div>
                {editing !== r.id && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setEditing(r.id)}
                      className="text-xs font-medium text-muted transition-colors hover:text-foreground"
                    >
                      Edit
                    </button>
                    {confirmingDelete === r.id ? (
                      <span className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => void remove(r.id)}
                          disabled={deleting === r.id}
                          className="font-semibold text-danger transition-colors hover:underline disabled:opacity-60"
                        >
                          {deleting === r.id ? "Deleting…" : "Confirm delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingDelete(null)}
                          className="text-muted hover:text-foreground"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(r.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-danger"
                      >
                        <Trash size={12} aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {formatDate(r.createdAt)}
              </p>
              {editing === r.id ? (
                <ReviewForm
                  initialRating={r.rating}
                  initialTitle={r.title ?? ""}
                  initialBody={r.body ?? ""}
                  submitLabel="Save changes"
                  onCancel={() => setEditing(null)}
                  onSubmit={async ({ rating, title, body }) => {
                    await updateStoreReview(r.id, {
                      rating,
                      title: title || null,
                      body: body || null,
                    });
                    setEditing(null);
                    await load();
                  }}
                />
              ) : (
                <>
                  {r.title && (
                    <p className="mt-2 text-sm font-semibold text-foreground">
                      {r.title}
                    </p>
                  )}
                  {r.body && (
                    <p className="mt-1 text-sm text-muted">{r.body}</p>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
