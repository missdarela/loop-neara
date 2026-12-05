"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ChatCircle,
  Storefront,
} from "@phosphor-icons/react";
import {
  listConversations,
  type ConversationSummary,
} from "@/lib/messages-api";
import { usePolling } from "@/lib/use-polling";

function displayName(user: ConversationSummary["otherUser"]): string {
  if (!user) return "Unknown";
  return (
    user.displayName ??
    [user.firstName, user.lastName].filter(Boolean).join(" ") ??
    user.username ??
    "User"
  );
}

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

/**
 * /messages — the authenticated user's conversation inbox.
 * Polls every 15s while the tab is visible.
 */
export function MessagesInbox() {
  const [conversations, setConversations] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { conversations: items } = await listConversations();
      setConversations(items);
      setError(null);
    } catch {
      setError("Couldn't load your messages. Pull to retry.");
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(id);
  }, [refresh]);

  usePolling(refresh, 15_000);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Messages</h1>
          <p className="mt-1 text-sm text-muted">
            Conversations with shops and sellers on FYND.
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {conversations === null && !error ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl bg-surface-muted"
            />
          ))}
        </div>
      ) : conversations && conversations.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-border-strong bg-surface px-6 py-16 text-center">
          <ChatCircle size={40} className="mb-3 text-muted" />
          <p className="text-base font-semibold text-foreground">
            No messages yet
          </p>
          <p className="mt-1 max-w-xs text-sm text-muted">
            Message a shop from any listing or store page and it will show up
            here.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {conversations?.map((conv) => {
            const name = displayName(conv.otherUser);
            const preview = conv.lastMessage
              ? conv.lastMessage.deleted
                ? "Message deleted"
                : conv.lastMessage.content
              : "No messages yet";
            const contextLabel = conv.listing?.title ?? conv.store?.name ?? null;
            return (
              <li key={conv.id}>
                <Link
                  href={`/messages/${conv.id}`}
                  className="flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 transition hover:border-border-strong hover:shadow-sm"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-muted text-muted">
                    {conv.otherUser?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={conv.otherUser.avatarUrl}
                        alt={name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ChatCircle size={22} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {name}
                      </p>
                      <span className="shrink-0 text-xs text-muted">
                        {timeAgo(conv.lastMessageAt ?? conv.createdAt)}
                      </span>
                    </div>
                    {contextLabel && (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
                        <Storefront size={12} />
                        {contextLabel}
                      </p>
                    )}
                    <p
                      className={`mt-0.5 truncate text-sm ${
                        conv.unreadCount > 0
                          ? "font-medium text-foreground"
                          : "text-muted"
                      }`}
                    >
                      {preview}
                    </p>
                  </div>
                  {conv.unreadCount > 0 && (
                    <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground">
                      {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
