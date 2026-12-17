"use client";

/**
 * Store rating summary + review list — public surface on the store
 * profile. Reviews are customer-submitted experiences; FYND does not
 * verify purchases, so nothing here claims verification. Authenticated
 * shoppers get a "Rate this Store" action; the store owner never sees
 * review-writing controls for their own store.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Flag,
  Star,
  Storefront,
  Trash,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthContext";
import { ReviewForm, Stars } from "@/components/reviews/ReviewForm";
import {
  createStoreReview,
  deleteStoreReview,
  getMyStoreReviews,
  getStoreReviews,
  getStoreReviewSummary,
  reportReview,
  updateStoreReview,
  type MyStoreReview,
  type ReviewReportReason,
  type ReviewSort,
  type StoreReview,
  type StoreReviewSummary,
} from "@/lib/reviews-api";

const REPORT_REASONS: { value: ReviewReportReason; label: string }[] = [
  { value: "FAKE_SPAM", label: "Spam or fake review" },
  { value: "HARASSMENT", label: "Harassment or abuse" },
  { value: "PERSONAL_INFO", label: "Personal information" },
  { value: "IRRELEVANT", label: "Irrelevant content" },
  { value: "CONFLICT_OF_INTEREST", label: "Conflict of interest" },
  { value: "COPYRIGHT", label: "Copyright or IP infringement" },
  { value: "OTHER", label: "Other" },
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function StoreReviews({
  slug,
  storeId,
}: {
  slug: string;
  storeId: string;
}) {
  const { status } = useAuth();
  const [summary, setSummary] = useState<StoreReviewSummary | null>(null);
  const [items, setItems] = useState<StoreReview[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [sort, setSort] = useState<ReviewSort>("newest");
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [myReview, setMyReview] = useState<MyStoreReview | null>(null);
  const [writing, setWriting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ReviewReportReason | "">("");
  const [reportDetails, setReportDetails] = useState("");
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  // Public page + summary; refetches when the sort changes.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getStoreReviewSummary(slug),
      getStoreReviews(slug, { limit: 10, sort }),
    ])
      .then(([s, page]) => {
        if (cancelled) return;
        setSummary(s.summary);
        setItems(page.items);
        setNextCursor(page.nextCursor);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, sort, reloadTick]);

  // The viewer's own review — used to offer edit/delete instead of a
  // duplicate. Anonymous users skip the call entirely.
  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    getMyStoreReviews()
      .then(({ items }) => {
        if (cancelled) return;
        setMyReview(items.find((r) => r.store?.slug === slug) ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status, slug, reloadTick]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getStoreReviews(slug, { cursor: nextCursor, sort });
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

  const removeMine = async () => {
    if (!myReview) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteStoreReview(myReview.id);
      setMyReview(null);
      setConfirmingDelete(false);
      reload();
    } catch (e) {
      setActionError(
        e instanceof ApiError ? e.message : "Could not delete. Try again.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const closeReport = () => {
    setReportingId(null);
    setReportReason("");
    setReportDetails("");
  };

  const submitReport = async () => {
    if (!reportingId || !reportReason) return;
    try {
      await reportReview(
        reportingId,
        reportReason,
        reportDetails.trim() || undefined,
      );
      setReportedIds((s) => new Set(s).add(reportingId));
    } catch {
      // Already-reported or transient — the UI still records intent.
      setReportedIds((s) => new Set(s).add(reportingId));
    } finally {
      closeReport();
    }
  };

  return (
    <section aria-label="Store rating and reviews" className="border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">
          Customer reviews
        </h2>
        <div className="flex items-center gap-3">
          {summary !== null && summary.total > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-muted">
              Sort
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as ReviewSort)}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-accent focus:outline-none"
                aria-label="Sort reviews"
              >
                <option value="newest">Newest first</option>
                <option value="highest">Highest rated</option>
              </select>
            </label>
          )}
          {status === "authenticated" && !myReview && !writing && (
            <button
              type="button"
              onClick={() => setWriting(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              <Star size={14} weight="fill" aria-hidden="true" />
              Rate this store
            </button>
          )}
          {status === "unauthenticated" && (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
            >
              Log in to rate this store
            </Link>
          )}
        </div>
      </div>

      {/* The viewer's own review — edit instead of duplicating. */}
      {status === "authenticated" && myReview && !writing && (
        <div className="mt-4 rounded-xl border border-accent/40 bg-accent-soft/40 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Stars rating={myReview.rating} />
              <span className="text-xs font-medium text-foreground">
                Your review
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setWriting(true)}
                className="text-xs font-medium text-muted transition-colors hover:text-foreground"
              >
                Edit
              </button>
              {confirmingDelete ? (
                <span className="flex items-center gap-2 text-xs">
                  <span className="text-muted">Delete your review?</span>
                  <button
                    type="button"
                    onClick={() => void removeMine()}
                    disabled={deleting}
                    className="font-semibold text-danger transition-colors hover:underline disabled:opacity-60"
                  >
                    {deleting ? "Deleting…" : "Yes, delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="text-muted hover:text-foreground"
                  >
                    Keep it
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-danger"
                >
                  <Trash size={12} aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          </div>
          {myReview.title && (
            <p className="mt-2 text-sm font-semibold text-foreground">
              {myReview.title}
            </p>
          )}
          {myReview.body && (
            <p className="mt-1 text-sm text-muted">{myReview.body}</p>
          )}
          {actionError && (
            <p className="mt-2 text-xs text-danger">{actionError}</p>
          )}
        </div>
      )}

      {writing && status === "authenticated" && (
        <ReviewForm
          initialRating={myReview?.rating ?? 0}
          initialTitle={myReview?.title ?? ""}
          initialBody={myReview?.body ?? ""}
          submitLabel={myReview ? "Save changes" : "Publish review"}
          onCancel={() => setWriting(false)}
          onSubmit={async ({ rating, title, body }) => {
            if (myReview) {
              await updateStoreReview(myReview.id, {
                rating,
                title: title || null,
                body: body || null,
              });
            } else {
              await createStoreReview({
                storeId,
                rating,
                ...(title ? { title } : {}),
                ...(body ? { body } : {}),
              });
            }
            setWriting(false);
            reload();
          }}
        />
      )}

      {failed ? (
        <p className="mt-3 text-sm text-muted">
          Reviews couldn&rsquo;t be loaded right now.
        </p>
      ) : summary === null || items === null ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading reviews">
          <div className="h-16 animate-pulse rounded-xl bg-surface-muted" />
          <div className="h-24 animate-pulse rounded-xl bg-surface-muted" />
        </div>
      ) : summary.total === 0 ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-6">
          <Storefront size={20} className="shrink-0 text-muted" aria-hidden="true" />
          <p className="text-sm text-muted">
            No reviews yet. Be the first to share your experience.
          </p>
        </div>
      ) : (
        <>
          {/* Rating summary — computed only from eligible reviews. */}
          <div className="mt-4 flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:gap-8">
            <div className="flex items-center gap-3">
              <span className="text-3xl font-bold text-foreground">
                {summary.average?.toFixed(1)}
              </span>
              <div>
                <Stars rating={Math.round(summary.average ?? 0)} size={16} />
                <p className="mt-0.5 text-xs text-muted">
                  {summary.total} review{summary.total === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = summary.distribution[star] ?? 0;
                const pct =
                  summary.total === 0 ? 0 : (count / summary.total) * 100;
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-3 text-muted">{star}</span>
                    <Star size={10} weight="fill" className="text-muted" aria-hidden="true" />
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-6 text-right text-muted">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review list — vendor replies are visually distinct. */}
          <ul className="mt-4 space-y-4">
            {items.map((r) => (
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
                  {status === "authenticated" &&
                    myReview?.id !== r.id &&
                    (reportedIds.has(r.id) ? (
                      <span className="ml-auto text-xs text-muted">
                        Reported
                      </span>
                    ) : reportingId === r.id ? (
                      <span className="ml-auto flex flex-col items-end gap-1.5">
                        <span className="flex items-center gap-1.5">
                          <select
                            autoFocus
                            value={reportReason}
                            onChange={(e) =>
                              setReportReason(
                                e.target.value as ReviewReportReason | "",
                              )
                            }
                            className="rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-accent focus:outline-none"
                            aria-label="Report reason"
                          >
                            <option value="" disabled>
                              Report reason…
                            </option>
                            {REPORT_REASONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={closeReport}
                            className="text-xs text-muted hover:text-foreground"
                          >
                            Cancel
                          </button>
                        </span>
                        {reportReason && (
                          <span className="flex w-56 flex-col gap-1.5">
                            <textarea
                              value={reportDetails}
                              onChange={(e) => setReportDetails(e.target.value)}
                              maxLength={500}
                              rows={2}
                              placeholder="Details (optional)"
                              aria-label="Report details"
                              className="w-full resize-none rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-accent focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void submitReport()}
                              className="self-end rounded-md bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
                            >
                              Submit report
                            </button>
                          </span>
                        )}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setReportingId(r.id)}
                        className="ml-auto inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-foreground"
                      >
                        <Flag size={12} aria-hidden="true" />
                        Report
                      </button>
                    ))}
                </div>
                {r.title && (
                  <p className="mt-2 text-sm font-semibold text-foreground">
                    {r.title}
                  </p>
                )}
                {r.body && (
                  <p className="mt-1 text-sm text-muted">{r.body}</p>
                )}
                {r.reply && (
                  <div className="mt-3 rounded-lg border-l-2 border-accent bg-surface-muted px-3 py-2">
                    <p className="text-xs font-semibold text-foreground">
                      Response from the store
                      {r.reply.edited ? " · edited" : ""}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">{r.reply.body}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>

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
        </>
      )}
    </section>
  );
}
