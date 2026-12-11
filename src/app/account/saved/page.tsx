import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { SavedView } from "@/components/account/SavedView";

export const metadata: Metadata = {
  title: "Saved — FYND",
};

export default function SavedPage() {
  return (
    <ProtectedRoute>
      <main className="flex-1">
        <SavedView />
      </main>
    </ProtectedRoute>
  );
}
