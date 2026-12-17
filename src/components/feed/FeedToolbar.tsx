"use client";

/**
 * Window Shop feed toolbar — extracted from WindowShopFeed (Phase 0).
 *
 * Owns the tab strip (pills + area picker) and the filter row (category
 * picker + sort select). Purely presentational: all state lives in the
 * parent feed, which passes values and callbacks. The horizontal-strip
 * scroll-fade effect and arrow-key strip scrolling moved here with the
 * markup — behaviour is identical to the pre-extraction inline version.
 *
 * `compact` (Phase 1A desktop shell): collapses to a single row — the
 * tab pills are replaced by the nav rail, so only the area picker and
 * filter controls remain.
 */

import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { CaretDown, MapPin, Users } from "@phosphor-icons/react";
import type { Category } from "@/lib/categories";
import type { FeedSort, FeedTab } from "@/lib/feed-tabs";
import {
  areaLabel,
  type NearbyArea,
} from "@/lib/nearby-area";
import { CategoryPicker } from "@/components/search/CategoryPicker";

export interface FeedSortOption {
  id: FeedSort;
  label: string;
}

export interface FeedToolbarProps {
  tabs: { id: FeedTab; label: string }[];
  tab: FeedTab;
  onSelectTab: (tab: FeedTab) => void;
  /** Shopper's Nearby area — drives the picker chip + nearest-sort gate. */
  area: NearbyArea | null;
  onOpenLocation: () => void;
  /** Whether the category/sort row applies to the current tab. */
  showFilters: boolean;
  categories: Category[];
  categoryId: string | null;
  onSelectCategory: (id: string | null) => void;
  /** New / Pre-owned filter — provided only on product-scoped tabs. */
  condition?: "NEW" | "PRE_OWNED" | null;
  onConditionChange?: (condition: "NEW" | "PRE_OWNED" | null) => void;
  sort: FeedSort;
  sortOptions: FeedSortOption[];
  onSortChange: (sort: FeedSort) => void;
  /** Single-row layout for the desktop shell (no tab pills). */
  compact?: boolean;
}

