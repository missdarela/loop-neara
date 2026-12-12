"use client";

/**
 * /dashboard/reviews — the vendor's review inbox, scoped to the
 * dashboard's selected store. Vendors can read feedback and publish,
 * edit, or delete their ONE public reply per review; customer reviews
 * themselves are never editable here.
 */

import { useCallback, useEffect, useState } from "react";
import { ChatCircleText } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { Stars } from "@/components/reviews/ReviewForm";
import { useVendorDashboard } from "./VendorDashboardContext";
import {
  createReviewReply,
  deleteReviewReply,
  getVendorReviews,
  getVendorReviewSummary,
  updateReviewReply,
  type StoreReview,
  type StoreReviewSummary,
} from "@/lib/reviews-api";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Reply editor — create, edit, and delete in one small form. */
function ReplyEditor({
  initial = "",
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  onSubmit: (body: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!body.trim()) {
      setError("Write a reply first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(body.trim());
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Could not save — try again.",
      );
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        rows={3}
        placeholder="Write a public response to this review"
        className="w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
        aria-label="Your public reply"
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy}
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {busy ? "Saving…" : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-md px-3 py-1.5 text-xs text-muted transition-colors hover:text-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export function DashboardReviews() {
  const { stores, activeStoreId } = useVendorDashboard();
  const storeId = activeStoreId ?? stores[0]?.id ?? null;
  const storeName = stores.find((s) => s.id === storeId)?.name;

  const [summary, setSummary] = useState<StoreReviewSummary | null>(null);
  const [items, setItems] = useState<StoreReview[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [confirmingReplyDelete, setConfirmingReplyDelete] = useState<string | null>(null);
  const [deletingReply, setDeletingReply] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    Promise.all([
      getVendorReviewSummary(storeId),
      getVendorReviews(storeId, { limit: 10 }),
    ])
      .then(([s, page]) => {
        if (cancelled) return;
        setSummary(s.summary);
        setItems(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load reviews — try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [storeId, reloadTick]);

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  const loadMore = async () => {
    if (!storeId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getVendorReviews(storeId, { cursor: nextCursor });
      setItems((prev) => [
        ...(prev ?? []),
        ...page.items.filter((i) => !prev?.some((p) => p.id === i.id)),
      ]);
      setNextCursor(page.nextCursor);
    } catch {
      // Keep loaded items; the button retries.
    } finally {
      setLoadingMore(false);
    }
  };

  const removeReply = async (replyId: string) => {
    setDeletingReply(replyId);
    try {
      await deleteReviewReply(replyId);
      setConfirmingReplyDelete(null);
      reload();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : "Could not delete — try again.",
      );
    } finally {
      setDeletingReply(null);
    }
  };

  if (!storeId) {
    return (
      <p className="text-sm text-muted">
        Create a store first to receive customer reviews.
      </p>
    );
  }

  return (
    <div className="max-w-3xl">
      <h1 className="text-xl font-semibold text-foreground">Reviews</h1>
      <p className="mt-1 text-sm text-muted">
        Customer reviews for {storeName ?? "your store"} — you can reply
        publicly once per review.
      </p>

      {error && <p className="mt-4 text-sm text-danger">{error}</p>}

      {summary !== null && (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
          {summary.total === 0 ? (
            <p className="text-sm text-muted">
              No reviews yet — reviews customers write on your public
              store page appear here.
            </p>
          ) : (
            <>
              <span className="text-2xl font-bold text-foreground">
                {summary.average?.toFixed(1)}
              </span>
              <div>
                <Stars rating={Math.round(summary.average ?? 0)} size={16} />
                <p className="mt-0.5 text-xs text-muted">
                  {summary.total} review{summary.total === 1 ? "" : "s"}
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {items === null && !error ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading reviews">
          <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
          <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
        </div>
      ) : (
        <ul className="mt-4 space-y-4">
          {items?.map((r) => (
            <li
              key={r.id}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars rating={r.rating} />
                <span className="text-sm font-medium text-foreground">
                  {r.customer.name}
                </span>
                <span className="text-xs text-muted">
                  {formatDate(r.createdAt)}
                  {r.edited ? " · edited" : ""}
                </span>
              </div>
              {r.title && (
                <p className="mt-2 text-sm font-semibold text-foreground">
                  {r.title}
                </p>
              )}
              {r.body && <p className="mt-1 text-sm text-muted">{r.body}</p>}

              {r.reply && replyingTo !== r.id ? (
                <div className="mt-3 rounded-lg border-l-2 border-accent bg-surface-muted px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">
                      Your response{r.reply.edited ? " · edited" : ""}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setReplyingTo(r.id)}
                        className="text-xs font-medium text-muted transition-colors hover:text-foreground"
                      >
                        Edit
                      </button>
                      {confirmingReplyDelete === r.reply.id ? (
                        <span className="flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => void removeReply(r.reply!.id)}
                            disabled={deletingReply === r.reply.id}
                            className="font-semibold text-danger hover:underline disabled:opacity-60"
                          >
                            {deletingReply === r.reply.id
                              ? "Deleting…"
                              : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingReplyDelete(null)}
                            className="text-muted hover:text-foreground"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmingReplyDelete(r.reply!.id)
                          }
                          className="text-xs font-medium text-muted transition-colors hover:text-danger"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-0.5 text-sm text-muted">{r.reply.body}</p>
                </div>
              ) : replyingTo === r.id ? (
                <ReplyEditor
                  initial={r.reply?.body ?? ""}
                  submitLabel={r.reply ? "Save reply" : "Publish reply"}
                  onCancel={() => setReplyingTo(null)}
                  onSubmit={async (body) => {
                    if (r.reply) {
                      await updateReviewReply(r.reply.id, body);
                    } else {
                      await createReviewReply(r.id, body);
                    }
                    setReplyingTo(null);
                    reload();
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setReplyingTo(r.id)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-accent px-3 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft"
                >
                  <ChatCircleText size={14} aria-hidden="true" />
                  Reply publicly
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {nextCursor && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mx-auto mt-4 block rounded-full border border-border bg-surface-muted px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong disabled:opacity-60"
        >
          {loadingMore ? "Loading…" : "Show more reviews"}
        </button>
      )}
    </div>
  );
}
