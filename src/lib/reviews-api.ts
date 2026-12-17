/**
 * Store reviews API — customer-submitted ratings.
 *
 * FYND has no checkout yet, so reviews are NOT purchase-verified — the
 * API never exposes a verification claim. One active review per
 * (store, customer) is enforced server-side; all authorization lives
 * in the backend.
 */

import { apiRequest } from "./api";
import { getStoredToken } from "./token-storage";

const auth = () => ({ token: getStoredToken() });

// ─── types ───────────────────────────────────────────────────────────

export interface StoreReview {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  createdAt: string;
  edited: boolean;
  customer: { name: string; avatarUrl: string | null };
  reply: {
    id: string;
    body: string;
    createdAt: string;
    edited: boolean;
  } | null;
}

/** GET /reviews/mine item — the public shape plus the store it targets. */
export interface MyStoreReview extends StoreReview {
  store?: { id: string; name: string; slug: string };
}

export interface StoreReviewSummary {
  /** Null when the store has no reviews — render "No reviews yet". */
  average: number | null;
  total: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export interface StoreReviewPage {
  items: StoreReview[];
  nextCursor: string | null;
}

export type ReviewSort = "newest" | "highest";

export type ReviewReportReason =
  | "FAKE_SPAM"
  | "HARASSMENT"
  | "PERSONAL_INFO"
  | "IRRELEVANT"
  | "CONFLICT_OF_INTEREST"
  | "COPYRIGHT"
  | "OTHER";

// ─── reviews ─────────────────────────────────────────────────────────

export function createStoreReview(payload: {
  storeId: string;
  rating: number;
  title?: string;
  body?: string;
}) {
  return apiRequest<{ review: StoreReview }>("/reviews", {
    method: "POST",
    body: payload,
    ...auth(),
  });
}

export function updateStoreReview(
  id: string,
  payload: { rating?: number; title?: string | null; body?: string | null },
) {
  return apiRequest<{ review: StoreReview }>(`/reviews/${id}`, {
    method: "PATCH",
    body: payload,
    ...auth(),
  });
}

export function deleteStoreReview(id: string) {
  return apiRequest<{ deleted: boolean }>(`/reviews/${id}`, {
    method: "DELETE",
    ...auth(),
  });
}

export function getMyStoreReviews() {
  return apiRequest<{ items: MyStoreReview[] }>("/reviews/mine", auth());
}

/** GET /reviews/store/:slug — public page, sorted newest|highest. */
export function getStoreReviews(
  slug: string,
  opts: { cursor?: string; limit?: number; sort?: ReviewSort } = {},
) {
  const params = new URLSearchParams();
  if (opts.cursor) params.set("cursor", opts.cursor);
  if (opts.limit) params.set("limit", String(opts.limit));
  if (opts.sort && opts.sort !== "newest") params.set("sort", opts.sort);
  const qs = params.toString();
  return apiRequest<StoreReviewPage>(
    `/reviews/store/${slug}${qs ? `?${qs}` : ""}`,
  );
}

/** GET /reviews/store/:slug/summary — public aggregate. */
export function getStoreReviewSummary(slug: string) {
  return apiRequest<{ summary: StoreReviewSummary }>(
    `/reviews/store/${slug}/summary`,
  );
}

// ─── vendor dashboard ────────────────────────────────────────────────

/** GET /reviews/vendor?storeId — reviews on an owned store. */
export function getVendorReviews(
  storeId: string,
  opts: { cursor?: string; limit?: number } = {},
) {
  const params = new URLSearchParams({ storeId });
  if (opts.cursor) params.set("cursor", opts.cursor);
  if (opts.limit) params.set("limit", String(opts.limit));
  return apiRequest<StoreReviewPage>(`/reviews/vendor?${params}`, auth());
}

/** GET /reviews/vendor/summary?storeId — aggregate for an owned store. */
export function getVendorReviewSummary(storeId: string) {
  return apiRequest<{ summary: StoreReviewSummary }>(
    `/reviews/vendor/summary?storeId=${encodeURIComponent(storeId)}`,
    auth(),
  );
}

// ─── vendor replies / reports ────────────────────────────────────────

export function createReviewReply(reviewId: string, body: string) {
  return apiRequest<{ reply: { id: string } }>(`/reviews/${reviewId}/replies`, {
    method: "POST",
    body: { body },
    ...auth(),
  });
}

export function updateReviewReply(replyId: string, body: string) {
  return apiRequest<{ reply: { id: string } }>(`/review-replies/${replyId}`, {
    method: "PATCH",
    body: { body },
    ...auth(),
  });
}

export function deleteReviewReply(replyId: string) {
  return apiRequest<{ deleted: boolean }>(`/review-replies/${replyId}`, {
    method: "DELETE",
    ...auth(),
  });
}

export function reportReview(
  reviewId: string,
  reason: ReviewReportReason,
  details?: string,
) {
  return apiRequest<{ report: { id: string } }>(`/reviews/${reviewId}/report`, {
    method: "POST",
    body: { reason, details },
    ...auth(),
  });
}
