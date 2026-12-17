/**
 * WindowShopShell render tests — SSR markup via react-dom/server
 * (node environment, no DOM). Covers the three-region frame, the
 * reserved Phase 1B panel slot, and overflow-safe centre column.
 */

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { WindowShopShell } from "./WindowShopShell";

function shell(panel?: React.ReactNode) {
  return renderToStaticMarkup(
    <WindowShopShell
      rail={<nav data-testid="rail">rail</nav>}
      header={<div data-testid="topbar">topbar</div>}
      toolbar={<div data-testid="toolbar">bar</div>}
      panel={panel}
    >
      <div data-testid="content">centre</div>
    </WindowShopShell>,
  );
}

describe("WindowShopShell", () => {
  it("renders rail, top bar, toolbar and centre content", () => {
    const html = shell();
    expect(html).toContain('data-testid="rail"');
    expect(html).toContain('data-testid="topbar"');
    expect(html).toContain('data-testid="toolbar"');
    expect(html).toContain('data-testid="content"');
  });

  it("uses a ~280px full-height left rail", () => {
    const html = shell();
    expect(html).toContain("w-70");
    expect(html).toContain("sticky");
    expect(html).toContain("h-dvh");
  });

  it("keeps the centre column shrink-safe against horizontal overflow", () => {
    const html = shell();
    expect(html).toContain("min-w-0");
    expect(html).toContain("min-h-0");
  });

  it("renders no right panel slot when none is provided (Phase 1A)", () => {
    const html = shell();
    expect(html).not.toContain("340px");
    expect((html.match(/<aside/g) ?? []).length).toBe(1);
  });

  it("renders the reserved panel only when content is supplied", () => {
    const html = shell(createElement("div", null, "picks"));
    expect(html).toContain("340px");
    expect(html).toContain("picks");
    expect(html).toContain("hidden"); // xl-only visibility
    expect(html).toContain("xl:block");
  });
});
