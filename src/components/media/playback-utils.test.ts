/**
 * Unit coverage for the shared playback foundation — the coordinator's
 * single-active-player rule and the preload/save-data policy. DOM and
 * coordinator React behaviour is covered by e2e specs; the vitest env
 * is node so only the pure helpers are tested here.
 */

import { describe, expect, it } from "vitest";
import {
  pickActiveId,
  resolvePreload,
  VIDEO_VISIBLE_THRESHOLD,
} from "./playback-utils";

describe("pickActiveId", () => {
  it("returns null when no player is visible", () => {
    expect(
      pickActiveId([
        { id: "a", visible: false, seq: 5 },
        { id: "b", visible: false, seq: 9 },
      ]),
    ).toBeNull();
  });

  it("returns the only visible player", () => {
    expect(
      pickActiveId([
        { id: "a", visible: true, seq: 1 },
        { id: "b", visible: false, seq: 2 },
      ]),
    ).toBe("a");
  });

  it("picks the most recently intersected visible player", () => {
    // Both cards ≥60% visible during a scroll transition — the later
    // intersection (higher seq) wins so playback follows the scroll.
    expect(
      pickActiveId([
        { id: "a", visible: true, seq: 3 },
        { id: "b", visible: true, seq: 7 },
        { id: "c", visible: false, seq: 9 },
      ]),
    ).toBe("b");
  });

  it("promotes the next candidate when the active player leaves", () => {
    expect(
      pickActiveId([
        { id: "a", visible: false, seq: 8 },
        { id: "b", visible: true, seq: 4 },
        { id: "c", visible: true, seq: 2 },
      ]),
    ).toBe("b");
  });
});

describe("resolvePreload", () => {
  it("loads metadata once near the viewport", () => {
    expect(
      resolvePreload({ dataSaving: false, nearViewport: true }),
    ).toBe("metadata");
  });

  it("defers all loading far from the viewport", () => {
    expect(
      resolvePreload({ dataSaving: false, nearViewport: false }),
    ).toBe("none");
    expect(
      resolvePreload({
        dataSaving: false,
        nearViewport: false,
        requested: "auto",
      }),
    ).toBe("none");
  });

  it("pins preload to none under data-saving", () => {
    expect(
      resolvePreload({ dataSaving: true, nearViewport: true }),
    ).toBe("none");
    expect(
      resolvePreload({
        dataSaving: true,
        nearViewport: true,
        requested: "auto",
      }),
    ).toBe("none");
  });

  it("honours an explicit preload request near the viewport", () => {
    expect(
      resolvePreload({
        dataSaving: false,
        nearViewport: true,
        requested: "auto",
      }),
    ).toBe("auto");
  });
});

describe("constants", () => {
  it("uses the snap-feed visibility threshold", () => {
    expect(VIDEO_VISIBLE_THRESHOLD).toBe(0.6);
  });
});
