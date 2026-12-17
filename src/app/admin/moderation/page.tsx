import type { Metadata } from "next";
import Link from "next/link";
import { ModerationQueue } from "@/components/admin/ModerationQueue";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

export const metadata: Metadata = {
  title: "Moderation — Admin",
};

export default function AdminModerationPage() {
  return (
    <ProtectedRoute>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold text-foreground">
            Trust &amp; safety moderation
          </h1>
          <Link
            href="/admin/categories"
            className="text-sm font-semibold text-accent hover:text-accent-hover"
          >
            Category management →
          </Link>
        </div>
        <p className="mt-1 mb-6 text-sm text-muted">
          Review user reports, record decisions and apply enforcement
          actions. Every action is written to the audit log. Admin access
          is enforced by the backend.
        </p>
        <ModerationQueue />
      </main>
    </ProtectedRoute>
  );
}
