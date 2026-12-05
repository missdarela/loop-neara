import type { Metadata } from "next";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ConversationView } from "@/components/messages/ConversationView";

export const metadata: Metadata = {
  title: "Conversation — LOOP NEARA",
};

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  return (
    <ProtectedRoute>
      <main className="flex flex-1 flex-col">
        <ConversationView conversationId={conversationId} />
      </main>
    </ProtectedRoute>
  );
}
