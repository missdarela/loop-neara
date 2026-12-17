"use client";

/**
 * Create Listing — Screen 2: "Choose a category"
 *
 * Drill-down picker over the 3-level category tree
 * (main → subcategory → listing type leaf). Branches drill in;
 * leaves select. A legacy branch whose type matches the listing type
 * stays selectable via an "All of …" row inside its level, preserving
 * the old flat behaviour. Search flattens the tree to selectable
 * nodes and shows each match with its full path.
 * Selection is stored in the shared wizard draft; Next stays disabled
 * until a selection exists.
 */

import {
  ArrowLeft,
  ArrowRight,
  CaretRight,
  CheckCircle,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  categoryIcon,
  categoryPathName,
  categoryOwnAllowsRent,
  fetchCategories,
  isLeaf,
  type Category,
} from "@/lib/categories";
import { useCreateListing } from "./CreateListingContext";
import { ListingWizardShell } from "./ListingWizardShell";

const STEP = 2;

type Status = "loading" | "ready" | "error";

/** A flattened selectable node plus its ancestor trail. */
interface SearchHit {
  node: Category;
  trail: Category[];
}

export function ListingCategoryStep() {
  const router = useRouter();
  const { draft, setCategory, setListingMode } = useCreateListing();

  const [categories, setCategories] = useState<Category[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [query, setQuery] = useState("");
  /** Drilled-in branch stack — empty means the top level. */
  const [path, setPath] = useState<Category[]>([]);

  // Re-fetch whenever the listing type changes (product vs service trees)
  useEffect(() => {
    let cancelled = false;
    // Defer so the loading flag isn't set synchronously inside the effect.
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const cats = await fetchCategories(draft.type);
        if (!cancelled) {
          setCategories(cats);
          setStatus("ready");
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft.type]);

  /** Leaves always select; a branch only selects when its type equals
      the listing type (legacy 2-level categories). */
  const isSelectable = (c: Category) => isLeaf(c) || c.type === draft.type;

  /** Nodes at the current drill level. */
  const level = path.length ? path[path.length - 1].children : categories;
  const current = path.length ? path[path.length - 1] : null;

  const q = query.trim().toLowerCase();

  // Search flattens the whole tree to selectable nodes matching `q`.
  const hits = useMemo(() => {
    if (!q) return [];
    const out: SearchHit[] = [];
    const walk = (nodes: Category[], ancestors: Category[]) => {
      for (const node of nodes) {
        const trail = [...ancestors, node];
        if (isSelectable(node) && node.name.toLowerCase().includes(q)) {
          out.push({ node, trail });
        }
        walk(node.children, trail);
      }
    };
    walk(categories, []);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, q, draft.type]);

  function pick(trail: Category[]) {
    const leaf = trail[trail.length - 1];
    // Use the category's own allowsRent — NOT subtree-aggregated modes.
    // A parent whose children allow rent carries modes=["SALE","RENT"] even
    // when its own allowsRent is false; using modes here caused D1.
    setCategory(leaf.id, categoryPathName(trail), categoryOwnAllowsRent(leaf));
  }

  function drillInto(node: Category) {
    setPath((p) => [...p, node]);
  }

  function handleNext() {
    if (!draft.categoryId) return;
    router.push("/listings/new/options");
  }

  /** One selectable row — check when selected, arrow otherwise. */
  function renderSelectableRow(trail: Category[], label?: string) {
    const node = trail[trail.length - 1];
    const selected = draft.categoryId === node.id;
    const Icon = categoryIcon(node.slug);
    return (
      <li key={node.id}>
        <button
          type="button"
          onClick={() => pick(trail)}
          aria-pressed={selected}
          className={`flex w-full items-center gap-3 rounded-lg px-1 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
            selected ? "text-accent" : "text-foreground"
          }`}
        >
          <Icon
            size={20}
            weight="duotone"
            aria-hidden="true"
            className={selected ? "text-accent" : "text-muted"}
          />
          <span className="flex-1">
            <span className="text-sm font-medium">{label ?? node.name}</span>
            {node.description && (
              <span className="mt-0.5 block text-xs text-muted">
                {node.description}
              </span>
            )}
            {trail.length > 1 && (
              <span className="mt-0.5 block text-xs text-muted">
                {categoryPathName(trail.slice(0, -1))}
              </span>
            )}
          </span>
          {selected ? (
            <CheckCircle
              size={18}
              weight="fill"
              aria-hidden="true"
              className="text-accent"
            />
          ) : (
            <ArrowRight size={16} aria-hidden="true" className="text-muted" />
          )}
        </button>
      </li>
    );
  }

  /** One branch row — drills a level deeper. */
  function renderBranchRow(trail: Category[]) {
    const node = trail[trail.length - 1];
    const Icon = categoryIcon(node.slug);
    return (
      <li key={node.id}>
        <button
          type="button"
          onClick={() => drillInto(node)}
          className="flex w-full items-center gap-3 rounded-lg px-1 py-3.5 text-left text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Icon
            size={20}
            weight="duotone"
            aria-hidden="true"
            className="text-muted"
          />
          <span className="flex-1">
            <span className="text-sm font-medium">{node.name}</span>
            {node.description && (
              <span className="mt-0.5 block text-xs text-muted">
                {node.description}
              </span>
            )}
          </span>
          <CaretRight size={16} aria-hidden="true" className="text-muted" />
        </button>
      </li>
    );
  }

  const searching = q.length > 0;

  return (
    <ListingWizardShell
      step={STEP}
      title="Choose a category"
      subtitle={`Select the category that best fits your ${
        draft.type === "SERVICE" ? "service" : "product"
      }.`}
      backHref="/listings/new"
      backLabel="Back to listing type"
      onNext={handleNext}
      nextDisabled={!draft.categoryId}
      nextDisabledHint="Choose a category to continue."
    >
      {/* Search */}
      <div className="relative mt-5">
        <MagnifyingGlass
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search categories..."
          aria-label="Search categories"
          className="w-full rounded-full border border-transparent bg-surface-muted py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </div>

      {/* Loading skeletons */}
      {status === "loading" && (
        <div
          className="mt-6 grid grid-cols-3 gap-3"
          role="status"
          aria-label="Loading categories"
        >
          {Array.from({ length: 9 }, (_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-surface-muted"
            />
          ))}
        </div>
      )}

      {/* Fetch failure */}
      {status === "error" && (
        <div role="alert" className="mt-6 rounded-2xl border border-accent/30 bg-accent-soft p-5 text-sm text-danger">
          Couldn’t load categories. Check your connection and{" "}
          <button
            type="button"
            onClick={() => router.refresh()}
            className="font-semibold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
          >
            try again
          </button>
          .
        </div>
      )}

      {status === "ready" && searching && (
        <section aria-label="Matching categories" className="mt-6">
          {hits.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No categories match “{query}”.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {hits.map((h) => renderSelectableRow(h.trail))}
            </ul>
          )}
        </section>
      )}

      {status === "ready" && !searching && (
        <section aria-label="Categories" className="mt-6">
          {/* Breadcrumb back-nav once drilled in */}
          {current && (
            <div className="mb-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPath((p) => p.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm font-semibold text-accent transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                Back
              </button>
              <span className="truncate text-sm text-muted">
                {categoryPathName(path)}
              </span>
            </div>
          )}

          <h2 className="text-sm font-semibold">
            {current ? current.name : "All categories"}
          </h2>

          {level.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No {draft.type === "SERVICE" ? "service" : "product"} listing
              types here yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {/* Legacy type-matching branches stay selectable as a whole. */}
              {current && isSelectable(current) && !isLeaf(current)
                ? renderSelectableRow(path, `All of ${current.name}`)
                : null}
              {level.map((node) =>
                isLeaf(node)
                  ? renderSelectableRow([...path, node])
                  : renderBranchRow([...path, node]),
              )}
            </ul>
          )}
        </section>
      )}

      {/* Sale/Rent — only for PRODUCT categories whose subtree allows RENT.
          SERVICE listings never see product modes. */}
      {draft.type === "PRODUCT" && draft.categoryId && draft.categoryAllowsRent && (
        <section aria-label="Listing mode" className="mt-6">
          <h2 className="text-sm font-semibold">How will this be listed?</h2>
          <div
            role="radiogroup"
            aria-label="Listing mode"
            className="mt-3 grid grid-cols-2 gap-3"
          >
            {(["SALE", "RENT"] as const).map((mode) => {
              const selected = draft.listingMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setListingMode(mode)}
                  className={`rounded-2xl border px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    selected
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-border bg-surface text-foreground hover:border-accent/50"
                  }`}
                >
                  <span className="block text-sm font-semibold">
                    {mode === "SALE" ? "For sale" : "For rent"}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {mode === "SALE"
                      ? "Buyers can purchase this item."
                      : "Customers can rent this item."}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </ListingWizardShell>
  );
}
