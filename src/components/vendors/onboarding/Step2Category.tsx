"use client";

/**
 * Step 2 — Category
 * Loads the category tree from /api/categories and lets the vendor
 * pick one required primary category plus any number of optional
 * secondary categories for their store.
 */

import {
  CheckCircle,
  ArrowRight,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { getStoredToken } from "@/lib/token-storage";
import {
  buildCategoryNameMap,
  flattenCategoryTree,
  searchCategoryTree,
  selectPrimaryCategory,
  toggleSecondaryCategory,
  validateCategorySelection,
  type CategoryNode,
} from "@/lib/onboarding-categories";
import type { DraftForm } from "./types";

export function validateStep2(form: DraftForm): Record<string, string> {
  return validateCategorySelection(form.primaryCategoryId);
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
}

type Status = "loading" | "ready" | "error";

const inputClass =
  "w-full rounded-full border border-transparent bg-surface-muted py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";

export function Step2Category({ form, onChange, errors }: Props) {
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [query, setQuery] = useState("");
  const [secondaryQuery, setSecondaryQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const token = getStoredToken();
        const res = await apiRequest<{ categories: CategoryNode[] }>(
          "/categories",
          { token },
        );
        if (!cancelled) {
          setCategories(res.categories);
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
  }, []);

  // Resolve the primary category name from the API once the tree loads,
  // so a resumed draft shows its name on the Review step too.
  useEffect(() => {
    if (
      status !== "ready" ||
      !form.primaryCategoryId ||
      form.primaryCategoryName
    ) {
      return;
    }
    const name = buildCategoryNameMap(categories).get(form.primaryCategoryId);
    if (name) {
      onChange({ primaryCategoryName: name });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, categories]);

  const q = query.trim();

  // Primary list: top-level nodes until the vendor searches.
  const visible = useMemo(
    () => (q ? searchCategoryTree(categories, q) : categories),
    [categories, q],
  );

  // Secondary options: the full flattened tree minus the primary.
  const secondaryOptions = useMemo(() => {
    const sq = secondaryQuery.trim().toLowerCase();
    return flattenCategoryTree(categories)
      .filter((c) => c.id !== form.primaryCategoryId)
      .filter((c) => !sq || c.name.toLowerCase().includes(sq));
  }, [categories, secondaryQuery, form.primaryCategoryId]);

  const nameById = useMemo(() => buildCategoryNameMap(categories), [categories]);

  const selectedSecondaryNames = useMemo(
    () =>
      form.secondaryCategoryIds
        .map((id) => nameById.get(id))
        .filter((n): n is string => Boolean(n)),
    [form.secondaryCategoryIds, nameById],
  );

  function selectPrimary(cat: CategoryNode) {
    if (form.primaryCategoryId === cat.id) {
      onChange({ primaryCategoryId: "", primaryCategoryName: "" });
      return;
    }
    const next = selectPrimaryCategory(cat.id, form.secondaryCategoryIds);
    onChange({
      primaryCategoryId: next.primaryCategoryId,
      primaryCategoryName: cat.name,
      secondaryCategoryIds: next.secondaryCategoryIds,
    });
  }

  function toggleSecondary(cat: CategoryNode) {
    onChange({
      secondaryCategoryIds: toggleSecondaryCategory(
        form.secondaryCategoryIds,
        cat.id,
        form.primaryCategoryId,
      ),
    });
  }

  function removeSecondary(id: string) {
    onChange({
      secondaryCategoryIds: form.secondaryCategoryIds.filter((s) => s !== id),
    });
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      {/* ── Primary category (required) ─────────────────────────── */}
      <section aria-labelledby="primary-category-heading">
        <h2
          id="primary-category-heading"
          className="text-sm font-semibold text-foreground"
        >
          Primary category <span className="text-danger">*</span>
        </h2>
        <p className="mt-1 text-sm text-muted">
          Choose the category that best describes your store.
        </p>

        {/* Search */}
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
            aria-label="Search primary categories"
            className={inputClass}
          />
        </div>

        {/* Loading */}
        {status === "loading" && (
          <div
            role="status"
            aria-label="Loading categories"
            className="mt-3 grid grid-cols-2 gap-3"
          >
            {Array.from({ length: 8 }, (_, i) => (
              <div
                key={i}
                className="h-14 animate-pulse rounded-lg bg-surface-muted"
              />
            ))}
          </div>
        )}

        {/* Error */}
        {status === "error" && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-accent-soft px-4 py-3 text-sm text-danger"
          >
            Couldn&apos;t load categories. Please check your connection and try
            again.
          </p>
        )}

        {/* Category list */}
        {status === "ready" && (
          <>
            {visible.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                No categories match &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {visible.map((cat) => {
                  const selected = form.primaryCategoryId === cat.id;
                  return (
                    <li key={cat.id}>
                      <button
                        type="button"
                        onClick={() => selectPrimary(cat)}
                        aria-pressed={selected}
                        className={`flex w-full items-center gap-3 rounded-lg px-1 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                          selected ? "text-accent" : "text-foreground"
                        }`}
                      >
                        <span className="flex-1">
                          <span className="text-sm font-medium">{cat.name}</span>
                          {cat.description && (
                            <span className="mt-0.5 block text-xs text-muted">
                              {cat.description}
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
                          <ArrowRight
                            size={16}
                            aria-hidden="true"
                            className="text-muted"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {errors.primaryCategoryId && (
          <p className="mt-2 text-xs text-danger" role="alert">
            {errors.primaryCategoryId}
          </p>
        )}
      </section>

      {/* ── Secondary categories (optional) ─────────────────────── */}
      <section aria-labelledby="secondary-category-heading">
        <h2
          id="secondary-category-heading"
          className="text-sm font-semibold text-foreground"
        >
          Secondary categories{" "}
          <span className="font-normal text-muted">(optional)</span>
        </h2>
        <p className="mt-1 text-sm text-muted">
          Add related categories so buyers can find your store in more places.
          Your primary category can&apos;t be selected here.
        </p>

        {/* Selected chips */}
        {form.secondaryCategoryIds.length > 0 && (
          <ul
            className="mt-3 flex flex-wrap gap-2"
            aria-label="Selected secondary categories"
          >
            {form.secondaryCategoryIds.map((id) => {
              const name = nameById.get(id) ?? id;
              return (
                <li
                  key={id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-medium text-foreground"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() => removeSecondary(id)}
                    aria-label={`Remove ${name}`}
                    className="rounded-full p-0.5 text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <X size={12} weight="bold" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Secondary search */}
        <div className="relative mt-3">
          <MagnifyingGlass
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={secondaryQuery}
            onChange={(e) => setSecondaryQuery(e.target.value)}
            placeholder="Search secondary categories…"
            aria-label="Search secondary categories"
            className={inputClass}
          />
        </div>

        {status === "ready" && (
          <>
            {secondaryOptions.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                {secondaryQuery.trim()
                  ? `No categories match “${secondaryQuery.trim()}”.`
                  : "No additional categories available."}
              </p>
            ) : (
              <ul className="mt-2 max-h-64 divide-y divide-border overflow-y-auto">
                {secondaryOptions.map((cat) => {
                  const selected = form.secondaryCategoryIds.includes(cat.id);
                  return (
                    <li key={cat.id}>
                      <button
                        type="button"
                        onClick={() => toggleSecondary(cat)}
                        aria-pressed={selected}
                        className={`flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                          selected ? "text-accent" : "text-foreground"
                        }`}
                      >
                        <span className="flex-1">
                          <span className="text-sm font-medium">{cat.name}</span>
                        </span>
                        {selected ? (
                          <CheckCircle
                            size={18}
                            weight="fill"
                            aria-hidden="true"
                            className="text-accent"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="h-4 w-4 rounded-full border border-muted"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {selectedSecondaryNames.length > 0 && (
          <p className="mt-3 text-sm text-muted">
            Selected:{" "}
            <span className="font-medium text-foreground">
              {selectedSecondaryNames.join(", ")}
            </span>
          </p>
        )}
      </section>
    </div>
  );
}
