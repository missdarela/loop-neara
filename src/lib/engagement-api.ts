/**
 * Engagement API client — reactions, comments, comment likes, pins,
 * saves and notifications over the backend engagement module.
 * Backend: backend/src/modules/engagement.
 */

import { apiRequest } from "./api";
import { getStoredToken } from "./token-storage";

async function apiRequestAuth<T>(
  path: string,
  options: Parameters<typeof apiRequest>[1] = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, token: getStoredToken() });
}

// ─── shared shapes ─────────────────────────────────────────────────────

export type EngagementTargetType = "creator_post" | "listing";

/** The five reactions, in spec order. */
export type ReactionType = "LOVE" | "BUYING" | "FIRE" | "SLAY" | "PERFECT";

export const REACTIONS: {
  type: ReactionType;
  emoji: string;
  label: string;
}[] = [
  { type: "LOVE", emoji: "💖", label: "Love" },
  { type: "BUYING", emoji: "🛒", label: "Totally buying this" },
  { type: "FIRE", emoji: "🔥", label: "Fire" },
  { type: "SLAY", emoji: "💅", label: "Slay" },
  { type: "PERFECT", emoji: "💯", label: "Perfect" },
];

export function reactionEmoji(type: ReactionType | null | undefined): string {
  return REACTIONS.find((r) => r.type === type)?.emoji ?? "💖";
}

export interface EngagementSummary {
  total: number;
  byType: Partial<Record<ReactionType, number>>;
  commentCount: number;
  /** Null for anonymous viewers. */
  viewer: { reaction: ReactionType | null; saved: boolean } | null;
}

export interface CommentItem {
  id: string;
  parentId: string | null;
  /** Null when the comment was deleted — render a placeholder. */
  body: string | null;
  likeCount: number;
  replyCount: number;
  pinned: boolean;
  edited: boolean;
  deleted: boolean;
  createdAt: string;
  author: {
    username: string | null;
    displayName: string;
    avatarUrl: string | null;
  } | null;
  viewer: { liked: boolean; isAuthor: boolean } | null;
}

export interface CommentsPage {
  comments: CommentItem[];
  isContentOwner: boolean;
  nextCursor: string | null;
}

export interface RepliesPage {
  comments: CommentItem[];
  nextCursor: string | null;
}

export interface SavedCard {
  kind: "creator_post" | "listing" | "unknown";
  /** Post/listing id — null on the impossible 'unknown' tombstone. */
  targetId: string | null;
  savedAt: string;
  available: boolean;
  url: string | null;
  title: string;
  subtitle: string | null;
  thumbnail: string | null;
  isVideo: boolean;
  price?: unknown;
  currency?: string;
  negotiable?: boolean;
}

export interface NotificationItem {
  id: string;
  type:
    | "REACTION"
    | "COMMENT"
    | "COMMENT_REPLY"
    | "COMMENT_LIKE"
    | "CREATOR_FOLLOW"
    | "REVIEW_RECEIVED";
  reactionType: ReactionType | null;
  actor: {
    username: string | null;
    displayName: string;
    avatarUrl: string | null;
  };
  /** Null when the content was deleted — render a muted row. */
  target: {
    kind:
      | "creator_post"
      | "listing"
      | "creator_profile"
      | "store_review";
    url: string;
  } | null;
  readAt: string | null;
  createdAt: string;
}

// ─── reactions ─────────────────────────────────────────────────────────

/** PUT /engagement/reactions — set/replace the caller's reaction. */
export async function setReaction(
  targetType: EngagementTargetType,
  targetId: string,
  type: ReactionType,
): Promise<EngagementSummary> {
  return apiRequestAuth("/engagement/reactions", {
    method: "PUT",
    body: { targetType, targetId, type },
  });
}

/** DELETE /engagement/reactions — remove the caller's reaction. */
export async function removeReaction(
  targetType: EngagementTargetType,
  targetId: string,
): Promise<EngagementSummary> {
  const qs = `?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}`;
  return apiRequestAuth(`/engagement/reactions${qs}`, { method: "DELETE" });
}

/** GET /engagement/summary — counts + viewer state (anonymous-safe). */
export async function getEngagementSummary(
  targetType: EngagementTargetType,
  targetId: string,
): Promise<EngagementSummary> {
  const qs = `?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}`;
  return apiRequestAuth(`/engagement/summary${qs}`);
}

