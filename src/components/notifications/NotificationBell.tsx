"use client";

/**
 * Header notification bell — authenticated users only. Polls the
 * unread count every 30s (existing usePolling hook handles tab-hidden
 * pauses and in-flight dedupe) and links to /notifications.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "@phosphor-icons/react";
import { useAuth } from "@/components/auth/AuthContext";
import { getUnreadCount } from "@/lib/engagement-api";
import { usePolling } from "@/lib/use-polling";

export function NotificationBell() {
  const { status } = useAuth();
  const [unread, setUnread] = useState(0);

  usePolling(
    () => getUnreadCount().then((r) => setUnread(r.unread)),
    30_000,
    status === "authenticated",
  );

  // Prime immediately on sign-in rather than waiting for the first tick.
  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    getUnreadCount()
      .then((r) => {
        if (!cancelled) setUnread(r.unread);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [status]);

  if (status !== "authenticated") return null;

  return (
    <Link
      href="/notifications"
      aria-label={
        unread > 0 ? `Notifications — ${unread} unread` : "Notifications"
      }
      className="relative flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-surface-muted text-foreground transition-colors hover:border-border-strong hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <Bell size={18} weight={unread > 0 ? "fill" : "bold"} aria-hidden="true" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
