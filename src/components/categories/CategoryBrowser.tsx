"use client";

/**
 * Shared category browser — the single hierarchical category
 * navigation used wherever shoppers drill the taxonomy (Search page
 * browse section today; reusable by any future browse surface).
 *
 * Behaviour:
 * - Root level shows the main categories as a card grid.
 * - Branch cards drill one level deeper; leaf cards select.
 * - Branches can also be selected wholesale ("All of X") when
 *   `branchSelectable` — the backend expands a branch id to its whole
 *   descendant set, so this is a real filter, not a dead end.
 * - Search flattens the entire tree and returns `{ node, trail }`
 *   hits; picking a hit selects that node directly.
 * - Breadcrumb + Back restore position; the drilled path is stored as
 *   node ids and re-resolved against the current `tree` prop, so a
 *   tree swap (e.g. PRODUCT ↔ SERVICE) never leaves stale nodes.
 *
 * The component is data-driven only — names, icons, hierarchy and
 * availability all come from the category API via `lib/categories`.
 */

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  CaretRight,
  CheckCircle,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import {
  categoryIcon,
  categoryPathName,
  isLeaf,
  type Category,
} from "@/lib/categories";

interface CategoryBrowserProps {
  /** Pruned tree to browse (already type-scoped by the caller). */
  tree: Category[];
  /** Currently selected node id — renders a check on its card. */
  selectedId?: string | null;
  /** Called with the picked node and its ancestor trail (root→node). */
  onSelect: (node: Category, trail: Category[]) => void;
  /** Allow picking a non-leaf as "All of X". Default true. */
  branchSelectable?: boolean;
  /** Show the in-panel category search. Default true. */
  searchable?: boolean;
  /** Optional heading above the grid. */
  title?: string;
  className?: string;
}

interface Hit {
  node: Category;
  trail: Category[];
}

/** Depth-first flatten to selectable rows with ancestor trails. */
function flattenHits(nodes: Category[], trail: Category[] = []): Hit[] {
  return nodes.flatMap((node) => {
    const next = [...trail, node];
    return [{ node, trail: next }, ...flattenHits(node.children, next)];
  });
}

/** Re-resolve a stored id path against the current tree. */
function resolveTrail(tree: Category[], ids: string[]): Category[] {
  const trail: Category[] = [];
  let level = tree;
  for (const id of ids) {
    const node = level.find((c) => c.id === id);
    if (!node) break;
    trail.push(node);
    level = node.children;
  }
  return trail;
}

function normalize(term: string): string {
  return term.trim().replace(/\s+/g, " ").toLowerCase();
}

export function CategoryBrowser({
  tree,
  selectedId = null,
  onSelect,
  branchSelectable = true,
  searchable = true,
  title,
  className = "",
}: CategoryBrowserProps) {
  /** Drilled path as node ids — re-resolved on every render. */
  const [pathIds, setPathIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  const path = useMemo(() => resolveTrail(tree, pathIds), [tree, pathIds]);
  const current = path.length > 0 ? path[path.length - 1] : null;
  const level = current ? current.children : tree;

  const hits = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    const all = flattenHits(tree);
    return all
      .filter((h) => h.node.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const an = a.node.name.toLowerCase();
        const bn = b.node.name.toLowerCase();
        const rank = (n: string) =>
          n === q ? 0 : n.startsWith(q) ? 1 : 2;
        return rank(an) - rank(bn);
      })
      .slice(0, 30);
  }, [tree, query]);

  const searching = normalize(query).length > 0;

  function drillInto(node: Category) {
    setPathIds((ids) => [...ids, node.id]);
    setQuery("");
  }

  function goBack() {
    setPathIds((ids) => ids.slice(0, -1));
    setQuery("");
  }

  function goHome() {
    setPathIds([]);
    setQuery("");
  }

  function pick(node: Category, trail: Category[]) {
    onSelect(node, trail);
    setQuery("");
  }

  return (
    <div className={className}>
      {title && <h2 className="text-sm font-semibold">{title}</h2>}

      {searchable && (
        <div className="relative mt-3">
          <MagnifyingGlass
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search categories…"
            aria-label="Search categories"
            className="w-full rounded-full border border-transparent bg-surface-muted py-2.5 pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      )}

      {/* Breadcrumb — only while drilled in. */}
      {path.length > 0 && !searching && (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </button>
          <button
            type="button"
            onClick={goHome}
            className="truncate text-sm text-muted transition-colors hover:text-foreground"
          >
            {categoryPathName(path)}
          </button>
        </div>
      )}

      {searching ? (
        <ul className="mt-3 divide-y divide-border" aria-label="Matching categories">
          {hits.length === 0 ? (
            <li className="py-3 text-sm text-muted">
              No categories match “{query}”.
            </li>
          ) : (
            hits.map((h) => {
              const selected = selectedId === h.node.id;
              const Icon = categoryIcon(h.node.slug);
              return (
                <li key={h.node.id}>
                  <button
                    type="button"
                    onClick={() => pick(h.node, h.trail)}
                    aria-pressed={selected}
                    className={`flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      selected ? "text-accent" : "text-foreground"
                    }`}
                  >
                    <Icon
                      size={20}
                      weight="duotone"
                      aria-hidden="true"
                      className={selected ? "text-accent" : "text-muted"}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {h.node.name}
                      </span>
                      {h.trail.length > 1 && (
                        <span className="block truncate text-xs text-muted">
                          {categoryPathName(h.trail.slice(0, -1))}
                        </span>
                      )}
                    </span>
                    {selected && (
                      <CheckCircle
                        size={18}
                        weight="fill"
                        aria-hidden="true"
                        className="shrink-0 text-accent"
                      />
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : level.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          {current ? `Nothing under ${current.name} yet.` : "No categories yet."}
        </p>
      ) : (
        <ul
          className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3"
          aria-label={current ? current.name : "All categories"}
        >
          {level.map((node) => {
            const Icon = categoryIcon(node.slug);
            const leaf = isLeaf(node);
            const selected = selectedId === node.id;
            return (
              <li key={node.id} className="relative">
                <button
                  type="button"
                  onClick={() => (leaf ? pick(node, [...path, node]) : drillInto(node))}
                  aria-pressed={selected}
                  className={`flex h-full w-full flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    selected
                      ? "border-accent bg-accent-soft"
                      : "border-border bg-surface hover:border-border-strong"
                  }`}
                >
                  <span className="flex w-full items-center justify-between">
                    <Icon
                      size={22}
                      weight="duotone"
                      aria-hidden="true"
                      className={selected ? "text-accent" : "text-muted"}
                    />
                    {selected ? (
                      <CheckCircle
                        size={18}
                        weight="fill"
                        aria-hidden="true"
                        className="text-accent"
                      />
                    ) : leaf ? null : (
                      <CaretRight
                        size={16}
                        aria-hidden="true"
                        className="text-muted"
                      />
                    )}
                  </span>
                  <span className="text-sm font-semibold leading-tight">
                    {node.name}
                  </span>
                  {node.description && (
                    <span className="line-clamp-2 text-xs text-muted">
                      {node.description}
                    </span>
                  )}
                </button>
                {!leaf && branchSelectable && (
                  <button
                    type="button"
                    onClick={() => pick(node, [...path, node])}
                    className="absolute bottom-2 right-2 rounded-full bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    All
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

