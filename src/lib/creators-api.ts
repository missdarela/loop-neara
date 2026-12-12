/**
 * Creator API client â€” typed wrappers over the backend creators module
 * (activation, profile, posts, media, follows) plus the unified
 * Window Shop feed. Backend: backend/src/modules/creators.
 */

import { apiRequest, API_URL } from "./api";
import { getStoredToken } from "./token-storage";

/** Authenticated variant of apiRequest — attaches the stored JWT. */
async function apiRequestAuth<T>(
  path: string,
  options: Parameters<typeof apiRequest>[1] = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, token: getStoredToken() });
}

// â”€â”€â”€ shared shapes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export interface CreatorProfilePublic {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  locationLabel: string | null;
  topics: string[];
  avatarUrl: string | null;
  fallbackName: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing?: boolean;
  isOwner?: boolean;
  createdAt?: string;
}

export interface CreatorPostMedia {
  id: string;
  type: "VIDEO" | "IMAGE";
  url: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  altText: string | null;
  sortOrder: number;
}

export interface CreatorPost {
  id: string;
  caption: string | null;
  locationLabel: string | null;
  /** Owner view: the structured general area (city/state/country + coords). */
  location: CreatorPostLocation | null;
  topics: string[];
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  createdAt: string;
  updatedAt: string;
  media: CreatorPostMedia[];
}

export interface CreatorFeedMedia {
  type: "VIDEO" | "IMAGE";
  url: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  altText: string | null;
  sortOrder: number;
}

export interface CreatorFeedPost {
  id: string;
  caption: string | null;
  locationLabel: string | null;
  /** General area only - city/state; coordinates never emitted. */
  location: { city: string | null; state: string | null } | null;
  topics: string[];
  /** Engagement counters — denormalised on the post row. */
  reactionCount: number;
  commentCount: number;
  media: CreatorFeedMedia[];
  creator: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

/** Unified feed item â€” mirrors backend FeedItem union. */
export type UnifiedFeedItem =
  | {
      kind: "listing";
      id: string;
      publishedAt: string;
      card: import("./discovery-api").FeedCard;
    }
  | {
      kind: "creator";
      id: string;
      publishedAt: string;
      post: CreatorFeedPost;
    };

export interface UnifiedFeedPage {
  items: UnifiedFeedItem[];
  nextCursor: string | null;
}

export interface UnifiedFeedQuery {
  cursor?: string;
  limit?: number;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  states?: string;
  categoryId?: string;
  type?: "PRODUCT" | "SERVICE";
  sort?: "recommended" | "newest";
}

// â”€â”€â”€ activation & profile â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * POST /creators/activate — the public handle is the account's global
 * User.username, so there is deliberately no username field here.
 */
export interface ActivateCreatorInput {
  displayName: string;
  bio?: string | null;
  locationLabel?: string | null;
  topics?: string[];
}

export type UpdateCreatorProfileInput = Partial<ActivateCreatorInput>;

export async function activateCreator(
  input: ActivateCreatorInput,
): Promise<{ profile: CreatorProfilePublic }> {
  return apiRequestAuth("/creators/activate", {
    method: "POST",
    body: input,
  });
}

export async function getMyCreatorProfile(): Promise<{
  profile: CreatorProfilePublic;
}> {
  return apiRequestAuth("/creators/me");
}

export async function updateMyCreatorProfile(
  input: UpdateCreatorProfileInput,
): Promise<{ profile: CreatorProfilePublic }> {
  return apiRequestAuth("/creators/me", {
    method: "PATCH",
    body: input,
  });
}

export async function getPublicCreatorProfile(
  username: string,
): Promise<{ profile: CreatorProfilePublic }> {
  return apiRequestAuth(`/creators/${encodeURIComponent(username)}`);
}

/** Result shape for GET /creators/search — public-safe profile fields. */
export type CreatorSearchResult = Pick<
  CreatorProfilePublic,
  | "id"
  | "username"
  | "displayName"
  | "fallbackName"
  | "avatarUrl"
  | "bio"
  | "locationLabel"
  | "topics"
  | "followersCount"
  | "postsCount"
>;

/**
 * GET /creators/search — public creator discovery by display name or
 * username. Anonymous-safe (public endpoint — plain apiRequest so it
 * works anywhere), cursor-paginated.
 */
export async function searchCreators(
  q: string,
  cursor?: string,
): Promise<{ creators: CreatorSearchResult[]; nextCursor: string | null }> {
  const qs = new URLSearchParams({ q });
  if (cursor) qs.set("cursor", cursor);
  return apiRequest(`/creators/search?${qs.toString()}`);
}

// ─── public creator posts ───────────────────────────────────────────────

export interface PublicCreatorPost {
  id: string;
  caption: string | null;
  locationLabel: string | null;
  topics: string[];
  publishedAt: string;
  media: CreatorFeedMedia[];
}

export async function getPublicCreatorPosts(
  username: string,
  cursor?: string,
): Promise<{ posts: PublicCreatorPost[]; nextCursor: string | null }> {
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return apiRequestAuth(
    `/creators/${encodeURIComponent(username)}/posts${qs}`,
  );
}

/**
 * Single published post — the share/notification permalink payload.
 * 404s for drafts, archived posts and wrong-username links.
 * Public endpoint — uses apiRequest (NOT apiRequestAuth) so it is safe
 * to call from server components, where getStoredToken would crash.
 */
export async function getPublicCreatorPost(
  username: string,
  postId: string,
): Promise<{
  post: CreatorFeedPost & { publishedAt: string };
}> {
  return apiRequest(
    `/creators/${encodeURIComponent(username)}/posts/${encodeURIComponent(postId)}`,
  );
}
// â”€â”€â”€ follows â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export async function getFollowStatus(username: string): Promise<{
  following: boolean;
  isSelf: boolean;
}> {
  return apiRequestAuth(
    `/creators/${encodeURIComponent(username)}/follow-status`,
  );
}

