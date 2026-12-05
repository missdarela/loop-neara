import type { Metadata } from "next";
import { Suspense } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { NewConversation } from "@/components/messages/NewConversation";

export const metadata: Metadata = {
  title: "New message — LOOP NEARA",
};

export default function NewConversationPage() {
  return (
    <ProtectedRoute>
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <Suspense
          fallback={
            <div className="h-24 w-64 animate-pulse rounded-2xl bg-surface-muted" />
          }
        >
          <NewConversation />
        </Suspense>
      </main>
    </ProtectedRoute>
  );
}
