/**
 * Shared creator constants — mirrors backend/src/modules/creators
 * validation rules. Keep in sync with CREATOR_USERNAME_PATTERN there.
 */

export const CREATOR_USERNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export const CREATOR_BIO_MAX = 500;
export const CREATOR_CAPTION_MAX = 2200;
export const CREATOR_MAX_MEDIA = 10;
export const CREATOR_MAX_IMAGES = 10;
export const CREATOR_MAX_TOPICS = 10;