export function FeedToolbar({
  tabs,
  tab,
  onSelectTab,
  area,
  onOpenLocation,
  showFilters,
  categories,
  categoryId,
  onSelectCategory,
  condition,
  onConditionChange,
  sort,
  sortOptions,
  onSortChange,
  compact = false,
}: FeedToolbarProps) {
  const tabStripRef = useRef<HTMLDivElement | null>(null);
  const chipRowRef = useRef<HTMLDivElement | null>(null);

  // The tab and category strips scroll horizontally on narrow screens.
  // A soft right-edge fade signals hidden content until the strip
  // reaches its end; it re-applies whenever the strip's contents or
  // width change (tab switch, auth state, category load, area label).
  useEffect(() => {
    const update = (el: HTMLDivElement | null) => {
      if (!el) return;
      const overflowing = el.scrollWidth - el.clientWidth > 4;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      const mask = overflowing && !atEnd
        ? "linear-gradient(to right, black 78%, transparent 100%)"
        : "";
      el.style.maskImage = mask;
      el.style.setProperty("-webkit-mask-image", mask);
    };
    const strips = [tabStripRef.current, chipRowRef.current];
    const onScroll = (e: Event) =>
      update(e.currentTarget as HTMLDivElement);
    const onResize = () => strips.forEach(update);
    for (const el of strips) {
      if (!el) continue;
      update(el);
      el.addEventListener("scroll", onScroll, { passive: true });
    }
    window.addEventListener("resize", onResize);
    return () => {
      for (const el of strips) {
        el?.removeEventListener("scroll", onScroll);
      }
      window.removeEventListener("resize", onResize);
    };
  }, [tab, categories, area, tabs, showFilters, compact]);

  // Arrow keys scroll a focused strip horizontally — standard carousel
  // keyboard behaviour for the pill rows.
  const onStripKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.currentTarget.scrollBy({
      left: (e.key === "ArrowRight" ? 1 : -1) * e.currentTarget.clientWidth * 0.8,
      behavior: "smooth",
    });
  };

  // Area picker — always visible on location-scoped tabs. Shows the
  // active area so the search scope is never ambiguous.
  const areaButton =
    tab !== "following" ? (
      <button
        type="button"
        onClick={onOpenLocation}
        aria-label={
          area ? `Search area: ${areaLabel(area)}` : "Set location"
        }
        aria-haspopup="dialog"
        className={`inline-flex max-w-52 shrink-0 snap-start items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
          area
            ? "bg-accent text-accent-foreground"
            : "bg-surface-muted text-muted hover:text-foreground"
        }`}
      >
        <MapPin size={15} weight={area ? "fill" : "regular"} aria-hidden />
        <span className="truncate">{areaLabel(area)}</span>
      </button>
    ) : null;

  // Category shortcuts + sort — the database category tree drives the
  // chips; "All" resets to the unfiltered stream.
  const filterControls = showFilters ? (
    <>
      <button
        type="button"
        onClick={() => onSelectCategory(null)}
        aria-pressed={categoryId === null}
        className={`shrink-0 snap-start rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
          categoryId === null
            ? "bg-foreground text-background"
            : "bg-surface-muted text-muted hover:text-foreground"
        }`}
      >
        All
      </button>
      {/* Compact category dropdown — the same drill+search picker
          as Search. Picking any node (branch included) filters the
          stream; "All categories" inside clears it. */}
      <CategoryPicker
        categories={categories}
        value={categoryId ?? ""}
        onSelect={(id) => onSelectCategory(id)}
      />

      {/* Condition — New / Pre-owned. Only rendered on product tabs. */}
      {onConditionChange && (
        <div className="relative shrink-0 snap-start">
          <select
            value={condition ?? ""}
            onChange={(e) =>
              onConditionChange(
                (e.target.value || null) as "NEW" | "PRE_OWNED" | null,
              )
            }
            aria-label="Filter by condition"
            className="appearance-none rounded-full bg-surface-muted py-1 pl-3 pr-7 text-xs font-semibold text-muted focus:outline-none"
          >
            <option value="">All conditions</option>
            <option value="NEW">New</option>
            <option value="PRE_OWNED">Pre-owned</option>
          </select>
          <CaretDown
            size={12}
            weight="bold"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden
          />
        </div>
      )}

      <div className="relative ml-auto shrink-0 snap-start">
        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value as FeedSort)}
          aria-label="Sort feed"
          className="appearance-none rounded-full bg-surface-muted py-1 pl-3 pr-7 text-xs font-semibold text-muted focus:outline-none"
        >
          {sortOptions.map((s) => (
            <option
              key={s.id}
              value={s.id}
              disabled={s.id === "nearest" && area?.mode !== "radius"}
            >
              {s.label}
            </option>
          ))}
        </select>
        <CaretDown
          size={12}
          weight="bold"
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        />
      </div>
    </>
  ) : null;

  // Compact (desktop shell): filter chips only. The nav rail owns tab
  // navigation and the shell top bar owns the area/location chip, so
  // no pills and no duplicate area button render. Tabs without filters
  // (Following, Stores) collapse the row entirely.
  if (compact) {
    if (!showFilters) return null;
    return (
      <div className="relative z-10">
        <div
          ref={chipRowRef}
          onKeyDown={onStripKeyDown}
          className="flex snap-x snap-proximity items-center gap-2 overflow-x-auto px-4 py-2 no-scrollbar md:px-6"
        >
          {filterControls}
          <div className="w-2 shrink-0" aria-hidden />
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10">
      <div
        ref={tabStripRef}
        onKeyDown={onStripKeyDown}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 py-2 no-scrollbar md:px-6"
      >
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              aria-pressed={active}
              className={`inline-flex shrink-0 snap-start items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                active
                  ? "bg-accent text-accent-foreground"
                  : "bg-surface-muted text-muted hover:text-foreground"
              }`}
            >
              {t.id === "following" && <Users size={14} weight="bold" />}
              {t.id === "nearby" && <MapPin size={14} weight="bold" />}
              {t.label}
            </button>
          );
        })}

        {/* Trailing spacer — guarantees the last pill keeps breathing
            room even if the container's end padding is not counted in
            the scrollable overflow. */}
        <div className="ml-auto" aria-hidden />
        {areaButton}
        <div className="w-2 shrink-0" aria-hidden />
      </div>

      {/* Category shortcuts + sort row */}
      {showFilters && (
        <div
          ref={chipRowRef}
          onKeyDown={onStripKeyDown}
          className="flex snap-x snap-proximity items-center gap-2 overflow-x-auto px-4 pb-2 no-scrollbar md:px-6"
        >
          {filterControls}
          <div className="w-2 shrink-0" aria-hidden />
        </div>
      )}
    </div>
  );
}
