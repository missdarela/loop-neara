/**
 * DiscoveryPanel SSR markup tests — tab order/labels, default active
 * tab, single-visible-panel semantics, and context-aware picks wiring.
 * FyndPicksPanel is stubbed to surface the built request; heavy
 * children are mocked so the test stays in the node environment.
 */

import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/components/engagement/CommentsBody", () => ({
  CommentsBody: () => createElement("div", { "data-testid": "comments-body" }),
}));
vi.mock("./FromThisStorePanel", () => ({
  FromThisStorePanel: () =>
    createElement("div", { "data-testid": "store-panel" }),
}));
vi.mock("./FyndPicksPanel", () => ({
  FyndPicksPanel: ({
    request,
  }: {
    request: { type: string; reason?: string; title?: string };
  }) =>
    createElement(
      "div",
      { "data-testid": "picks-panel" },
      request.type === "fetch" ? request.reason : request.title,
    ),
}));

import { DiscoveryPanel } from "./DiscoveryPanel";
import type { UnifiedFeedItem } from "@/lib/creators-api";
import type { FeedCard } from "@/lib/discovery-api";
import type { Category } from "@/lib/categories";
import type { FeedTab } from "@/lib/feed-tabs";

function card(id: string, title: string, categorySlug = "home"): FeedCard {
  return {
    id,
    slug: `slug-${id}`,
    title,
    type: "PRODUCT",
    mediaMode: "VIDEO",
    price: "1000",
    currency: "₦",
    negotiable: false,
    condition: null,
    servicePricingType: null,
    store: { id: `store-${id}`, name: `Store ${id}`, slug: `store-${id}`, logoUrl: null, canMessage: true },
    category: { name: "Home", slug: categorySlug },
    location: null,
    video: { url: "v.mp4", thumbnailUrl: "t.jpg", durationSeconds: 9 },
    images: [],
    publishedAt: "2025-01-01T00:00:00Z",
    reactionCount: 0,
    commentCount: 0,
  };
}

function item(id: string, title: string): UnifiedFeedItem {
  return {
    kind: "listing",
    id,
    publishedAt: "2025-01-01T00:00:00Z",
    card: card(id, title),
  };
}

const items = [item("a", "First"), item("b", "Second"), item("c", "Third")];

const categories: Category[] = [
  {
    id: "cat-home",
    name: "Home",
    slug: "home",
    description: null,
    type: "PRODUCT",
    children: [],
  },
];

function renderPanel(
  activeTab: "fyndPicks" | "comments" | "fromThisStore",
  feedTab: FeedTab = "foryou",
) {
  return renderToStaticMarkup(
    createElement(DiscoveryPanel, {
      activeTab,
      onSelectTab: () => {},
      items,
      index: 0,
      feedTab,
      area: null,
      categoryId: null,
      categories,
      isAuthed: true,
    }),
  );
}

describe("DiscoveryPanel", () => {
  it("renders the three tabs in order with Fynd Picks selected by default", () => {
    const html = renderPanel("fyndPicks");
    const picks = html.indexOf("Fynd Picks");
    const comments = html.indexOf("Comments");
    const store = html.indexOf("From This Store");
    expect(picks).toBeGreaterThan(-1);
    expect(comments).toBeGreaterThan(picks);
    expect(store).toBeGreaterThan(comments);
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
  });

  it("builds a same-category picks request on the For You tab", () => {
    const html = renderPanel("fyndPicks", "foryou");
    expect(html).toContain('data-testid="picks-panel"');
    expect(html).toContain("Same category");
  });

  it("shows a graceful empty state when the item has no category", () => {
    const orphan = item("x", "Orphan");
    if (orphan.kind === "listing") {
      orphan.card.category = { name: "Unknown", slug: "nope" };
    }
    const html = renderToStaticMarkup(
      createElement(DiscoveryPanel, {
        activeTab: "fyndPicks",
        onSelectTab: () => {},
        items: [orphan],
        index: 0,
        feedTab: "foryou",
        area: null,
        categoryId: null,
        categories,
        isAuthed: true,
      }),
    );
    expect(html).toContain("No category match");
  });

  it("scopes picks per browse tab", () => {
    expect(renderPanel("fyndPicks", "products")).toContain(
      "Related products",
    );
    expect(renderPanel("fyndPicks", "services")).toContain(
      "Related services",
    );
    expect(renderPanel("fyndPicks", "stores")).toContain("More stores");
    expect(renderPanel("fyndPicks", "following")).toContain(
      "From people you follow",
    );
  });

  it("mounts visited tabs lazily — comments panel appears once selected", () => {
    const html = renderPanel("comments");
    expect(html).toContain('data-testid="comments-body"');
    // Unvisited From This Store tab must not mount its fetcher.
    expect(html).not.toContain('data-testid="store-panel"');
  });

  it("renders From This Store once that tab is active on immersive tabs", () => {
    const html = renderPanel("fromThisStore");
    expect(html).toContain('data-testid="store-panel"');
    expect(html).not.toContain('data-testid="comments-body"');
  });

  it("shows browse-tab empty states on non-immersive tabs", () => {
    const html = renderPanel("comments", "products");
    expect(html).toContain("no current video");
    const store = renderPanel("fromThisStore", "products");
    expect(store).toContain("no current video");
    expect(store).not.toContain('data-testid="store-panel"');
  });
});