export async function followCreator(username: string): Promise<{
  following: boolean;
  followersCount: number;
}> {
  return apiRequestAuth(
    `/creators/${encodeURIComponent(username)}/follow`,
    { method: "POST" },
  );
}

export async function unfollowCreator(username: string): Promise<{
  following: boolean;
  followersCount: number;
}> {
  return apiRequestAuth(
    `/creators/${encodeURIComponent(username)}/follow`,
    { method: "DELETE" },
  );
}

export interface CreatorFollower {
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  isCreator: boolean;
}

export async function getCreatorFollowers(
  username: string,
  opts: { cursor?: string | null; limit?: number } = {},
): Promise<{
  followers: CreatorFollower[];
  nextCursor: string | null;
}> {
  const params = new URLSearchParams();
  if (opts.cursor) params.set("cursor", opts.cursor);
  if (opts.limit) params.set("limit", String(opts.limit));
  const qs = params.toString();
  return apiRequestAuth(
    `/creators/${encodeURIComponent(username)}/followers${qs ? `?${qs}` : ""}`,
  );
}

export interface FollowedCreator {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  locationLabel: string | null;
  topics: string[];
  avatarUrl: string | null;
}

export async function getMyFollowing(): Promise<{
  following: FollowedCreator[];
}> {
  return apiRequestAuth("/creators/me/following");
}

// â”€â”€â”€ posts â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/** Structured post area - a general place pick for Nearby matching. */
export interface CreatorPostLocation {
  latitude: number;
  longitude: number;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}

export interface CreateCreatorPostInput {
  caption?: string | null;
  locationLabel?: string | null;
  location?: CreatorPostLocation | null;
  topics?: string[];
}

export type UpdateCreatorPostInput = CreateCreatorPostInput;

export async function createCreatorPost(
  input: CreateCreatorPostInput,
): Promise<{ post: CreatorPost }> {
  return apiRequestAuth("/creators/me/posts", {
    method: "POST",
    body: input,
  });
}

