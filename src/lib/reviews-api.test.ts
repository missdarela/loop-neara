/**
 * API-client tests for store reviews — endpoints, auth attachment,
 * sort/cursor query building, and payload forwarding.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({
  API_URL: "http://localhost:4000/api",
  ApiError: class ApiError extends Error {
    constructor(
      public status: number,
      message: string,
    ) {
      super(message);
    }
  },
  apiRequest: vi.fn(async (_path: string, options?: { body?: unknown }) => ({
    __path: _path,
    __options: options,
  })),
}));

const tokenMock = vi.fn<() => string | null>(() => "jwt-token-123");
vi.mock("./token-storage", () => ({
  getStoredToken: () => tokenMock(),
}));

import { apiRequest } from "./api";
import {
  createStoreReview,
  deleteReviewReply,
  deleteStoreReview,
  getMyStoreReviews,
  getStoreReviews,
  getStoreReviewSummary,
  getVendorReviews,
  getVendorReviewSummary,
  updateStoreReview,
} from "./reviews-api";

const apiRequestMock = vi.mocked(apiRequest);

describe("store reviews API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenMock.mockReturnValue("jwt-token-123");
  });

  it("public store reads carry no auth token", async () => {
    await getStoreReviewSummary("my-store");
    await getStoreReviews("my-store", { cursor: "abc", limit: 10 });
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/reviews/store/my-store/summary",
    );
    expect(apiRequestMock.mock.calls[0][1]?.token).toBeUndefined();
    expect(apiRequestMock.mock.calls[1][0]).toBe(
      "/reviews/store/my-store?cursor=abc&limit=10",
    );
  });

  it("sort=highest is forwarded; default sort is omitted", async () => {
    await getStoreReviews("s", { sort: "highest" });
    await getStoreReviews("s", { sort: "newest" });
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/reviews/store/s?sort=highest",
    );
    expect(apiRequestMock.mock.calls[1][0]).toBe("/reviews/store/s");
  });

  it("create/update/delete forward the right method + payload", async () => {
    await createStoreReview({ storeId: "s1", rating: 4, title: "Good" });
    await updateStoreReview("r1", { rating: 2, title: null });
    await deleteStoreReview("r1");
    const [a, b, c] = apiRequestMock.mock.calls;
    expect(a[0]).toBe("/reviews");
    expect(a[1]).toMatchObject({
      method: "POST",
      token: "jwt-token-123",
      body: { storeId: "s1", rating: 4, title: "Good" },
    });
    expect(b[0]).toBe("/reviews/r1");
    expect(b[1]).toMatchObject({
      method: "PATCH",
      body: { rating: 2, title: null },
    });
    expect(c[0]).toBe("/reviews/r1");
    expect(c[1]?.method).toBe("DELETE");
  });

  it("vendor endpoints scope by storeId with auth", async () => {
    await getVendorReviews("s1", { cursor: "x" });
    await getVendorReviewSummary("s1");
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/reviews/vendor?storeId=s1&cursor=x",
    );
    expect(apiRequestMock.mock.calls[1][0]).toBe(
      "/reviews/vendor/summary?storeId=s1",
    );
    expect(apiRequestMock.mock.calls[0][1]?.token).toBe("jwt-token-123");
  });

  it("mine + reply delete use the right endpoints", async () => {
    await getMyStoreReviews();
    await deleteReviewReply("rep1");
    expect(apiRequestMock.mock.calls[0][0]).toBe("/reviews/mine");
    expect(apiRequestMock.mock.calls[1][0]).toBe("/review-replies/rep1");
    expect(apiRequestMock.mock.calls[1][1]?.method).toBe("DELETE");
  });
});
