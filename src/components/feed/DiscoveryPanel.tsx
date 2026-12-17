"use client";

/**
 * Window Shop discovery panel (Phase 1B) — the right-hand column of the
 * desktop shell, ≥xl only. Exactly three tabs, in order:
 *
 *   1. Fynd Picks      — context-aware discovery built by
 *                        buildPicksRequest(): same-category on For You,
 *                        area-aware on Nearby, followed creators on
 *                        Following, type/category-scoped on the browse
 *                        tabs, store discovery on Stores. Deterministic
 *                        filters over real endpoints — no engine.
 *   2. Comments        — the shared CommentsBody for the current
 *                        theatre item (immersive tabs only).
 *   3. From This Store — real GET /listings/:slug/related data
 *                        (immersive tabs only).
 *
 * Tab state is owned by WindowShopFeed (`activeTab`/`onSelectTab`) so
 * the video rail's comment button drives the same selection — there is
 * one source of truth. Visited tabs stay mounted (hidden when
 * inactive) so switching back doesn't refetch; unvisited tabs never
 * mount, keeping fetches lazy.
 */

import { useContext, useMemo, useState, type KeyboardEvent } from "react";
import { ChatCircle, Sparkle, Storefront } from "@phosphor-icons/react";
import { CommentsBody } from "@/components/engagement/CommentsBody";
import { CommentsPanelContext } from "@/components/engagement/comments-panel";
import type { UnifiedFeedItem } from "@/lib/creators-api";
import type { Category } from "@/lib/categories";
import type { NearbyArea } from "@/lib/nearby-area";
import type { FeedTab } from "@/lib/feed-tabs";
import {
  buildPicksRequest,
  type PicksRequest,
} from "@/lib/fynd-picks";
import {
  commentCountKey,
  DISCOVERY_TAB_IDS,
  feedItemCommentTarget,
  isImmersiveFeedTab,
  type DiscoveryTab,
} from "@/lib/discovery-panel";
import { FyndPicksPanel } from "./FyndPicksPanel";
import { FromThisStorePanel } from "./FromThisStorePanel";

const TAB_META: Record<
  DiscoveryTab,
  { label: string; icon: typeof Sparkle }
> = {
  fyndPicks: { label: "Fynd Picks", icon: Sparkle },
  comments: { label: "Comments", icon: ChatCircle },
  fromThisStore: { label: "From This Store", icon: Storefront },
};

/** Feed tabs whose picks support a category-chip filter. */
const CHIP_TABS = new Set(["foryou", "nearby", "products", "services"]);

