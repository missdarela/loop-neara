/**
 * CreatorFeedCard mute-forwarding tests — SSR markup. Heavy children
 * (VideoPlayer, MediaCarousel, EngagementBar, FollowButton) are stubbed;
 * the MediaCarousel stub records the props it receives so tests can
 * assert the theatre's controlled mute reaches multi-slide posts.
 */

import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CreatorFeedPost, CreatorFeedMedia } from "@/lib/creators-api";

const carouselProps: Record<string, unknown>[] = [];

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/components/media/VideoPlayer", async () => {
  const React = await import("react");
  return {
    VideoPlayer: React.forwardRef(function VideoPlayerStub() {
      return React.createElement("div", { "data-testid": "video-player" });
    }),
  };
});
vi.mock("./MediaCarousel", () => ({
  MediaCarousel: (props: Record<string, unknown>) => {
    carouselProps.push(props);
    return <div data-testid="media-carousel" />;
  },
}));
vi.mock("@/components/engagement/EngagementBar", () => ({
  EngagementBar: () => <div data-testid="engagement-bar" />,
}));
vi.mock("./FollowButton", () => ({
  FollowButton: () => <button type="button">Follow</button>,
}));

import { CreatorFeedCard } from "./CreatorFeedCard";

function video(url: string, sortOrder: number): CreatorFeedMedia {
  return {
    type: "VIDEO",
    url,
    thumbnailUrl: null,
    durationSeconds: 5,
    altText: null,
    sortOrder,
  };
}

function post(media: CreatorFeedMedia[]): CreatorFeedPost {
  return {
    id: "p1",
    caption: "Hello",
    locationLabel: null,
    location: null,
    topics: [],
    reactionCount: 0,
    commentCount: 0,
    media,
    creator: { username: "maker", displayName: "Maker", avatarUrl: null },
  };
}

function card(
  p: CreatorFeedPost,
  overrides: Partial<Parameters<typeof CreatorFeedCard>[0]> = {},
) {
  return renderToStaticMarkup(<CreatorFeedCard post={p} {...overrides} />);
}

describe("CreatorFeedCard mute forwarding", () => {
  beforeEach(() => {
    carouselProps.length = 0;
  });

  it("forwards controlled mute props to MediaCarousel for multi-media posts", () => {
    const onMutedChange = vi.fn();
    card(post([video("a.mp4", 0), video("b.mp4", 1)]), {
      muted: false,
      onMutedChange,
    });
    expect(carouselProps).toHaveLength(1);
    expect(carouselProps[0].muted).toBe(false);
    expect(carouselProps[0].onMutedChange).toBe(onMutedChange);
  });

  it("leaves MediaCarousel uncontrolled when the card gets no mute props", () => {
    card(post([video("a.mp4", 0), video("b.mp4", 1)]));
    expect(carouselProps).toHaveLength(1);
    expect(carouselProps[0].muted).toBeUndefined();
    expect(carouselProps[0].onMutedChange).toBeUndefined();
  });

  it("single-video posts keep the card's own mute button path", () => {
    const html = card(post([video("a.mp4", 0)]), {
      muted: false,
      onMutedChange: vi.fn(),
    });
    expect(carouselProps).toHaveLength(0);
    expect(html).toContain('aria-label="Mute video"');
  });
});
