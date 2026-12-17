"use client";

/**
 * Admin category management — /admin/categories.
 *
 * Backed by /categories/admin/* which requires a JWT whose email is in
 * the backend ADMIN_EMAILS allowlist. Non-admins see the API's 403.
 *
 * Capabilities: browse the full tree (incl. deprecated), create nodes
 * (depth/type rules enforced server-side), rename, edit description,
 * toggle allowsRent on PRODUCT nodes, deprecate/restore. Category type
 * is immutable by design — deprecate + recreate instead.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle,
  PencilSimple,
  Plus,
  Tag,
} from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { categoryIcon, type Category } from "@/lib/categories";
import {
  createAdminCategory,
  getAdminCategoryTree,
  updateAdminCategory,
  type CreateCategoryInput,
} from "@/lib/categories-admin";

const inputClass =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-accent focus:outline-none";
const labelClass = "block text-xs font-medium text-muted";

interface FlatRow {
  node: Category;
  depth: number;
  trail: string;
}

function flatten(nodes: Category[], depth = 0, trail = ""): FlatRow[] {
  return nodes.flatMap((n) => {
    const path = trail ? `${trail} › ${n.name}` : n.name;
    return [
      { node: n, depth, trail: path },
      ...flatten(n.children, depth + 1, path),
    ];
  });
}

/** Nodes eligible as a parent — roots and L1 only (max depth 3). */
function parentOptions(nodes: Category[], depth = 0): FlatRow[] {
  if (depth >= 2) return [];
  return nodes.flatMap((n) => [
    { node: n, depth, trail: "" },
    ...parentOptions(n.children, depth + 1),
  ]);
}

