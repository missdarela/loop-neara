/**
 * useStageSize hook tests — node environment, no DOM. The server
 * snapshot must be null so SSR/first paint falls back to the grid;
 * resize-driven snapshots are covered by computeStageSize unit tests.
 */

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { useStageSize } from "./use-stage-size";

function Probe({ chrome }: { chrome?: number }) {
  const size = useStageSize(chrome);
  return createElement("output", null, size ? `${size.width}x${size.height}` : "null");
}

describe("useStageSize", () => {
  it("returns null on the server snapshot (grid fallback)", () => {
    const html = renderToStaticMarkup(createElement(Probe));
    expect(html).toContain("null");
  });

  it("returns null on the server snapshot with custom chrome", () => {
    const html = renderToStaticMarkup(createElement(Probe, { chrome: 188 }));
    expect(html).toContain("null");
  });
});
