"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { StoreEditor } from "@/components/dashboard/StoreEditor";
import { useVendorDashboard } from "@/components/dashboard/VendorDashboardContext";

export default function EditStorePage() {
  const params = useParams<{ storeId: string }>();
  const { stores, loading, error } = useVendorDashboard();
  const store = stores.find((s) => s.id === params.storeId);

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-surface-muted" />;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">{error}</p>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">Store not found.</p>
        <Link
          href="/dashboard/stores"
          className="mt-3 inline-block text-sm font-semibold text-accent"
        >
          Back to stores
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-bold text-foreground">{store.name}</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        Edit store details, media, contacts and operations.
      </p>
      <StoreEditor store={store} />
    </div>
  );
}
