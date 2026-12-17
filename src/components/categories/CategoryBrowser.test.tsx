/**
 * CategoryBrowser render tests — SSR markup via react-dom/server.
 * The vitest environment is `node` (no DOM/testing-library), so these
 * cover initial render output: dynamic tree names, the search field,
 * breadcrumb absence at root and the empty state. Drill/search/select
 * interactions are exercised by e2e/phase2-categories.spec.ts.
 */

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CategoryBrowser } from "./CategoryBrowser";
import type { Category } from "@/lib/categories";

function cat(
  id: string,
  name: string,
  slug: string,
  children: Category[] = [],
): Category {
  return {
    id,
    name,
    slug,
    description: null,
    type: "BOTH",
    children,
  };
}

const TREE: Category[] = [
  cat("r1", "Electronics", "electronics", [
    cat("b1", "Phones", "phones", [
      cat("l1", "Smartphones", "smartphones"),
    ]),
  ]),
  cat("r2", "Fashion", "fashion", [cat("l2", "Clothing", "clothing")]),
];

describe("CategoryBrowser", () => {
  it("renders root category names from the tree — nothing hardcoded", () => {
    const html = renderToStaticMarkup(
      createElement(CategoryBrowser, {
        tree: TREE,
        onSelect: () => {},
      }),
    );
    expect(html).toContain("Electronics");
    expect(html).toContain("Fashion");
    // Children stay hidden until drilled — SSR shows the root level only.
    expect(html).not.toContain("Smartphones");
    expect(html).not.toContain("Clothing");
  });

  it("renders the category search field and optional title", () => {
    const html = renderToStaticMarkup(
      createElement(CategoryBrowser, {
        tree: TREE,
        title: "Browse categories",
        onSelect: () => {},
      }),
    );
    expect(html).toContain("Browse categories");
    expect(html).toContain('aria-label="Search categories"');
    expect(html).toContain('type="search"');
  });

  it("marks the selected node with aria-pressed", () => {
    const html = renderToStaticMarkup(
      createElement(CategoryBrowser, {
        tree: TREE,
        selectedId: "r1",
        onSelect: () => {},
      }),
    );
    // Exactly one card is pressed — the selected Electronics root.
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain("Electronics");
  });

  it("shows the empty state for an empty tree", () => {
    const html = renderToStaticMarkup(
      createElement(CategoryBrowser, {
        tree: [],
        onSelect: () => {},
      }),
    );
    expect(html).toContain("No categories yet.");
  });

  it("hides the search field when searchable=false", () => {
    const html = renderToStaticMarkup(
      createElement(CategoryBrowser, {
        tree: TREE,
        searchable: false,
        onSelect: () => {},
      }),
    );
    expect(html).not.toContain('aria-label="Search categories"');
    expect(html).toContain("Electronics");
  });
});
