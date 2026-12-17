import { describe, expect, it } from "vitest";
import {
  computeStageSize,
  DEFAULT_CHROME_HEIGHT_PX,
  MAX_STAGE_WIDTH_PX,
  MIN_STAGE_WIDTH_PX,
  STAGE_ASPECT_HEIGHT,
  STAGE_ASPECT_WIDTH,
} from "./stage-size";

describe("computeStageSize", () => {
  it("keeps the 9:16 aspect ratio at every size", () => {
    for (const vh of [700, 900, 1080, 1440]) {
      const size = computeStageSize(vh);
      expect(size).not.toBeNull();
      expect(size!.width / size!.height).toBeCloseTo(
        STAGE_ASPECT_WIDTH / STAGE_ASPECT_HEIGHT,
        2,
      );
    }
  });

  it("derives width from available height (1440×900 desktop)", () => {
    // 900 - 120 chrome = 780 available → 780 * 9/16 = 438.75 → 439.
    const size = computeStageSize(900);
    expect(size).toEqual({ width: 439, height: 780 });
  });

  it("scales down on short laptop viewports (1366×768)", () => {
    // 768 - 120 = 648 → 648 * 9/16 = 364.5 → 365 wide, 648 tall.
    const size = computeStageSize(768);
    expect(size).toEqual({ width: 365, height: 648 });
    expect(size!.height).toBeLessThanOrEqual(768 - DEFAULT_CHROME_HEIGHT_PX + 1);
  });

  it("caps width at the maximum on tall monitors (2560×1440)", () => {
    const size = computeStageSize(1440);
    expect(size!.width).toBe(MAX_STAGE_WIDTH_PX);
    // Height follows the aspect ratio, not the viewport.
    expect(size!.height).toBe(
      Math.round((MAX_STAGE_WIDTH_PX * STAGE_ASPECT_HEIGHT) / STAGE_ASPECT_WIDTH),
    );
  });

  it("clamps to the available centre-column width when given", () => {
    // 900 - 120 = 780 → natural 439; a 420px-wide column caps it at
    // 420 - 48 gutter = 372.
    const size = computeStageSize(900, DEFAULT_CHROME_HEIGHT_PX, 420);
    expect(size).toEqual({ width: 372, height: 661 });
  });

  it("ignores degenerate available-width values", () => {
    const natural = computeStageSize(900);
    expect(computeStageSize(900, DEFAULT_CHROME_HEIGHT_PX, 0)).toEqual(natural);
    expect(computeStageSize(900, DEFAULT_CHROME_HEIGHT_PX, -50)).toEqual(
      natural,
    );
    expect(
      computeStageSize(900, DEFAULT_CHROME_HEIGHT_PX, Number.NaN),
    ).toEqual(natural);
  });

  it("falls back to the grid when the column is too narrow for the floor", () => {
    // Column 300 → 300 - 48 = 252 < 280 floor → null.
    expect(computeStageSize(900, DEFAULT_CHROME_HEIGHT_PX, 300)).toBeNull();
  });

  it("returns null below the minimum stage width (grid fallback)", () => {
    // Available height must give ≥280px width → needs ≥497.8px tall.
    // 600 - 120 = 480 → 270px wide → below floor.
    expect(computeStageSize(600)).toBeNull();
    // Just above the floor still renders.
    expect(computeStageSize(620)).not.toBeNull();
  });

  it("respects a custom chrome height", () => {
    const size = computeStageSize(900, 200);
    // 900 - 200 = 700 → 393.75 → 394 wide, 700.4 → 700 tall.
    expect(size).toEqual({ width: 394, height: 700 });
  });

  it("returns null for degenerate inputs", () => {
    expect(computeStageSize(0)).toBeNull();
    expect(computeStageSize(-100)).toBeNull();
    expect(computeStageSize(Number.NaN)).toBeNull();
    expect(computeStageSize(1080, 5000)).toBeNull();
  });

  it("exposes the spec constants", () => {
    expect(MIN_STAGE_WIDTH_PX).toBe(280);
    expect(MAX_STAGE_WIDTH_PX).toBe(560);
  });
});
