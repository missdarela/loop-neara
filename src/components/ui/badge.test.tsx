/**
 * Badge variant render tests — SSR markup via react-dom/server.
 */

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Badge, type BadgeVariant } from "./badge";
import { FOCUS_RING } from "./focus-ring";

function html(variant: BadgeVariant, text = "Label") {
  return renderToStaticMarkup(
    createElement(Badge, { variant }, text),
  );
}

describe("Badge", () => {
  it("renders every variant with its distinguishing classes", () => {
    expect(html("sponsored")).toContain("bg-black/60");
    expect(html("sponsored")).toContain("uppercase");
    expect(html("promo")).toContain("bg-accent-soft");
    expect(html("status-active")).toContain("bg-accent-soft");
    expect(html("status-pending")).toContain("bg-surface-muted");
    expect(html("status-rejected")).toContain("bg-surface-muted");
    expect(html("status-expired")).toContain("bg-surface-muted");
    expect(html("status-needs-review")).toContain("bg-accent-soft");
    expect(html("count")).toContain("bg-accent");
    expect(html("neutral")).toContain("border-border");
  });

  it("uses the shared badge sizing classes", () => {
    const out = html("neutral");
    expect(out).toContain("rounded-full");
    expect(out).toContain("text-[11px]");
    expect(out).toContain("font-semibold");
  });

  it("defaults to the neutral variant", () => {
    expect(
      renderToStaticMarkup(createElement(Badge, null, "X")),
    ).toContain("border-border");
  });
});

describe("FOCUS_RING", () => {
  it("matches the FYND focus-visible convention", () => {
    expect(FOCUS_RING).toContain("focus-visible:outline-2");
    expect(FOCUS_RING).toContain("focus-visible:outline-accent");
  });
});
