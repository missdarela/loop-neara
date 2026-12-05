"use client";

import Link from "next/link";
import { ArrowRight, Plus, Storefront } from "@phosphor-icons/react";
import { useVendorDashboard } from "./VendorDashboardContext";

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-accent-soft text-accent",
  INACTIVE: "bg-surface-muted text-muted",
  SUSPENDED: "bg-danger/10 text-danger",
};

export function StoresList() {
  const { stores, loading, error, activeStoreId, setActiveStoreId } =
    useVendorDashboard();

  if (loading) {
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-surface-muted" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-foreground">Stores</h1>
          <p className="mt-1 text-sm text-muted">
            {stores.length} {stores.length === 1 ? "store" : "stores"} on this
            vendor account.
          </p>
        </div>
        <Link
          href="/dashboard/stores/new"
          className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          Add store
        </Link>
      </div>

      {stores.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-border-strong bg-surface px-6 py-16 text-center">
          <Storefront size={40} className="mb-3 text-muted" aria-hidden="true" />
          <p className="text-base font-semibold text-foreground">No stores yet</p>
          <p className="mt-1 max-w-xs text-sm text-muted">
            Create your first store to start listing products and services.
          </p>
          <Link
            href="/dashboard/stores/new"
            className="mt-4 rounded-full bg-accent px-4 py-2 text-sm font-bold text-accent-foreground"
          >
            Create a store
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {stores.map((store) => {
            const isActive = store.id === activeStoreId;
            return (
              <li
                key={store.id}
                className={`flex items-center gap-4 rounded-xl border bg-surface p-4 ${
                  isActive ? "border-accent" : "border-border"
                }`}
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-muted">
                  {store.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={store.logoUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Storefront size={20} className="text-muted" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {store.name}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${STATUS_STYLES[store.status] ?? "bg-surface-muted text-muted"}`}
                    >
                      {store.status.toLowerCase()}
                    </span>
                    {isActive && (
                      <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    /stores/{store.slug}
                    {store.category ? ` · ${store.category.name}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => setActiveStoreId(store.id)}
                      className="rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-border-strong"
                    >
                      Set active
                    </button>
                  )}
                  <Link
                    href={`/dashboard/stores/${store.id}`}
                    className="flex items-center gap-1 rounded-md bg-accent-soft px-2.5 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
                  >
                    Manage
                    <ArrowRight size={12} aria-hidden="true" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
