"use client";

/**
 * Window Shop desktop shell — three-column application layout mounted
 * only at ≥1024px (useIsDesktopShell). On `/` the global SiteHeader and
 * AnonBanner are gated off at lg (SiteChromeGate), so the rail owns the
 * full viewport height and the shell supplies its own top bar.
 *
 *   ┌──────────┬────────────────────────────────────────────┐
 *   │          │  top bar (search · area · create · bell)    │
 *   │ NavRail  ├──────────────────────────────┬─────────────┤
 *   │ ~280px   │  filter row + centre content │  panel slot │
 *   │          │  (theatre or grid)           │   ~340px    │
 *   └──────────┴──────────────────────────────┴─────────────┘
 *
 * The right column renders via the optional `panel` prop and only at
 * xl+. The top bar spans the whole area right of the rail.
 */

import type { ReactNode } from "react";

export function WindowShopShell({
  rail,
  header,
  toolbar,
  children,
  panel,
}: {
  rail: ReactNode;
  /** Desktop top bar spanning centre + panel columns. */
  header?: ReactNode;
  toolbar: ReactNode;
  children: ReactNode;
  /** Right discovery panel — renders only when provided (xl+). */
  panel?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1">
      {/* Left rail — full viewport height, persistent across all feed
          tabs. Independent scroll; the rail component owns overflow. */}
      <aside className="w-70 shrink-0 border-r border-border">
        <div className="sticky top-0 h-dvh">{rail}</div>
      </aside>

      {/* Right side — top bar above, centre + panel below. min-w-0
          keeps grid children from forcing horizontal overflow. */}
      <div className="flex min-w-0 flex-1 flex-col">
        {header}
        <div className="flex min-h-0 flex-1">
          {/* Centre — filter toolbar above, content below. */}
          <div className="flex min-w-0 flex-1 flex-col">
            {toolbar}
            <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          </div>

          {/* Right discovery panel — xl+ only. */}
          {panel != null && (
            <aside className="hidden w-[340px] shrink-0 border-l border-border xl:block">
              {panel}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
