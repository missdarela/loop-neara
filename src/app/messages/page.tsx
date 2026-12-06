import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { MessagesInbox } from "@/components/messages/MessagesInbox";

export const metadata: Metadata = {
  title: "Messages — FYND",
};

export default function MessagesPage() {
  return (
    <ProtectedRoute>
      <main className="flex-1">
        <MessagesInbox />
      </main>
    </ProtectedRoute>
  );
}
