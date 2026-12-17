/**
 * Badge variant render tests — SSR markup via react-dom/server (node
 * environment, no DOM). Covers every variant's distinguishing classes.
 */

import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) =>
    createElement("a", { href, ...rest }, children),
}));

import { NavRail } from "./NavRail";
import { buildNavItems } from "@/lib/nav-items";

function rail(opts: Parameters<typeof buildNavItems>[0]) {
  return renderToStaticMarkup(
    createElement(NavRail, { sections: buildNavItems(opts) }),
  );
}

describe("NavRail", () => {
  it("renders a labelled nav landmark", () => {
    const html = rail({ isAuthenticated: false, pathname: "/" });
    expect(html).toContain('aria-label="Window Shop"');
    expect(html).toContain("<nav");
  });

  it("renders public destinations for anonymous visitors", () => {
    const html = rail({ isAuthenticated: false, pathname: "/" });
    for (const label of [
      "Window Shop",
      "Nearby",
      "Products",
      "Services",
      "Stores",
      "Sell on FYND",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).not.toContain("Saved");
    expect(html).not.toContain("Messages");
    expect(html).not.toContain("Notifications");
    expect(html).not.toContain("Following");
  });

  it("renders account + capability items for authenticated users", () => {
    const html = rail({
      isAuthenticated: true,
      pathname: "/",
      isVendor: true,
      isCreator: true,
      messagesUnread: 3,
      notificationsUnread: 7,
    });
    for (const label of [
      "Following",
      "Saved",
      "Messages",
      "Notifications",
      "Vendor Dashboard",
      "Creator Studio",
    ]) {
      expect(html).toContain(label);
    }
    // Unread badges render as count pills with sr-only text.
    expect(html).toContain(">3</span>");
    expect(html).toContain(">7</span>");
    expect(html).toContain("unread");
  });

  it("marks the active item with aria-current", () => {
    const html = rail({
      isAuthenticated: false,
      activeTab: "stores",
      pathname: "/",
    });
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("bg-accent text-accent-foreground");
  });

  it("hides badges when counts are zero or absent", () => {
    const html = rail({
      isAuthenticated: true,
      pathname: "/",
      messagesUnread: 0,
      notificationsUnread: null,
    });
    expect(html).not.toContain("unread");
  });
});
