/**
 * ReviewForm render tests — SSR markup via react-dom/server.
 * The vitest environment is `node` (no DOM/testing-library), so these
 * cover render output and accessibility markup; interactive behaviour
 * is exercised by the Playwright UI journeys in e2e/day4-8-uat.spec.ts.
 */

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReviewForm, Stars } from "./ReviewForm";

describe("Stars", () => {
  it("exposes the rating as an accessible img label", () => {
    const html = renderToStaticMarkup(createElement(Stars, { rating: 4 }));
    expect(html).toContain('aria-label="4 out of 5 stars"');
    expect(html).toContain('role="img"');
  });

  it("fills exactly the rated number of stars", () => {
    const html = renderToStaticMarkup(createElement(Stars, { rating: 2 }));
    expect((html.match(/text-accent/g) ?? []).length).toBe(2);
    expect((html.match(/text-muted/g) ?? []).length).toBe(3);
  });
});

describe("ReviewForm", () => {
  const noop = async () => {};

  it("renders a 5-star radio group with labelled options", () => {
    const html = renderToStaticMarkup(
      createElement(ReviewForm, { submitLabel: "Publish review", onSubmit: noop, onCancel: () => {} }),
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Your rating"');
    for (const label of [
      "1 star — Very poor",
      "2 stars — Poor",
      "3 stars — Average",
      "4 stars — Good",
      "5 stars — Excellent",
    ]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
  });

  it("prefills rating, title and body when editing", () => {
    const html = renderToStaticMarkup(
      createElement(ReviewForm, {
        initialRating: 4,
        initialTitle: "Old title",
        initialBody: "Old body",
        submitLabel: "Save changes",
        onSubmit: noop,
        onCancel: () => {},
      }),
    );
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('value="Old title"');
    expect(html).toContain("Old body");
    expect(html).toContain("Save changes");
  });

  it("enforces the field length limits in markup", () => {
    const html = renderToStaticMarkup(
      createElement(ReviewForm, { submitLabel: "Publish review", onSubmit: noop, onCancel: () => {} }),
    );
    expect(html).toContain('maxLength="120"');
    expect(html).toContain('maxLength="5000"');
    expect(html).toContain("Cancel");
  });
});
