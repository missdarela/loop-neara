/**
 * MediaCarousel controlled-mute tests — SSR markup via
 * react-dom/server (node env). VideoPlayer is stubbed with a
 * forwardRef component that records the props it receives, so tests
 * can assert the mute value reaching each slide and invoke the
 * onMutedChange callback the carousel wires up.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CreatorFeedMedia } from "@/lib/creators-api";

interface CapturedPlayerProps {
  muted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  [key: string]: unknown;
}

const playerProps: CapturedPlayerProps[] = [];

vi.mock("@/components/media/VideoPlayer", async () => {
  const React = await import("react");
  return {
    VideoPlayer: React.forwardRef(function VideoPlayerStub(
      props: CapturedPlayerProps,
      ref: React.Ref<unknown>,
    ) {
      void ref;
      playerProps.push(props);
      return React.createElement("div", { "data-testid": "video-player" });
    }),
  };
});

import { MediaCarousel } from "./MediaCarousel";

const media: CreatorFeedMedia[] = [
  {
    type: "VIDEO",
    url: "a.mp4",
    thumbnailUrl: null,
    durationSeconds: 5,
    altText: null,
    sortOrder: 0,
  },
  {
    type: "VIDEO",
    url: "b.mp4",
    thumbnailUrl: null,
    durationSeconds: 5,
    altText: null,
    sortOrder: 1,
  },
];

function carousel(
  overrides: Partial<Parameters<typeof MediaCarousel>[0]> = {},
) {
  return renderToStaticMarkup(
    <MediaCarousel media={media} coordinated {...overrides} />,
  );
}

describe("MediaCarousel mute", () => {
  beforeEach(() => {
    playerProps.length = 0;
  });

  it("defaults to muted when no controlled props are supplied", () => {
    carousel();
    expect(playerProps.length).toBeGreaterThan(0);
    for (const p of playerProps) expect(p.muted).toBe(true);
  });

  it("passes the controlled muted value to every video slide", () => {
    carousel({ muted: false });
    expect(playerProps.length).toBe(2);
    for (const p of playerProps) expect(p.muted).toBe(false);
  });

  it("reflects parent-driven mute changes in the toggle label", () => {
    const mutedHtml = carousel({ muted: true });
    expect(mutedHtml).toContain('aria-label="Unmute video"');
    const unmutedHtml = carousel({ muted: false });
    expect(unmutedHtml).toContain('aria-label="Mute video"');
  });

  it("forwards slide mute changes to the parent callback", () => {
    const onMutedChange = vi.fn();
    // SSR render never mounts state — invoking the callback still
    // proves the wiring reaches the parent prop synchronously.
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    carousel({ muted: true, onMutedChange });
    playerProps[0].onMutedChange?.(false);
    expect(onMutedChange).toHaveBeenCalledWith(false);
    warn.mockRestore();
  });

  it("keeps internal mute working without a parent callback", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    carousel();
    expect(() => playerProps[0].onMutedChange?.(false)).not.toThrow();
    warn.mockRestore();
  });
});