export interface CreatorPostCounts {
  drafts: number;
  published: number;
  archived: number;
}

export interface MyCreatorPostsPage {
  posts: CreatorPost[];
  nextCursor: string | null;
  counts: CreatorPostCounts;
}

export async function getMyCreatorPosts(
  opts: {
    cursor?: string | null;
    limit?: number;
    status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  } = {},
): Promise<MyCreatorPostsPage> {
  const params = new URLSearchParams();
  if (opts.cursor) params.set("cursor", opts.cursor);
  if (opts.limit) params.set("limit", String(opts.limit));
  if (opts.status) params.set("status", opts.status);
  const qs = params.toString();
  return apiRequestAuth(`/creators/me/posts${qs ? `?${qs}` : ""}`);
}

export async function getMyCreatorPost(id: string): Promise<{
  post: CreatorPost;
}> {
  return apiRequestAuth(`/creators/me/posts/${id}`);
}

export async function updateCreatorPost(
  id: string,
  input: UpdateCreatorPostInput,
): Promise<{ post: CreatorPost }> {
  return apiRequestAuth(`/creators/me/posts/${id}`, {
    method: "PATCH",
    body: input,
  });
}

export async function publishCreatorPost(id: string): Promise<{
  post: CreatorPost;
}> {
  return apiRequestAuth(`/creators/me/posts/${id}/publish`, { method: "POST" });
}

export async function archiveCreatorPost(id: string): Promise<{
  post: CreatorPost;
}> {
  return apiRequestAuth(`/creators/me/posts/${id}/archive`, { method: "POST" });
}

export async function deleteCreatorPost(id: string): Promise<{
  deleted: { id: string };
}> {
  return apiRequestAuth(`/creators/me/posts/${id}`, { method: "DELETE" });
}

/** Upload one image or video to a DRAFT post (multipart field "media"). */
export async function uploadCreatorPostMedia(
  postId: string,
  file: File,
): Promise<{ media: Omit<CreatorPostMedia, "id"> & { id: string } }> {
  const token = getStoredToken();
  const form = new FormData();
  form.append("media", file);
  const res = await fetch(
    `${API_URL}/creators/me/posts/${postId}/media`,
    {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    },
  );
  const data = (await res.json().catch(() => null)) as
    | { media?: unknown; message?: string | string[] }
    | null;
  if (!res.ok) {
    const msg = Array.isArray(data?.message)
      ? data.message.join(", ")
      : data?.message;
    throw new Error(msg ?? `Upload failed (${res.status})`);
  }
  return data as { media: Omit<CreatorPostMedia, "id"> & { id: string } };
}

export async function reorderCreatorPostMedia(
  postId: string,
  mediaIds: string[],
): Promise<{ post: CreatorPost }> {
  return apiRequestAuth(`/creators/me/posts/${postId}/media/reorder`, {
    method: "POST",
    body: { mediaIds },
  });
}

export async function deleteCreatorPostMedia(
  postId: string,
  mediaId: string,
): Promise<{ deleted: { id: string } }> {
  return apiRequestAuth(`/creators/me/posts/${postId}/media/${mediaId}`, {
    method: "DELETE",
  });
}

// â”€â”€â”€ unified feed â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function buildQueryString(query: UnifiedFeedQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  return params.toString();
}

/** GET /feed â€” unified Window Shop (listings + creator posts). Public. */
export async function getUnifiedFeed(
  query: UnifiedFeedQuery = {},
): Promise<UnifiedFeedPage> {
  const qs = buildQueryString(query);
  return apiRequest<UnifiedFeedPage>(`/feed${qs ? `?${qs}` : ""}`);
}

/** GET /feed/following â€” creator posts from followed creators. Auth. */
export async function getFollowingFeed(
  query: UnifiedFeedQuery = {},
): Promise<UnifiedFeedPage> {
  const qs = buildQueryString(query);
  return apiRequestAuth<UnifiedFeedPage>(
    `/feed/following${qs ? `?${qs}` : ""}`,
  );
}

