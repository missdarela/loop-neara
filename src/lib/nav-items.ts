/**
 * Navigation-rail model — pure builder shared by the Window Shop rail
 * scaffold and covered by unit tests. No React, no fetching: callers
 * resolve auth state and capabilities, this maps them to sections.
 *
 * Access rules (approved):
 *  - Public destinations render for everyone.
 *  - Saved / Messages / Notifications require authentication.
 *  - Following requires authentication (the feed itself is token-only).
 *  - Vendor Dashboard requires the vendor capability; Creator Studio
 *    requires the creator capability. Unknown capability (null) hides the
 *    item — the rail never renders a dead link.
 *  - "Sell on FYND" matches SiteMenu: visible to everyone (the route
 *    onboards non-vendors).
 */

import {
  BookmarkSimple,
  Bell,
  ChatCircle,
  Compass,
  FilmSlate,
  FlagBanner,
  Handshake,
  SquaresFour,
  Storefront,
  Tag,
  Users,
  type Icon,
} from "@phosphor-icons/react";
import type { FeedTab } from "./feed-tabs";

export interface NavItem {
  /** Stable key for tests/analytics. */
  key: string;
  label: string;
  href: string;
  icon: Icon;
  /** Feed tab this item activates (deep link), when applicable. */
  tab?: FeedTab;
  /** Unread badge count — null/undefined renders no badge. */
  badge?: number | null;
  /** True when this item matches the current location. */
  active: boolean;
}

export interface NavSection {
  id: string;
  label?: string;
  items: NavItem[];
}

export interface NavItemsOptions {
  /** Current feed tab when on the Window Shop page; null elsewhere. */
  activeTab?: FeedTab | null;
  /** Current pathname for non-feed route matching. */
  pathname?: string | null;
  isAuthenticated: boolean;
  /** null = capability unknown → item hidden (no dead links). */
  isVendor?: boolean | null;
  isCreator?: boolean | null;
  messagesUnread?: number | null;
  notificationsUnread?: number | null;
}

function feedItem(
  key: string,
  label: string,
  tab: FeedTab,
  icon: Icon,
  opts: NavItemsOptions,
): NavItem {
  // Active state comes from feed tab state on the Window Shop page.
  // Off-feed (activeTab null) the Window Shop root "/" still counts as
  // active for foryou — other tabs are deep links, not locations.
  const active =
    opts.activeTab != null
      ? opts.activeTab === tab
      : tab === "foryou" && (opts.pathname ?? "/") === "/";
  return {
    key,
    label,
    href: tab === "foryou" ? "/" : `/?tab=${tab}`,
    icon,
    tab,
    active,
  };
}

function routeItem(
  key: string,
  label: string,
  href: string,
  icon: Icon,
  opts: NavItemsOptions,
  badge?: number | null,
): NavItem {
  return {
    key,
    label,
    href,
    icon,
    badge,
    active: (opts.pathname ?? "") === href,
  };
}

export function buildNavItems(opts: NavItemsOptions): NavSection[] {
  const discover: NavItem[] = [
    feedItem("window-shop", "Window Shop", "foryou", SquaresFour, opts),
    feedItem("nearby", "Nearby", "nearby", Compass, opts),
    feedItem("products", "Products", "products", Tag, opts),
    feedItem("services", "Services", "services", Handshake, opts),
    feedItem("stores", "Stores", "stores", Storefront, opts),
  ];
  // Following sits with discovery but is auth-only (token-required feed).
  const following = feedItem(
    "following",
    "Following",
    "following",
    Users,
    opts,
  );
  const discoverItems = opts.isAuthenticated
    ? [discover[0], discover[1], following, ...discover.slice(2)]
    : discover;

  const sections: NavSection[] = [
    { id: "discover", items: discoverItems },
  ];

  if (opts.isAuthenticated) {
    sections.push({
      id: "account",
      label: "Account",
      items: [
        routeItem("saved", "Saved", "/account/saved", BookmarkSimple, opts),
        routeItem("messages", "Messages", "/messages", ChatCircle, opts, opts.messagesUnread),
        routeItem(
          "notifications",
          "Notifications",
          "/notifications",
          Bell,
          opts,
          opts.notificationsUnread,
        ),
      ],
    });
  }

  const sellItems: NavItem[] = [
    routeItem("sell", "Sell on FYND", "/sell", FlagBanner, opts),
  ];
  if (opts.isVendor === true) {
    sellItems.push(
      routeItem(
        "vendor-dashboard",
        "Vendor Dashboard",
        "/dashboard",
        Storefront,
        opts,
      ),
    );
  }
  if (opts.isCreator === true) {
    sellItems.push(
      routeItem(
        "creator-studio",
        "Creator Studio",
        "/creator",
        FilmSlate,
        opts,
      ),
    );
  }
  sections.push({ id: "sell", label: "Sell & create", items: sellItems });

  return sections;
}
