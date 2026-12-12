import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { AccountReviewsView } from "@/components/account/AccountReviewsView";

export const metadata: Metadata = {
  title: "Your reviews — FYND",
};

export default function AccountReviewsPage() {
  return (
    <ProtectedRoute>
      <main className="flex-1">
        <AccountReviewsView />
      </main>
    </ProtectedRoute>
  );
}
