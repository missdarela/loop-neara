"use client";

/**
 * Window Shop navigation rail — presentational scaffold (Phase 0),
 * extended for the desktop redesign: brand logo pinned at the top, the
 * nav sections in the middle, and an optional promo card pinned to the
 * bottom (`mt-auto`). The rail is ~280 px wide inside the ≥lg shell.
 *
 * Renders the sections produced by buildNavItems(): discovery tabs,
 * account shortcuts with optional unread badges, and capability-gated
 * sell/create destinations.
 *
 * Active items use the accent pill language shared with the feed tab
 * strip; badges reuse the count-pill styling from ui/Badge.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import type { NavSection } from "@/lib/nav-items";
import { FyndLogo } from "@/components/brand/FyndLogo";
import { FOCUS_RING } from "@/components/ui/focus-ring";

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-accent-foreground"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function NavRail({
  sections,
  promo,
}: {
  sections: NavSection[];
  /** Optional bottom card — join/sell CTA supplied by the container. */
  promo?: ReactNode;
}) {
  return (
    <nav
      aria-label="Window Shop"
      className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4"
    >
      <Link
        href="/"
        aria-label="FYND home"
        className={`mx-1 shrink-0 rounded-md ${FOCUS_RING}`}
      >
        <FyndLogo height={30} />
      </Link>
      {sections.map((section) => (
        <div key={section.id}>
          {section.label && (
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              {section.label}
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${FOCUS_RING} ${
                      item.active
                        ? "bg-accent text-accent-foreground"
                        : "text-muted hover:bg-surface-muted hover:text-foreground"
                    }`}
                  >
                    <Icon size={18} weight={item.active ? "fill" : "regular"} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                    {item.badge != null && <Badge count={item.badge} />}
                    {item.badge != null && item.badge > 0 && (
                      <span className="sr-only">
                        {item.badge > 99 ? "99+" : item.badge} unread
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {promo != null && <div className="mt-auto shrink-0 pt-4">{promo}</div>}
    </nav>
  );
}
