"use client";

/**
 * Desktop navigation rail container (Phase 1A) — wires the presentational
 * NavRail to real account state:
 *
 * - auth status via useAuth (anonymous → public destinations only),
 * - vendor/creator capabilities resolved lazily on mount for signed-in
 *   users, using the same not-404 rule as SiteMenu (a flaky request
 *   shows the item rather than hiding real access; the target route
 *   guards itself),
 * - unread badges from real endpoints: notifications via
 *   GET /engagement/unread-count (same as NotificationBell) and
 *   messages by summing per-conversation unreadCount from
 *   GET /messages/conversations — there is no dedicated total endpoint
 *   yet, so this is the smallest real-data source (see Phase 1 report).
 *
 * Active state: feed tabs come from the `activeTab` prop; route items
 * match the current pathname.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthContext";
import { getMyCreatorProfile } from "@/lib/creators-api";
import { getMyVendor } from "@/lib/vendors";
import { getStoredToken } from "@/lib/token-storage";
import { getUnreadCount } from "@/lib/engagement-api";
import { listConversations } from "@/lib/messages-api";
import { usePolling } from "@/lib/use-polling";
import { buildNavItems } from "@/lib/nav-items";
import type { FeedTab } from "@/lib/feed-tabs";
import { NavRail } from "./NavRail";

const BADGE_POLL_MS = 60_000;

export function NavRailContainer({ activeTab }: { activeTab: FeedTab }) {
  const { status } = useAuth();
  const pathname = usePathname();
  const isAuthed = status === "authenticated";

  const [isVendor, setIsVendor] = useState<boolean | null>(null);
  const [isCreator, setIsCreator] = useState<boolean | null>(null);
  const [messagesUnread, setMessagesUnread] = useState<number | null>(null);
  const [notificationsUnread, setNotificationsUnread] = useState<number | null>(
    null,
  );

  // Capability checks — authenticated users only, once per session of
  // the rail. Same not-404 rule as SiteMenu.
  useEffect(() => {
    if (!isAuthed) {
      // Deferred — synchronous setState in an effect body is flagged by
      // react-hooks/set-state-in-effect; a microtask keeps the reset
      // off the cascading-render path.
      queueMicrotask(() => {
        setIsVendor(null);
        setIsCreator(null);
        setMessagesUnread(null);
        setNotificationsUnread(null);
      });
      return;
    }
    const token = getStoredToken();
    if (!token) return;
    let cancelled = false;
    const not404 = (e: unknown) =>
      !(e instanceof ApiError && e.status === 404);
    getMyVendor(token)
      .then(() => {
        if (!cancelled) setIsVendor(true);
      })
      .catch((e) => {
        if (!cancelled) setIsVendor(not404(e));
      });
    getMyCreatorProfile()
      .then(() => {
        if (!cancelled) setIsCreator(true);
      })
      .catch((e) => {
        if (!cancelled) setIsCreator(not404(e));
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthed]);

  // Unread badges — real endpoints only. Both stay null on failure so
  // no badge renders rather than a wrong one. Fires once on auth and
  // then polls; usePolling itself only ticks on the interval.
  const refreshBadges = useCallback(() => {
    if (!isAuthed) return;
    getUnreadCount()
      .then((r) => setNotificationsUnread(r.unread))
      .catch(() => {});
    listConversations()
      .then((r) =>
        setMessagesUnread(
          r.conversations.reduce((sum, c) => sum + c.unreadCount, 0),
        ),
      )
      .catch(() => {});
  }, [isAuthed]);

  useEffect(() => {
    refreshBadges();
  }, [refreshBadges]);

  usePolling(refreshBadges, BADGE_POLL_MS, isAuthed);

  const sections = buildNavItems({
    activeTab,
    pathname,
    isAuthenticated: isAuthed,
    isVendor,
    isCreator,
    messagesUnread,
    notificationsUnread,
  });

  // Bottom promo card — real destinations only. Anonymous shoppers get
  // the join CTA (the global AnonBanner is gated off at ≥lg on this
  // route, so the rail carries the signup entry instead); signed-in
  // users get the seller pitch, matching the reference's business card.
  const promo = isAuthed ? (
    <Link
      href="/sell"
      className="block rounded-xl border border-border bg-surface-muted p-3 transition-colors hover:border-border-strong"
    >
      <p className="text-sm font-semibold text-foreground">Sell on FYND</p>
      <p className="mt-0.5 text-xs text-muted">
        Reach shoppers near you with video listings.
      </p>
      <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent">
        Start selling <ArrowRight size={12} weight="bold" />
      </span>
    </Link>
  ) : (
    <div className="rounded-xl border border-border bg-surface-muted p-3">
      <p className="text-sm font-semibold text-foreground">Join FYND</p>
      <p className="mt-0.5 text-xs text-muted">
        Like, save and sell locally.
      </p>
      <div className="mt-2.5 flex items-center gap-2">
        <Link
          href="/register"
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
        >
          Sign up
        </Link>
        <Link
          href="/login"
          className="text-xs font-semibold text-foreground hover:text-accent"
        >
          Log in
        </Link>
      </div>
    </div>
  );

  return <NavRail sections={sections} promo={promo} />;
}
