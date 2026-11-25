"use client";

/**
 * Step 2 — Category
 * Loads the top-level category list from /api/categories and lets the
 * vendor pick a primary category for their store. Optional step.
 */

import { CheckCircle, ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { getStoredToken } from "@/lib/token-storage";
import type { DraftForm } from "./types";

interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  type: string;
  children: ApiCategory[];
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function validateStep2(_: DraftForm): Record<string, string> {
  return {};
}

interface Props {
  form: DraftForm;
  onChange: (patch: Partial<DraftForm>) => void;
  errors: Record<string, string>;
}

type Status = "loading" | "ready" | "error";

export function Step2Category({ form, onChange }: Props) {
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setStatus("loading");
      try {
        const token = getStoredToken();
        const res = await apiRequest<{ categories: ApiCategory[] }>(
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

  const q = query.trim().toLowerCase();

  const visible = useMemo(() => {
    if (!q) return categories;
    const walk = (nodes: ApiCategory[]): ApiCategory[] =>
      nodes.flatMap((n) => [
        ...(n.name.toLowerCase().includes(q) ? [n] : []),
        ...walk(n.children),
      ]);
    return walk(categories);
  }, [categories, q]);

  function select(cat: ApiCategory) {
    if (form.primaryCategoryId === cat.id) {
      onChange({ primaryCategoryId: "", primaryCategoryName: "" });
    } else {
      onChange({ primaryCategoryId: cat.id, primaryCategoryName: cat.name });
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-4">
      <p className="text-sm text-muted">
        Choose the category that best describes your store.
        You can skip this and set it later.
      </p>

      {/* Search */}
      <div className="relative">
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
          className="w-full rounded-full border border-transparent bg-surface-muted py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </div>

      {/* Loading */}
      {status === "loading" && (
        <div
          role="status"
          aria-label="Loading categories"
          className="grid grid-cols-2 gap-3"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-surface-muted" />
          ))}
        </div>
      )}

      {/* Error */}
      {status === "error" && (
        <p role="alert" className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-danger">
          Couldn&apos;t load categories. You can skip this step and set your category later.
        </p>
      )}

      {/* Category list */}
      {status === "ready" && (
        <>
          {visible.length === 0 ? (
            <p className="text-sm text-muted">No categories match &ldquo;{query}&rdquo;.</p>
          ) : (
            <ul className="divide-y divide-border">
              {visible.map((cat) => {
                const selected = form.primaryCategoryId === cat.id;
                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => select(cat)}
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
                        <ArrowRight size={16} aria-hidden="true" className="text-muted" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {form.primaryCategoryId && (
        <p className="text-sm text-muted">
          Selected:{" "}
          <span className="font-medium text-foreground">{form.primaryCategoryName}</span>
        </p>
      )}
    </div>
  );
}