/** POST /engagement/state — batch viewer state for a page of cards. */
export async function getEngagementState(input: {
  creatorPostIds?: string[];
  listingIds?: string[];
}): Promise<{
  reactions: Record<string, ReactionType>;
  saved: Record<string, true>;
}> {
  return apiRequestAuth("/engagement/state", { method: "POST", body: input });
}

// ─── comments ──────────────────────────────────────────────────────────

export async function getComments(
  targetType: EngagementTargetType,
  targetId: string,
  opts: { sort?: "top" | "newest"; cursor?: string; limit?: number } = {},
): Promise<CommentsPage> {
  const params = new URLSearchParams({ targetType, targetId });
  if (opts.sort) params.set("sort", opts.sort);
  if (opts.cursor) params.set("cursor", opts.cursor);
  if (opts.limit) params.set("limit", String(opts.limit));
  return apiRequestAuth(`/engagement/comments?${params}`);
}

export async function getReplies(
  commentId: string,
  cursor?: string,
): Promise<RepliesPage> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return apiRequestAuth(`/engagement/comments/${commentId}/replies${qs}`);
}

export async function createComment(input: {
  targetType: EngagementTargetType;
  targetId: string;
  body: string;
  parentId?: string;
}): Promise<{ comment: CommentItem }> {
  return apiRequestAuth("/engagement/comments", { method: "POST", body: input });
}

export async function updateComment(
  id: string,
  body: string,
): Promise<{ comment: CommentItem }> {
  return apiRequestAuth(`/engagement/comments/${id}`, {
    method: "PATCH",
    body: { body },
  });
}

export async function deleteComment(id: string): Promise<{ deleted: boolean }> {
  return apiRequestAuth(`/engagement/comments/${id}`, { method: "DELETE" });
}

export async function likeComment(id: string): Promise<{ liked: boolean }> {
  return apiRequestAuth(`/engagement/comments/${id}/like`, { method: "POST" });
}

export async function unlikeComment(id: string): Promise<{ liked: boolean }> {
  return apiRequestAuth(`/engagement/comments/${id}/like`, {
    method: "DELETE",
  });
}

export async function pinComment(id: string): Promise<{ pinned: boolean }> {
  return apiRequestAuth(`/engagement/comments/${id}/pin`, { method: "POST" });
}

export async function unpinComment(id: string): Promise<{ pinned: boolean }> {
  return apiRequestAuth(`/engagement/comments/${id}/pin`, { method: "DELETE" });
}

export async function reportComment(
  id: string,
  reason: "SPAM" | "HARASSMENT" | "INAPPROPRIATE" | "COPYRIGHT" | "OTHER",
  description?: string,
): Promise<{ reported: boolean }> {
  return apiRequestAuth(`/engagement/comments/${id}/report`, {
    method: "POST",
    body: { reason, description },
  });
}

// ─── saves ─────────────────────────────────────────────────────────────

export async function saveItem(
  targetType: EngagementTargetType,
  targetId: string,
): Promise<{ saved: boolean }> {
  return apiRequestAuth("/engagement/saves", {
    method: "POST",
    body: { targetType, targetId },
  });
}

export async function unsaveItem(
  targetType: EngagementTargetType,
  targetId: string,
): Promise<{ saved: boolean }> {
  const qs = `?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}`;
  return apiRequestAuth(`/engagement/saves${qs}`, { method: "DELETE" });
}

export async function getSavedItems(
  cursor?: string,
): Promise<{ items: SavedCard[]; nextCursor: string | null }> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return apiRequestAuth(`/engagement/saves${qs}`);
}

// ─── notifications ─────────────────────────────────────────────────────

export async function getNotifications(
  cursor?: string,
): Promise<{ items: NotificationItem[]; nextCursor: string | null }> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return apiRequestAuth(`/notifications${qs}`);
}

export async function getUnreadCount(): Promise<{ unread: number }> {
  return apiRequestAuth("/notifications/unread-count");
}

export async function markNotificationRead(
  id: string,
): Promise<{ read: boolean }> {
  return apiRequestAuth(`/notifications/${id}/read`, { method: "POST" });
}

export async function markAllNotificationsRead(): Promise<{
  updated: number;
}> {
  return apiRequestAuth("/notifications/read-all", { method: "POST" });
}
