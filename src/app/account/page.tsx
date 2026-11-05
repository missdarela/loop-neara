import type { Metadata } from "next";
import { AccountPanel } from "@/components/auth/AccountPanel";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";

export const metadata: Metadata = {
  title: "Account",
};

export default function AccountPage() {
  return (
    <ProtectedRoute>
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <AccountPanel />
      </main>
    </ProtectedRoute>
  );
}
