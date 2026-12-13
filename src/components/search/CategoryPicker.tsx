"use client";

/**
 * CategoryPicker — hierarchical category selector for the Search page.
 *
 * Replaces the native <select> (which rendered the whole tree as one
 * long indented list). Browsing drills one level at a time: parent rows
 * reveal their children, leaf rows select immediately, and the first row
 * inside a branch ("Everything in X") selects the branch itself — the
 * backend expands a branch id to its whole descendant set, so every
 * node stays selectable at any depth.
 *
 * Presentation is responsive from one markup tree: below md it renders
 * as a bottom sheet over a dimmed backdrop; at md+ it anchors as a
 * popover under the trigger. The panel always contains a search field
 * that matches names across the entire tree and shows each match's
 * ancestor path, so deep categories stay reachable without drilling.
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  MagnifyingGlass,
  Tag,
  X,
} from "@phosphor-icons/react";
import { matchCategories } from "@/lib/search-suggest";
import type { Category } from "@/lib/categories";

/** Cap on flattened search rows — the tree is a few hundred nodes max. */
const SEARCH_MAX = 30;

/** Ancestor chain (root→node) for `id`, or null when absent from `forest`. */
function findPath(forest: Category[], id: string): Category[] | null {
  for (const node of forest) {
    if (node.id === id) return [node];
    const sub = findPath(node.children, id);
    if (sub) return [node, ...sub];
  }
  return null;
}

