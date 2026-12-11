import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { NotificationsView } from "@/components/notifications/NotificationsView";

export const metadata: Metadata = {
  title: "Notifications — FYND",
};

export default function NotificationsPage() {
  return (
    <ProtectedRoute>
      <main className="flex-1">
        <NotificationsView />
      </main>
    </ProtectedRoute>
  );
}
