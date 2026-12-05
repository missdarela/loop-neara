export const CLOUDINARY = Symbol('CLOUDINARY');

/**
 * Root folder for all LOOP NEARA media in the Cloudinary account.
 * Change here to re-root every asset (e.g. per-environment suffixes).
 */
export const CLOUDINARY_ROOT_FOLDER = 'loop-neara';

/**
 * Logical folders used to organize uploaded media.
 * Extend this enum rather than scattering folder strings across the codebase.
 */
export enum CloudinaryFolder {
  Listings = `${CLOUDINARY_ROOT_FOLDER}/listings`,
  Profiles = `${CLOUDINARY_ROOT_FOLDER}/profiles`,
  Stores = `${CLOUDINARY_ROOT_FOLDER}/stores`,
  VideoPosts = `${CLOUDINARY_ROOT_FOLDER}/video-posts`,
  CreatorPosts = `${CLOUDINARY_ROOT_FOLDER}/creator-posts`,
}
