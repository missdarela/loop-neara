/**
 * FYND messaging client — all endpoints are JWT-guarded; the sender is
 * always resolved server-side from the token.
 */
import { apiRequest } from "./api";
import { getStoredToken } from "./token-storage";

/** Public-safe user shape returned inside conversation payloads. */
export interface MessageUser {
  id: string;
  username: string | null;
  firstName: string;
  lastName: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface ConversationContext {
  id: string;
  name?: string;
  slug?: string;
  logoUrl?: string | null;
  title?: string;
}

export interface ConversationSummary {
  id: string;
  createdAt: string;
  lastMessageAt: string | null;
  unreadCount: number;
  otherUser: MessageUser | null;
  store: ConversationContext | null;
  listing: ConversationContext | null;
  lastMessage: {
    id: string;
    content: string | null;
    senderId: string;
    createdAt: string;
    deleted: boolean;
  } | null;
}

export interface ConversationDetail {
  id: string;
  createdAt: string;
  lastMessageAt: string | null;
  store: ConversationContext | null;
  listing: ConversationContext | null;
  participants: Array<{
    userId: string;
    joinedAt: string;
    lastReadAt: string | null;
    user: MessageUser;
  }>;
  otherUser: MessageUser | null;
  myLastReadAt: string | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  content: string;
  messageType: string;
  storeId: string | null;
  listingId: string | null;
  createdAt: string;
}

export interface MessagePage {
  messages: ChatMessage[];
  nextCursor: string | null;
}

export interface BlockedUser {
  user: MessageUser;
  blockedAt: string;
}

function auth() {
  return { token: getStoredToken() };
}

/** Start or retrieve the direct conversation with a store's vendor. */
export async function startConversation(input: {
  storeId?: string;
  listingId?: string;
}): Promise<{ conversation: ConversationDetail }> {
  return apiRequest("/messages/conversations", {
    method: "POST",
    body: input,
    ...auth(),
  });
}

export async function listConversations(): Promise<{
  conversations: ConversationSummary[];
}> {
  return apiRequest("/messages/conversations", { ...auth() });
}

export async function getConversation(
  id: string,
): Promise<{ conversation: ConversationDetail }> {
  return apiRequest(`/messages/conversations/${id}`, { ...auth() });
}

export async function listMessages(
  id: string,
  cursor?: string,
): Promise<MessagePage> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const qs = params.toString();
  return apiRequest(
    `/messages/conversations/${id}/messages${qs ? `?${qs}` : ""}`,
    { ...auth() },
  );
}

export async function sendMessage(
  id: string,
  content: string,
  context?: { storeId?: string; listingId?: string },
): Promise<{ message: ChatMessage }> {
  return apiRequest(`/messages/conversations/${id}/messages`, {
    method: "POST",
    body: { content, ...context },
    ...auth(),
  });
}

export async function markConversationRead(
  id: string,
): Promise<{ lastReadAt: string }> {
  return apiRequest(`/messages/conversations/${id}/read`, {
    method: "PATCH",
    ...auth(),
  });
}

export async function reportConversation(
  id: string,
  reason: "SPAM" | "HARASSMENT" | "INAPPROPRIATE" | "COPYRIGHT" | "OTHER",
  description?: string,
): Promise<{ report: { id: string; reason: string; status: string; createdAt: string } }> {
  return apiRequest(`/messages/conversations/${id}/report`, {
    method: "POST",
    body: { reason, description },
    ...auth(),
  });
}

export async function blockUser(userId: string): Promise<unknown> {
  return apiRequest("/messages/blocks", {
    method: "POST",
    body: { userId },
    ...auth(),
  });
}

export async function unblockUser(userId: string): Promise<unknown> {
  return apiRequest(`/messages/blocks/${userId}`, {
    method: "DELETE",
    ...auth(),
  });
}

export async function listBlocks(): Promise<{ blocks: BlockedUser[] }> {
  return apiRequest("/messages/blocks", { ...auth() });
}
