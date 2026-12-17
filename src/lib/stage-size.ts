/**
 * Desktop Window Shop video-stage sizing (design spec §4.3).
 *
 * The stage keeps a strict 9:16 aspect ratio and is sized from the
 * available viewport height so theatre mode never produces page-level
 * vertical scroll. Width is derived from height, then clamped to the
 * stage max and (when supplied) the width left between the nav rail
 * and discovery panel; below the floor the caller should fall back
 * to the grid layout instead of rendering an unusably narrow stage.
 */

export const STAGE_ASPECT_WIDTH = 9;
export const STAGE_ASPECT_HEIGHT = 16;

/** Narrowest stage still worth a theatre layout (spec §4.3). */
export const MIN_STAGE_WIDTH_PX = 280;
/** Widest stage — caps size on tall monitors. */
export const MAX_STAGE_WIDTH_PX = 560;
/**
 * Persistent chrome above/around the stage: shell top bar, filter row,
 * page padding and control reserve. Spec range is ~96–120 px.
 */
export const DEFAULT_CHROME_HEIGHT_PX = 120;
/** Horizontal breathing room kept beside the stage inside its column. */
export const STAGE_SIDE_GUTTER_PX = 48;

export interface StageSize {
  width: number;
  height: number;
}

/**
 * Compute the stage box for a viewport.
 *
 * @param viewportHeight  window.innerHeight in CSS pixels
 * @param chromeHeight    persistent UI height to subtract (defaults to
 *                        DEFAULT_CHROME_HEIGHT_PX)
 * @param availableWidth  optional width of the stage's centre column;
 *                        when given the stage can never overflow it
 * @returns pixel dimensions, or null when the stage would be too
 *          narrow — the layout should use the grid.
 */
export function computeStageSize(
  viewportHeight: number,
  chromeHeight: number = DEFAULT_CHROME_HEIGHT_PX,
  availableWidth?: number,
): StageSize | null {
  if (!Number.isFinite(viewportHeight) || !Number.isFinite(chromeHeight)) {
    return null;
  }
  const availableHeight = viewportHeight - chromeHeight;
  if (availableHeight <= 0) return null;

  // Width that exactly fills the available height at 9:16.
  const naturalWidth =
    (availableHeight * STAGE_ASPECT_WIDTH) / STAGE_ASPECT_HEIGHT;

  let width = Math.min(naturalWidth, MAX_STAGE_WIDTH_PX);
  if (
    availableWidth !== undefined &&
    Number.isFinite(availableWidth) &&
    availableWidth > 0
  ) {
    width = Math.min(width, availableWidth - STAGE_SIDE_GUTTER_PX);
  }
  if (width < MIN_STAGE_WIDTH_PX) return null;

  const height = (width * STAGE_ASPECT_HEIGHT) / STAGE_ASPECT_WIDTH;
  return {
    width: Math.round(width),
    height: Math.round(height),
  };
}