export function CategoryPicker({
  categories,
  value,
  onSelect,
}: {
  /** Pruned, already type-scoped tree (merged for the "all" scope). */
  categories: Category[];
  /** Currently applied categoryId ("" = all categories). */
  value: string;
  /** Called with the chosen id, or null to clear the filter. */
  onSelect: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  /** Drill stack — empty shows the roots. */
  const [path, setPath] = useState<Category[]>([]);
  const [query, setQuery] = useState("");

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const selectedPath = useMemo(
    () => (value ? findPath(categories, value) : null),
    [categories, value],
  );

  const levelNodes = path.length > 0 ? path[path.length - 1].children : categories;
  const parentNode = path.length > 0 ? path[path.length - 1] : null;

  const searching = query.trim().length > 0;
  const searchRows = useMemo(
    () => (searching ? matchCategories(query, categories).slice(0, SEARCH_MAX) : []),
    [searching, query, categories],
  );

  function close() {
    setOpen(false);
    setPath([]);
    setQuery("");
    triggerRef.current?.focus();
  }

  function choose(id: string | null) {
    onSelect(id);
    close();
  }

  // Outside pointer-down closes; Escape closes. Scroll lock keeps the
  // bottom sheet from fighting the page scroll on small screens.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) {
        return;
      }
      setOpen(false);
      setPath([]);
      setQuery("");
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPath([]);
        setQuery("");
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    searchRef.current?.focus();
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  /** Arrow/Home/End move focus across the visible row buttons. */
  function onListKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>("[data-cat-item]") ?? [],
    );
    if (items.length === 0) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : Math.min(Math.max(i + (e.key === "ArrowDown" ? 1 : -1), 0), items.length - 1);
    items[next]?.focus();
  }

  const triggerLabel = selectedPath
    ? selectedPath.map((c) => c.name).join(" › ")
    : "All categories";

  const rowClass =
    "flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent";
  const selectedRowClass =
    "bg-accent-soft font-semibold text-foreground";

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (open) {
            setOpen(false);
            setPath([]);
            setQuery("");
          } else {
            setOpen(true);
          }
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Filter by category: ${triggerLabel}`}
        className="inline-flex h-8 max-w-56 items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 text-xs font-semibold text-foreground transition-colors hover:border-border-strong focus:border-accent focus:outline-none"
      >
        <Tag size={13} weight="bold" className="shrink-0 text-muted" aria-hidden="true" />
        <span className="truncate">{triggerLabel}</span>
        <CaretDown
          size={12}
          weight="bold"
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <>
          {/* Mobile backdrop — the sheet is fixed, so this only shows <md. */}
          <div
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
            aria-hidden="true"
            onClick={() => {
              setOpen(false);
              setPath([]);
              setQuery("");
            }}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Choose a category"
            className="fixed inset-x-3 bottom-3 z-50 flex max-h-[75dvh] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:top-full md:mt-2 md:max-h-96 md:w-80"
          >
            {/* Search field — always reachable, filters the whole tree. */}
            <div className="border-b border-border p-2">
              <div className="relative">
                <MagnifyingGlass
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search categories"
                  aria-label="Search categories"
                  autoComplete="off"
                  className="no-native-search-clear h-9 w-full rounded-full border border-border bg-surface-muted pl-9 pr-8 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      searchRef.current?.focus();
                    }}
                    aria-label="Clear category search"
                    className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-foreground"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Breadcrumbs — visible while drilled in (browse mode only). */}
            {!searching && path.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-2 py-1.5 text-xs no-scrollbar">
                <button
                  type="button"
                  onClick={() => setPath(path.slice(0, -1))}
                  aria-label={
                    path.length > 1
                      ? `Back to ${path[path.length - 2].name}`
                      : "Back to all categories"
                  }
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  <CaretLeft size={14} weight="bold" aria-hidden="true" />
                </button>
                {path.map((node, i) => (
                  <span key={node.id} className="flex shrink-0 items-center gap-1">
                    {i > 0 && (
                      <CaretRight
                        size={10}
                        weight="bold"
                        className="text-muted"
                        aria-hidden="true"
                      />
                    )}
                    {i === path.length - 1 ? (
                      <span className="px-1 font-semibold text-foreground">
                        {node.name}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPath(path.slice(0, i + 1))}
                        className="rounded px-1 py-0.5 text-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                      >
                        {node.name}
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}

            {/* Rows */}
            <div
              className="min-h-0 flex-1 overflow-y-auto p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
              onKeyDown={onListKeyDown}
            >
              {searching ? (
                searchRows.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-muted">
                    No categories match &ldquo;{query.trim()}&rdquo;.
                  </p>
                ) : (
                  searchRows.map((m) => {
                    const active = value === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        data-cat-item
                        onClick={() => choose(m.id)}
                        className={`${rowClass} ${active ? selectedRowClass : ""}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{m.name}</span>
                          {m.path.length > 0 && (
                            <span className="block truncate text-[11px] text-muted">
                              {m.path.join(" › ")}
                            </span>
                          )}
                        </span>
                        {active && (
                          <Check
                            size={15}
                            weight="bold"
                            className="shrink-0 text-accent"
                            aria-label="Selected"
                          />
                        )}
                      </button>
                    );
                  })
                )
              ) : (
                <>
                  {/* Clear / select-the-branch row. */}
                  <button
                    type="button"
                    data-cat-item
                    onClick={() => choose(parentNode ? parentNode.id : null)}
                    className={`${rowClass} ${
                      (parentNode ? value === parentNode.id : !value)
                        ? selectedRowClass
                        : ""
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {parentNode ? `Everything in ${parentNode.name}` : "All categories"}
                    </span>
                    {(parentNode ? value === parentNode.id : !value) && (
                      <Check
                        size={15}
                        weight="bold"
                        className="shrink-0 text-accent"
                        aria-label="Selected"
                      />
                    )}
                  </button>

                  {levelNodes.map((node) => {
                    const hasChildren = node.children.length > 0;
                    const active = value === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        data-cat-item
                        onClick={() => {
                          if (hasChildren) setPath([...path, node]);
                          else choose(node.id);
                        }}
                        aria-label={
                          hasChildren
                            ? `${node.name}, ${node.children.length} subcategories`
                            : node.name
                        }
                        className={`${rowClass} ${active ? selectedRowClass : ""}`}
                      >
                        <span className="min-w-0 flex-1 truncate">{node.name}</span>
                        {hasChildren ? (
                          <CaretRight
                            size={14}
                            weight="bold"
                            className="shrink-0 text-muted"
                            aria-hidden="true"
                          />
                        ) : (
                          active && (
                            <Check
                              size={15}
                              weight="bold"
                              className="shrink-0 text-accent"
                              aria-label="Selected"
                            />
                          )
                        )}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
