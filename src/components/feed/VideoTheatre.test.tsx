/**
 * VideoTheatre render tests — SSR markup via react-dom/server.
 * FeedCard/CreatorFeedCard are stubbed: this suite covers the stage
 * frame, counter, chevron states and sizing styles, not card internals.
 * Keyboard/wheel handlers attach in effects, which SSR does not run.
 */

import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { UnifiedFeedItem } from "@/lib/creators-api";
import type { StageSize } from "@/lib/stage-size";

vi.mock("./FeedCard", () => ({
  FeedCard: ({ card }: { card: { id?: string } }) =>
    createElement("div", { "data-testid": "listing-card" }, card?.id),
}));
vi.mock("./CreatorFeedCard", () => ({
  CreatorFeedCard: ({ post }: { post: { id?: string } }) =>
    createElement("div", { "data-testid": "creator-card" }, post?.id),
}));

import { VideoTheatre } from "./VideoTheatre";

const items = [
  { kind: "listing", id: "l1", publishedAt: "", card: { id: "c1" } },
  { kind: "creator", id: "p1", publishedAt: "", post: { id: "c2" } },
  { kind: "listing", id: "l2", publishedAt: "", card: { id: "c3" } },
] as unknown as UnifiedFeedItem[];

const stage: StageSize = { width: 365, height: 649 };

function theatre(overrides: Partial<Parameters<typeof VideoTheatre>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(VideoTheatre, {
      items,
      index: 0,
      hasMore: false,
      loadingMore: false,
      onNavigate: () => {},
      viewerState: {},
      muted: true,
      onMutedChange: () => {},
      stageSize: stage,
      chromeHeight: 140,
      ...overrides,
    }),
  );
}

describe("VideoTheatre", () => {
  it("renders exactly one card for the current index", () => {
    const html = theatre({ index: 1 });
    expect(html).toContain('data-testid="creator-card"');
    expect(html).not.toContain('data-testid="listing-card"');
  });

  it("sizes the stage to the computed 9:16 dimensions", () => {
    const html = theatre();
    expect(html).toContain("width:365px");
    expect(html).toContain("height:649px");
  });

  it("fits the theatre to the viewport minus chrome", () => {
    const html = theatre({ chromeHeight: 188 });
    expect(html).toContain("calc(100dvh - 188px)");
  });

  it("shows the item counter with a polite live region", () => {
    const html = theatre({ index: 2, hasMore: true });
    expect(html).toContain("Item 3 of 3+");
    expect(html).toContain('aria-live="polite"');
  });

  it("announces loading when a next page is in flight", () => {
    const html = theatre({ hasMore: true, loadingMore: true });
    expect(html).toContain("loading…");
  });

  it("disables previous at the first item and next only at the tail", () => {
    // `disabled` is a boolean attribute in SSR markup; the class list
    // always contains `disabled:opacity-0`, so match the attribute.
    // SSR emits `disabled=""` before aria-label inside the same tag.
    const first = theatre({ index: 0 });
    expect(first).toMatch(/disabled=""[^>]*aria-label="Previous item"/);
    const last = theatre({ index: 2 });
    expect(last).toMatch(/disabled=""[^>]*aria-label="Next item"/);
    const mid = theatre({ index: 1 });
    expect(mid).not.toMatch(/disabled=""[^>]*aria-label="Previous item"/);
    expect(mid).not.toMatch(/disabled=""[^>]*aria-label="Next item"/);
  });

  it("keeps next enabled past the loaded tail when more pages exist", () => {
    const html = theatre({ index: 2, hasMore: true });
    expect(html).not.toMatch(/disabled=""[^>]*aria-label="Next item"/);
  });

  it("renders nothing without a current item", () => {
    expect(theatre({ items: [], index: 0 })).toBe("");
  });
});
