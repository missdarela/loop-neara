"use client";

/**
 * InterestPicker — multi-select chip grid over the MAIN (root)
 * categories for shopper interests. Shared by the first-run prompt
 * (bottom sheet on Window Shop) and the account profile editor so
 * both surfaces offer the identical canonical taxonomy.
 *
 * Interests are optional and never restrict browsing — this component
 * only collects ids; persistence is the caller's job
 * (PUT /users/me/interests).
 */

import { useEffect, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import {
  categoryIcon,
  fetchCategoryRoots,
  type Category,
} from "@/lib/categories";

interface InterestPickerProps {
  /** Currently selected category ids (controlled). */
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** Disable interaction while a save is in flight. */
  disabled?: boolean;
}

export function InterestPicker({
  selectedIds,
  onChange,
  disabled = false,
}: InterestPickerProps) {
  const [roots, setRoots] = useState<Category[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchCategoryRoots()
        .then((r) => {
          if (cancelled) return;
          setRoots(r);
          setStatus("ready");
        })
        .catch(() => {
          if (!cancelled) setStatus("error");
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  function toggle(id: string) {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  }

  if (status === "loading") {
    return (
      <div
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
        role="status"
        aria-label="Loading categories"
      >
        {Array.from({ length: 9 }, (_, i) => (
          <div
            key={i}
            className="h-14 animate-pulse rounded-xl bg-surface-muted"
          />
        ))}
      </div>
    );
  }

  if (status === "error" || roots.length === 0) {
    return (
      <p className="text-sm text-muted">
        Couldn&rsquo;t load categories. Check your connection and try again.
      </p>
    );
  }

  return (
    <div
      role="group"
      aria-label="Category interests"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3"
    >
      {roots.map((c) => {
        const Icon = categoryIcon(c.slug);
        const selected = selectedIds.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            disabled={disabled}
            aria-pressed={selected}
            onClick={() => toggle(c.id)}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60 ${
              selected
                ? "border-accent bg-accent-soft"
                : "border-border bg-surface hover:border-border-strong"
            }`}
          >
            <Icon
              size={20}
              weight="duotone"
              aria-hidden="true"
              className={selected ? "shrink-0 text-accent" : "shrink-0 text-muted"}
            />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {c.name}
            </span>
            {selected && (
              <CheckCircle
                size={16}
                weight="fill"
                aria-hidden="true"
                className="shrink-0 text-accent"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