export function CategoriesAdmin() {
  const [tree, setTree] = useState<Category[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "forbidden">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inline edit state — one row at a time.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // Create form.
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newType, setNewType] = useState<"PRODUCT" | "SERVICE" | "BOTH">("BOTH");
  const [newParentId, setNewParentId] = useState("");
  const [newAllowsRent, setNewAllowsRent] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      setTree(await getAdminCategoryTree());
      setStatus("ready");
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        setStatus("forbidden");
      } else {
        setStatus("error");
        setError(e instanceof Error ? e.message : "Failed to load categories.");
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const rows = useMemo(() => flatten(tree ?? []), [tree]);
  const parents = useMemo(() => parentOptions(tree ?? []), [tree]);

  function startEdit(row: FlatRow) {
    setEditingId(row.node.id);
    setEditName(row.node.name);
    setEditDesc(row.node.description ?? "");
  }

  async function saveEdit(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await updateAdminCategory(id, {
        name: editName.trim(),
        description: editDesc.trim() || null,
      });
      setEditingId(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Save failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleField(
    id: string,
    patch: { allowsRent?: boolean; deprecated?: boolean },
  ) {
    setBusyId(id);
    setError(null);
    try {
      await updateAdminCategory(id, patch);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreate() {
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const input: CreateCategoryInput = {
        name: newName.trim(),
        type: newType,
        ...(newDesc.trim() ? { description: newDesc.trim() } : {}),
        ...(newParentId ? { parentId: newParentId } : {}),
        ...(newType === "PRODUCT" && newAllowsRent ? { allowsRent: true } : {}),
      };
      await createAdminCategory(input);
      setNewName("");
      setNewDesc("");
      setNewAllowsRent(false);
      setShowCreate(false);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Create failed.");
    } finally {
      setCreating(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading categories">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-lg bg-surface-muted" />
        ))}
      </div>
    );
  }

  if (status === "forbidden") {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm font-semibold text-foreground">Admin access required</p>
        <p className="mt-1 text-sm text-muted">
          Your account isn&rsquo;t on the admin allowlist. Category management
          is restricted to FYND administrators.
        </p>
      </div>
    );
  }

  if (status === "error" || !tree) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">{error ?? "Couldn't load categories."}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-3 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {rows.length} categories · {tree.length} main categories
        </p>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          <Plus size={14} weight="bold" aria-hidden="true" />
          New category
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-md bg-accent-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {showCreate && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-4">
          <h3 className="text-sm font-semibold text-foreground">New category</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cat-new-name" className={labelClass}>Name</label>
              <input
                id="cat-new-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className={`${inputClass} mt-1`}
                placeholder="e.g. Phone Repairs"
              />
            </div>
            <div>
              <label htmlFor="cat-new-type" className={labelClass}>Type</label>
              <select
                id="cat-new-type"
                value={newType}
                onChange={(e) =>
                  setNewType(e.target.value as "PRODUCT" | "SERVICE" | "BOTH")
                }
                className={`${inputClass} mt-1`}
              >
                <option value="BOTH">Branch (mixed)</option>
                <option value="PRODUCT">Product</option>
                <option value="SERVICE">Service</option>
              </select>
            </div>
            <div>
              <label htmlFor="cat-new-parent" className={labelClass}>
                Parent <span className="text-muted">(empty = main category)</span>
              </label>
              <select
                id="cat-new-parent"
                value={newParentId}
                onChange={(e) => setNewParentId(e.target.value)}
                className={`${inputClass} mt-1`}
              >
                <option value="">— Main category —</option>
                {parents.map((p) => (
                  <option key={p.node.id} value={p.node.id}>
                    {"— ".repeat(p.depth + 1)}
                    {p.node.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cat-new-desc" className={labelClass}>
                Description <span className="text-muted">(optional)</span>
              </label>
              <input
                id="cat-new-desc"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className={`${inputClass} mt-1`}
                placeholder="Short description"
              />
            </div>
          </div>
          {newType === "PRODUCT" && (
            <label className="mt-3 flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={newAllowsRent}
                onChange={(e) => setNewAllowsRent(e.target.checked)}
              />
              Allow rent listings in this category
            </label>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={creating || !newName.trim()}
              className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {creating ? "Creating…" : "Create"}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md border border-border px-4 py-2 text-sm font-semibold text-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <ul className="mt-4 divide-y divide-border rounded-xl border border-border bg-surface">
        {rows.map(({ node, depth, trail }) => {
          const Icon = categoryIcon(node.slug);
          const editing = editingId === node.id;
          const busy = busyId === node.id;
          return (
            <li key={node.id} className="px-4 py-3">
              {editing ? (
                <div className="space-y-2">
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className={inputClass}
                    aria-label="Category name"
                  />
                  <input
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className={inputClass}
                    placeholder="Description"
                    aria-label="Category description"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || !editName.trim()}
                      onClick={() => void saveEdit(node.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground disabled:opacity-60"
                    >
                      <CheckCircle size={14} aria-hidden="true" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span
                    className="flex items-center gap-2"
                    style={{ paddingLeft: `${depth * 1.25}rem` }}
                  >
                    <Icon size={18} weight="duotone" className="text-muted" aria-hidden="true" />
                    <span className="text-sm font-medium text-foreground">
                      {node.name}
                    </span>
                    <span className="rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      {node.type}
                    </span>
                    {node.deprecated && (
                      <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-danger">
                        Deprecated
                      </span>
                    )}
                    {node.allowsRent && node.type === "PRODUCT" && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                        Rent ok
                      </span>
                    )}
                  </span>

                  <span className="min-w-0 flex-1 truncate text-xs text-muted" title={trail}>
                    {node.slug}
                  </span>

                  <div className="ml-auto flex items-center gap-3">
                    {node.type === "PRODUCT" && (
                      <label className="flex items-center gap-1.5 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={node.allowsRent ?? false}
                          disabled={busy}
                          onChange={(e) =>
                            void toggleField(node.id, { allowsRent: e.target.checked })
                          }
                        />
                        Rent
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() => startEdit({ node, depth, trail })}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-foreground"
                    >
                      <PencilSimple size={13} aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void toggleField(node.id, { deprecated: !node.deprecated })
                      }
                      className={`text-xs font-medium transition-colors disabled:opacity-60 ${
                        node.deprecated
                          ? "text-accent hover:underline"
                          : "text-muted hover:text-danger"
                      }`}
                    >
                      {node.deprecated ? "Restore" : "Deprecate"}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
        <Tag size={13} aria-hidden="true" />
        Deprecated categories stay resolvable for historical listings but are
        hidden from pickers, search and browsing. Type changes require
        deprecating and recreating the category.
      </p>
    </div>
  );
}
