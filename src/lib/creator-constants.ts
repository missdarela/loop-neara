/**
 * Shared creator constants — mirrors backend/src/modules/creators
 * validation rules. The creator handle is the global account username
 * (see src/lib/username.ts); there is no separate creator username rule.
 */

export const CREATOR_BIO_MAX = 500;
export const CREATOR_CAPTION_MAX = 2200;
export const CREATOR_MAX_MEDIA = 10;
export const CREATOR_MAX_IMAGES = 10;
export const CREATOR_MAX_TOPICS = 10;
