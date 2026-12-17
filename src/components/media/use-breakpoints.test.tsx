/**
 * Breakpoint hook SSR contract — the vitest environment is `node` with
 * no DOM, so these verify the server snapshot (ssrValue) path that
 * renderToStaticMarkup exercises. matchMedia behaviour itself is covered
 * indirectly by useMediaQuery's existing usage; interactive verification
 * is e2e territory.
 */

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BREAKPOINTS,
  useIsDesktop,
  useIsDesktopShell,
  useIsWidePanel,
  useMinWidth,
} from "./use-breakpoints";

function Probe({ ssrValue = false }: { ssrValue?: boolean }) {
  const desktop = useIsDesktop(ssrValue);
  const shell = useIsDesktopShell(ssrValue);
  const panel = useIsWidePanel(ssrValue);
  const custom = useMinWidth(500, ssrValue);
  return createElement(
    "div",
    null,
    `${desktop ? "d" : "-"}${shell ? "s" : "-"}${panel ? "w" : "-"}${custom ? "c" : "-"}`,
  );
}

describe("breakpoint hooks", () => {
  it("exposes the spec breakpoints", () => {
    expect(BREAKPOINTS).toEqual({ md: 768, lg: 1024, xl: 1280 });
  });

  it("renders the ssrValue snapshot on the server", () => {
    expect(renderToStaticMarkup(createElement(Probe))).toBe(
      "<div>----</div>",
    );
    expect(renderToStaticMarkup(createElement(Probe, { ssrValue: true }))).toBe(
      "<div>dswc</div>",
    );
  });
});
