import type { Metadata } from "next";
import { MessagesInbox } from "@/components/messages/MessagesInbox";

export const metadata: Metadata = {
  title: "Messages — Vendor Dashboard",
};

/**
 * Vendor messages reuse the exact same account-based inbox as the
 * shopper experience — one conversation list per user, never per store.
 */
export default function DashboardMessagesPage() {
  return <MessagesInbox />;
}
