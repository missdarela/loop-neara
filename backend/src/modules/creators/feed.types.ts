import type { FeedCard } from '../listings/discovery/discovery.types';

/**
 * Unified Window Shop feed item — a discriminated union so the frontend
 * knows which card renderer and detail route to use. Listing and creator
 * content stay distinct entities end-to-end; only the envelope is shared.
 */
export type FeedItem =
  | {
      kind: 'listing';
      /** Listing id — unique within the listing source. */
      id: string;
      publishedAt: Date;
      card: FeedCard;
    }
  | {
      kind: 'creator';
      /** CreatorPost id — unique within the creator source. */
      id: string;
      publishedAt: Date;
      post: CreatorFeedPost;
    };

export interface CreatorFeedMedia {
  type: 'VIDEO' | 'IMAGE';
  url: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  altText: string | null;
  sortOrder: number;
}

/**
 * Public creator post card — no store, no price, no vendor internals.
 * `creator` carries only public profile fields.
 */
export interface CreatorFeedPost {
  id: string;
  caption: string | null;
  locationLabel: string | null;
  /** Engagement counters — denormalised on the post row. */
  reactionCount: number;
  commentCount: number;
  /**
   * General area for Nearby display/matching — city/state only.
   * Precise coordinates are used server-side for radius matching and
   * are NEVER emitted on the public card.
   */
  location: { city: string | null; state: string | null } | null;
  topics: string[];
  media: CreatorFeedMedia[];
  creator: {
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

/** Shared collection envelope — same shape as the listing CursorPage. */
export interface UnifiedFeedPage {
  items: FeedItem[];
  nextCursor: string | null;
}
