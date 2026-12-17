/**
 * API-client tests for the admin moderation surface — endpoint paths,
 * query building, auth attachment, and request bodies.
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
  applyModerationAction,
  decideModerationAppeal,
  decideModerationReport,
  getModerationReportDetail,
  listModerationActions,
  listModerationAppeals,
  listModerationReports,
  listMyAppeals,
  submitAppeal,
} from "./moderation-api";

const apiRequestMock = vi.mocked(apiRequest);

describe("moderation API client", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenMock.mockReturnValue("jwt-token-123");
  });

  it("builds the report queue query string and attaches auth", async () => {
    await listModerationReports({
      status: "OPEN",
      type: "LISTING",
      severity: "HIGH",
      limit: 25,
      offset: 50,
    });
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/admin/moderation/reports?status=OPEN&type=LISTING&severity=HIGH&limit=25&offset=50",
    );
    expect(apiRequestMock.mock.calls[0][1]?.token).toBe("jwt-token-123");
  });

  it("omits empty filters from the queue query", async () => {
    await listModerationReports({});
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/admin/moderation/reports",
    );
  });

  it("fetches report detail by kind and id", async () => {
    await getModerationReportDetail("CREATOR_POST", "post-9");
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/admin/moderation/reports/CREATOR_POST/post-9",
    );
  });

  it("posts report decisions to the kind-scoped endpoint", async () => {
    await decideModerationReport("USER", "u-1", "escalate", "needs review");
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/admin/moderation/reports/USER/u-1/escalate",
    );
    expect(apiRequestMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: { note: "needs review" },
      token: "jwt-token-123",
    });
  });

  it("posts enforcement actions with the full payload", async () => {
    await applyModerationAction({
      actionType: "USER_SUSPENDED",
      targetType: "USER",
      targetId: "u-1",
      reason: "repeat harassment",
      sourceReportType: "CONTENT",
      sourceReportId: "r-1",
      resolveReport: true,
    });
    expect(apiRequestMock.mock.calls[0][0]).toBe("/admin/moderation/actions");
    expect(apiRequestMock.mock.calls[0][1]?.body).toMatchObject({
      actionType: "USER_SUSPENDED",
      targetType: "USER",
      targetId: "u-1",
      reason: "repeat harassment",
      sourceReportType: "CONTENT",
      sourceReportId: "r-1",
      resolveReport: true,
    });
  });

  it("builds the audit-log query with cursor pagination", async () => {
    await listModerationActions({
      targetType: "LISTING",
      targetId: "l-1",
      limit: 10,
      cursor: "cur-1",
    });
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/admin/moderation/actions?targetType=LISTING&targetId=l-1&limit=10&cursor=cur-1",
    );
  });

  it("lists and decides appeals", async () => {
    await listModerationAppeals({ status: "PENDING", limit: 20 });
    expect(apiRequestMock.mock.calls[0][0]).toBe(
      "/admin/moderation/appeals?status=PENDING&limit=20",
    );

    await decideModerationAppeal("ap-1", "GRANTED", "ok");
    expect(apiRequestMock.mock.calls[1][0]).toBe(
      "/admin/moderation/appeals/ap-1/decision",
    );
    expect(apiRequestMock.mock.calls[1][1]?.body).toEqual({
      decision: "GRANTED",
      note: "ok",
    });
  });

  it("user-facing appeal endpoints carry auth", async () => {
    await submitAppeal({ actionId: "ma-1", reason: "please review" });
    expect(apiRequestMock.mock.calls[0][0]).toBe("/moderation/appeals");
    expect(apiRequestMock.mock.calls[0][1]?.token).toBe("jwt-token-123");

    await listMyAppeals();
    expect(apiRequestMock.mock.calls[1][0]).toBe("/moderation/appeals/mine");
  });
});
