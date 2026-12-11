/**
 * API-client tests for the engagement surface — verifies request
 * shapes, auth attachment, query encoding and the reaction metadata
 * table (five reactions in spec order).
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
import {
  REACTIONS,
  createComment,
  deleteComment,
  getComments,
  getEngagementState,
  getEngagementSummary,
  getNotifications,
  getReplies,
  getSavedItems,
  getUnreadCount,
  likeComment,
  markAllNotificationsRead,
  markNotificationRead,
  pinComment,
  reactionEmoji,
  removeReaction,
  reportComment,
  saveItem,
  setReaction,
  unlikeComment,
  unpinComment,
  unsaveItem,
  updateComment,
} from "./engagement-api";

const apiRequestMock = vi.mocked(apiRequest);

function lastCall() {
  const calls = apiRequestMock.mock.calls;
  return calls[calls.length - 1];
}

beforeEach(() => {
  vi.clearAllMocks();
  tokenMock.mockReturnValue("jwt-token-123");
});

describe("reaction metadata", () => {
  it("exposes the five reactions in spec order", () => {
    expect(REACTIONS.map((r) => r.type)).toEqual([
      "LOVE",
      "BUYING",
      "FIRE",
      "SLAY",
      "PERFECT",
    ]);
    expect(REACTIONS.map((r) => r.emoji)).toEqual([
      "💖",
      "🛒",
      "🔥",
      "💅",
      "💯",
    ]);
  });

  it('labels BUYING "Totally buying this" — purchase intent, not a cart', () => {
    expect(REACTIONS.find((r) => r.type === "BUYING")?.label).toBe(
      "Totally buying this",
    );
  });

  it("reactionEmoji maps types and falls back", () => {
    expect(reactionEmoji("FIRE")).toBe("🔥");
    expect(reactionEmoji(null)).toBe("💖");
  });
});

describe("reactions API", () => {
  it("setReaction PUTs the typed reaction", async () => {
    await setReaction("listing", "l1", "LOVE");
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/reactions");
    expect(opts?.method).toBe("PUT");
    expect(opts?.token).toBe("jwt-token-123");
    expect(opts?.body).toEqual({
      targetType: "listing",
      targetId: "l1",
      type: "LOVE",
    });
  });

  it("removeReaction DELETEs with target query params", async () => {
    await removeReaction("creator_post", "p1");
    const [path, opts] = lastCall();
    expect(path).toBe(
      "/engagement/reactions?targetType=creator_post&targetId=p1",
    );
    expect(opts?.method).toBe("DELETE");
  });

  it("getEngagementSummary hits the public summary endpoint", async () => {
    await getEngagementSummary("listing", "l1");
    expect(lastCall()[0]).toBe(
      "/engagement/summary?targetType=listing&targetId=l1",
    );
  });

  it("getEngagementState batches both content kinds", async () => {
    await getEngagementState({
      creatorPostIds: ["c1", "c2"],
      listingIds: ["l1"],
    });
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/state");
    expect(opts?.body).toEqual({
      creatorPostIds: ["c1", "c2"],
      listingIds: ["l1"],
    });
  });
});

describe("comments API", () => {
  it("getComments encodes target + sort + cursor", async () => {
    await getComments("creator_post", "p1", {
      sort: "newest",
      cursor: "cur 1",
      limit: 20,
    });
    const path = lastCall()[0];
    expect(path).toContain("targetType=creator_post");
    expect(path).toContain("targetId=p1");
    expect(path).toContain("sort=newest");
    expect(path).toContain(`cursor=${new URLSearchParams({ c: "cur 1" }).toString().slice(2)}`);
    expect(path).toContain("limit=20");
  });

  it("getReplies forwards an optional cursor", async () => {
    await getReplies("c1", "abc");
    expect(lastCall()[0]).toBe("/engagement/comments/c1/replies?cursor=abc");
    await getReplies("c1");
    expect(lastCall()[0]).toBe("/engagement/comments/c1/replies");
  });

  it("createComment POSTs body + optional parentId", async () => {
    await createComment({
      targetType: "listing",
      targetId: "l1",
      body: "Nice!",
      parentId: "c9",
    });
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/comments");
    expect(opts?.method).toBe("POST");
    expect(opts?.body).toEqual({
      targetType: "listing",
      targetId: "l1",
      body: "Nice!",
      parentId: "c9",
    });
  });

  it("updateComment PATCHes the new body", async () => {
    await updateComment("c1", "edited text");
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/comments/c1");
    expect(opts?.method).toBe("PATCH");
    expect(opts?.body).toEqual({ body: "edited text" });
  });

  it("deleteComment DELETEs the comment", async () => {
    await deleteComment("c1");
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/comments/c1");
    expect(opts?.method).toBe("DELETE");
  });

  it("like/unlike toggle the like subresource", async () => {
    await likeComment("c1");
    expect(lastCall()).toEqual([
      "/engagement/comments/c1/like",
      expect.objectContaining({ method: "POST" }),
    ]);
    await unlikeComment("c1");
    expect(lastCall()).toEqual([
      "/engagement/comments/c1/like",
      expect.objectContaining({ method: "DELETE" }),
    ]);
  });

  it("pin/unpin toggle the pin subresource", async () => {
    await pinComment("c1");
    expect(lastCall()).toEqual([
      "/engagement/comments/c1/pin",
      expect.objectContaining({ method: "POST" }),
    ]);
    await unpinComment("c1");
    expect(lastCall()).toEqual([
      "/engagement/comments/c1/pin",
      expect.objectContaining({ method: "DELETE" }),
    ]);
  });

  it("reportComment POSTs a reason + optional description", async () => {
    await reportComment("c1", "SPAM", "obvious bot");
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/comments/c1/report");
    expect(opts?.method).toBe("POST");
    expect(opts?.body).toEqual({ reason: "SPAM", description: "obvious bot" });
  });
});

describe("saves API", () => {
  it("saveItem POSTs the target", async () => {
    await saveItem("creator_post", "p1");
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/saves");
    expect(opts?.body).toEqual({
      targetType: "creator_post",
      targetId: "p1",
    });
  });

  it("unsaveItem DELETEs with target query params", async () => {
    await unsaveItem("listing", "l1");
    const [path, opts] = lastCall();
    expect(path).toBe("/engagement/saves?targetType=listing&targetId=l1");
    expect(opts?.method).toBe("DELETE");
  });

  it("getSavedItems pages with a cursor", async () => {
    await getSavedItems("xyz");
    expect(lastCall()[0]).toBe("/engagement/saves?cursor=xyz");
    await getSavedItems();
    expect(lastCall()[0]).toBe("/engagement/saves");
  });
});

describe("notifications API", () => {
  it("getNotifications pages with a cursor", async () => {
    await getNotifications("xyz");
    expect(lastCall()[0]).toBe("/notifications?cursor=xyz");
  });

  it("getUnreadCount hits the badge endpoint", async () => {
    await getUnreadCount();
    expect(lastCall()[0]).toBe("/notifications/unread-count");
  });

  it("markNotificationRead POSTs the read action", async () => {
    await markNotificationRead("n1");
    expect(lastCall()).toEqual([
      "/notifications/n1/read",
      expect.objectContaining({ method: "POST" }),
    ]);
  });

  it("markAllNotificationsRead POSTs read-all", async () => {
    await markAllNotificationsRead();
    expect(lastCall()).toEqual([
      "/notifications/read-all",
      expect.objectContaining({ method: "POST" }),
    ]);
  });

  it("all notification calls attach the stored JWT", async () => {
    await getNotifications();
    await getUnreadCount();
    for (const call of apiRequestMock.mock.calls) {
      expect(call[1]?.token).toBe("jwt-token-123");
    }
  });
});