export function DiscoveryPanel({
  activeTab,
  onSelectTab,
  items,
  index,
  feedTab,
  area,
  categoryId,
  categories,
  isAuthed,
}: {
  activeTab: DiscoveryTab;
  onSelectTab: (tab: DiscoveryTab) => void;
  /** Loaded feed items — comments/store tabs describe `items[index]`. */
  items: UnifiedFeedItem[];
  /** Current theatre index — the panel always describes this item. */
  index: number;
  /** Active feed tab — drives the context-aware picks request. */
  feedTab: FeedTab;
  /** Shopper's Nearby area (null when unset). */
  area: NearbyArea | null;
  /** Toolbar category filter — anchors products/services picks. */
  categoryId: string | null;
  /** Category tree — resolves listing slugs / post topics to ids. */
  categories: Category[];
  isAuthed: boolean;
}) {
  const commentsPanel = useContext(CommentsPanelContext);
  // Only immersive tabs have a "current item" — browse tabs render
  // grids, so comments/store context is absent there by design.
  const immersive = isImmersiveFeedTab(feedTab);
  const current = immersive ? items[index] : undefined;

  // Keep-alive set — a tab mounts on first activation and stays mounted
  // (hidden) afterwards, so its data survives tab switches. Render-phase
  // state adjustment (same pattern as use-engagement-item) avoids a
  // set-state-in-effect.
  const [visited, setVisited] = useState<ReadonlySet<DiscoveryTab>>(
    () => new Set([activeTab]),
  );
  const [prevActive, setPrevActive] = useState(activeTab);
  if (activeTab !== prevActive) {
    setPrevActive(activeTab);
    if (!visited.has(activeTab)) {
      setVisited(new Set(visited).add(activeTab));
    }
  }

  // Discovery chips — real category filters over the same picks feed.
  // "For You" (null) restores the default context-aware request. The
  // chips are panel-local: they never touch the feed's own category
  // filter. Hidden on tabs without a category-scoped picks source
  // (Following, Stores).
  const [pickCategory, setPickCategory] = useState<string | null>(null);
  const chipsVisible = CHIP_TABS.has(feedTab) && categories.length > 0;
  const chipCategory = chipsVisible ? pickCategory : null;

  // Context-aware picks — rebuilt only when the tab, item, area,
  // category filter, chip or category tree changes (useMemo keeps the
  // request identity stable for FyndPicksPanel's effect deps).
  const picksRequest: PicksRequest = useMemo(
    () =>
      buildPicksRequest({
        feedTab,
        item: current,
        area,
        categoryId,
        picksCategoryId: chipCategory,
        categories,
        isAuthed,
      }),
    [feedTab, current, area, categoryId, chipCategory, categories, isAuthed],
  );
  const commentTarget = current ? feedItemCommentTarget(current) : null;

  const onTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const pos = DISCOVERY_TAB_IDS.indexOf(activeTab);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const next =
        DISCOVERY_TAB_IDS[(pos + delta + DISCOVERY_TAB_IDS.length) % DISCOVERY_TAB_IDS.length];
      onSelectTab(next);
      document.getElementById(`discovery-tab-${next}`)?.focus();
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Tab bar — accent pill language shared with the feed tabs. */}
      <div
        role="tablist"
        aria-label="Discovery panel"
        onKeyDown={onTabKeyDown}
        className="flex shrink-0 gap-1 border-b border-border px-3 py-2.5"
      >
        {DISCOVERY_TAB_IDS.map((id) => {
          const meta = TAB_META[id];
          const Icon = meta.icon;
          const active = activeTab === id;
          return (
            <button
              key={id}
              id={`discovery-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`discovery-panel-${id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelectTab(id)}
              className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
            >
              <Icon size={14} weight={active ? "fill" : "regular"} aria-hidden />
              <span className="truncate">{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Panels — visited tabs stay mounted; only the active one shows. */}
      <div className="min-h-0 flex-1">
        {visited.has("fyndPicks") && (
          <div
            role="tabpanel"
            id="discovery-panel-fyndPicks"
            aria-labelledby="discovery-tab-fyndPicks"
            hidden={activeTab !== "fyndPicks"}
            className="flex h-full flex-col"
          >
            {/* Discovery chips — real category filters; "For You" is
                the default context-aware picks request. */}
            {chipsVisible && (
              <div
                role="group"
                aria-label="Filter picks by category"
                className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-border px-3 py-2 no-scrollbar"
              >
                <PickChip
                  label="For You"
                  active={pickCategory === null}
                  onSelect={() => setPickCategory(null)}
                />
                {categories.map((c) => (
                  <PickChip
                    key={c.id}
                    label={c.name}
                    active={pickCategory === c.id}
                    onSelect={() =>
                      setPickCategory((prev) => (prev === c.id ? null : c.id))
                    }
                  />
                ))}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <FyndPicksPanel request={picksRequest} />
            </div>
          </div>
        )}

        {visited.has("comments") && (
          <div
            role="tabpanel"
            id="discovery-panel-comments"
            aria-labelledby="discovery-tab-comments"
            hidden={activeTab !== "comments"}
            className="flex h-full flex-col"
          >
            {commentTarget ? (
              <CommentsBody
                key={`${commentTarget.targetType}:${commentTarget.targetId}`}
                targetType={commentTarget.targetType}
                targetId={commentTarget.targetId}
                onCountChange={(count) =>
                  commentsPanel.emitCount(
                    commentCountKey(
                      commentTarget.targetType,
                      commentTarget.targetId,
                    ),
                    count,
                  )
                }
              />
            ) : (
              <BrowseTabEmpty />
            )}
          </div>
        )}

        {visited.has("fromThisStore") && (
          <div
            role="tabpanel"
            id="discovery-panel-fromThisStore"
            aria-labelledby="discovery-tab-fromThisStore"
            hidden={activeTab !== "fromThisStore"}
            className="h-full overflow-y-auto"
          >
            {immersive ? (
              <FromThisStorePanel item={current} />
            ) : (
              <BrowseTabEmpty />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function PickChip({
  label,
  active,
  onSelect,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
        active
          ? "bg-foreground text-background"
          : "bg-surface-muted text-muted hover:text-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function BrowseTabEmpty() {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Storefront size={28} weight="duotone" className="text-muted" />
      <p className="text-sm font-semibold text-foreground">
        Browse tabs have no current video
      </p>
      <p className="text-xs text-muted">
        Comments and store picks appear on Window Shop, Nearby and
        Following, where a single video is on stage.
      </p>
    </div>
  );
}
