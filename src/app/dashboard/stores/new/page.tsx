import type { Metadata } from "next";
import { StoreEditor } from "@/components/dashboard/StoreEditor";

export const metadata: Metadata = {
  title: "New store — Vendor Dashboard",
};

export default function NewStorePage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-xl font-bold text-foreground">Create a store</h1>
      <p className="mt-1 mb-5 text-sm text-muted">
        Add another storefront under your vendor account. Each store manages
        its own listings, media and contact preferences.
      </p>
      <StoreEditor />
    </div>
  );
}
