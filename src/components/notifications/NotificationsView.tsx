"use client";

/**
 * Notifications inbox — newest-first, cursor-paged. Clicking a row
 * marks it read and navigates to the notification's target (post,
 * listing or creator profile). Rows whose content was deleted render
 * muted and don't navigate.
 */

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Spinner } from "@phosphor-icons/react";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  reactionEmoji,
  type NotificationItem,
} from "@/lib/engagement-api";

function describe(n: NotificationItem): string {
  switch (n.type) {
    case "REACTION":
      return `reacted ${n.reactionType ? reactionEmoji(n.reactionType) : ""} to your ${n.target?.kind === "listing" ? "listing" : "post"}`;
    case "COMMENT":
      return `commented on your ${n.target?.kind === "listing" ? "listing" : "post"}`;
    case "COMMENT_REPLY":
      return "replied to your comment";
    case "COMMENT_LIKE":
      return "liked your comment";
    case "CREATOR_FOLLOW":
      return "started following you";
    case "REVIEW_RECEIVED":
      return "left a review on your store";
    default:
      return "interacted with your content";
  }
}

function timeAgo(iso: string): string {
  const s = Math.max(1, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d}d ago` : new Date(iso).toLocaleDateString();
}

export function NotificationsView() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadFirst = useCallback(async () => {
    setLoading(true);
    try {
      const page = await getNotifications();
      setItems(page.items);
      setNextCursor(page.nextCursor);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Deferred — loadFirst calls setLoading synchronously (see SavedView).
  useEffect(() => {
    queueMicrotask(() => void loadFirst());
  }, [loadFirst]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getNotifications(nextCursor);
      setItems((prev) => [...prev, ...page.items]);
      setNextCursor(page.nextCursor);
    } catch {
      /* retry on next click */
    } finally {
      setLoadingMore(false);
    }
  };

  const open = async (n: NotificationItem) => {
    if (!n.target) return; // deleted content — nothing to navigate to
    if (!n.readAt) {
      setItems((prev) =>
        prev.map((i) =>
          i.id === n.id ? { ...i, readAt: new Date().toISOString() } : i,
        ),
      );
      void markNotificationRead(n.id).catch(() => {});
    }
    router.push(n.target.url);
  };

  const markAll = async () => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((i) => ({ ...i, readAt: i.readAt ?? now })));
    void markAllNotificationsRead().catch(() => {});
  };

  const hasUnread = items.some((i) => !i.readAt);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Notifications</h1>
        {hasUnread && (
          <button
            type="button"
            onClick={() => void markAll()}
            className="text-sm font-semibold text-accent hover:text-accent-hover"
          >
            Mark all as read
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-muted">
          <Spinner size={24} className="animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-20 text-center">
          <Bell size={36} className="text-muted" weight="duotone" />
          <p className="text-sm font-semibold">No notifications yet</p>
          <p className="max-w-xs text-xs text-muted">
            Reactions, comments and new followers will show up here.
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border">
          {items.map((n) => {
            const unread = !n.readAt;
            const dead = n.target === null;
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => void open(n)}
                  disabled={dead}
                  className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                    dead
                      ? "cursor-default opacity-50"
                      : "hover:bg-surface-muted focus-visible:bg-surface-muted"
                  } ${unread && !dead ? "bg-accent-soft/40" : ""}`}
                >
                  {n.actor.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={n.actor.avatarUrl}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-bold text-muted">
                      {n.actor.displayName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">
                      <span className="font-semibold">
                        {n.actor.username
                          ? `@${n.actor.username}`
                          : n.actor.displayName}
                      </span>{" "}
                      {describe(n)}
                    </span>
                    <span className="block text-xs text-muted">
                      {dead
                        ? "This content is no longer available"
                        : timeAgo(n.createdAt)}
                    </span>
                  </span>
                  {unread && (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-accent"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {nextCursor && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mt-4 w-full rounded-xl border border-border py-2.5 text-sm font-semibold text-muted transition-colors hover:text-foreground disabled:opacity-60"
        >
          {loadingMore ? "Loading…" : "Load more"}
        </button>
      )}
    </div>
  );
}
