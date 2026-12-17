"use client";

/**
 * Global-chrome gate — hides the site-wide chrome it wraps on the
 * Window Shop route at ≥lg, where the desktop shell supplies its own
 * header (ShellTopBar) and a full-height nav rail. Below lg, and on
 * every other route, children render untouched.
 *
 * `display: contents` below lg keeps the wrapper layout-neutral; at lg
 * it collapses to `display: none`, hiding the subtree. SSR knows the
 * pathname, so the class is correct on first paint — no flash.
 */

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function SiteChromeGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className={pathname === "/" ? "contents lg:hidden" : "contents"}>
      {children}
    </div>
  );
}
