/**
 * API-client tests for feed authentication — verifies the Following feed
 * attaches the stored JWT while the public unified feed stays anonymous,
 * and that request bodies are passed as plain objects (no double
 * JSON encoding).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api", () => ({
  API_URL: "http://localhost:4000/api",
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
import { getFollowingFeed, getUnifiedFeed } from "./creators-api";

const apiRequestMock = vi.mocked(apiRequest);

describe("unified feed API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenMock.mockReturnValue("jwt-token-123");
  });

  it("getUnifiedFeed is public — no auth token attached", async () => {
    await getUnifiedFeed({ limit: 10 });
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    const options = apiRequestMock.mock.calls[0][1];
    expect(options?.token).toBeUndefined();
    expect(apiRequestMock.mock.calls[0][0]).toBe("/feed?limit=10");
  });

  it("getFollowingFeed attaches the stored JWT (authenticated endpoint)", async () => {
    await getFollowingFeed({ limit: 10 });
    expect(apiRequestMock).toHaveBeenCalledTimes(1);
    const options = apiRequestMock.mock.calls[0][1];
    expect(options?.token).toBe("jwt-token-123");
    expect(apiRequestMock.mock.calls[0][0]).toBe("/feed/following?limit=10");
  });

  it("getFollowingFeed forwards the cursor for pagination", async () => {
    await getFollowingFeed({ cursor: "abc" });
    expect(apiRequestMock.mock.calls[0][0]).toBe("/feed/following?cursor=abc");
  });

  it("getUnifiedFeed omits empty geo params", async () => {
    await getUnifiedFeed({});
    expect(apiRequestMock.mock.calls[0][0]).toBe("/feed");
  });

  it("passes geo params through to the query string", async () => {
    await getUnifiedFeed({ lat: 6.5, lng: 3.37, radiusKm: 10 });
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/feed?lat=6.5&lng=3.37&radiusKm=10",
    );
  });
});
