import type { Metadata } from "next";
import { CategoriesAdmin } from "@/components/admin/CategoriesAdmin";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

export const metadata: Metadata = {
  title: "Categories — Admin",
};

export default function AdminCategoriesPage() {
  return (
    <ProtectedRoute>
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold text-foreground">Category management</h1>
          <a
            href="/admin/moderation"
            className="text-sm font-semibold text-accent hover:text-accent-hover"
          >
            Moderation →
          </a>
        </div>
        <p className="mt-1 mb-6 text-sm text-muted">
          Canonical taxonomy administration. Changes apply to pickers, search
          and browsing immediately; deprecated categories remain readable for
          historical listings.
        </p>
        <CategoriesAdmin />
      </main>
    </ProtectedRoute>
  );
}
