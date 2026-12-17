/**
 * NavRailContainer wiring tests — SSR markup. Effects do not run under
 * renderToStaticMarkup, so capability/badge fetches stay unresolved
 * (null) and the assertions cover auth-driven item visibility and
 * active-state mapping, which are the container's own logic.
 * Capability resolution rules themselves are covered by nav-items tests.
 */

import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const authState = { status: "unauthenticated" as string };

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("@/components/auth/AuthContext", () => ({
  useAuth: () => authState,
}));
vi.mock("@/lib/creators-api", () => ({
  getMyCreatorProfile: vi.fn(),
}));
vi.mock("@/lib/vendors", () => ({ getMyVendor: vi.fn() }));
vi.mock("@/lib/token-storage", () => ({ getStoredToken: () => null }));
vi.mock("@/lib/engagement-api", () => ({ getUnreadCount: vi.fn() }));
vi.mock("@/lib/messages-api", () => ({ listConversations: vi.fn() }));
vi.mock("@/lib/use-polling", () => ({ usePolling: () => {} }));

import { NavRailContainer } from "./NavRailContainer";

function rail(activeTab: "foryou" | "products" | "stores" = "foryou") {
  authState.status = "unauthenticated";
  return renderToStaticMarkup(
    createElement(NavRailContainer, { activeTab }),
  );
}

describe("NavRailContainer", () => {
  it("renders only public destinations for anonymous visitors", () => {
    const html = rail();
    for (const label of ["Window Shop", "Nearby", "Products", "Services", "Stores", "Sell on FYND"]) {
      expect(html).toContain(label);
    }
    for (const label of ["Following", "Saved", "Messages", "Notifications", "Vendor Dashboard", "Creator Tools"]) {
      expect(html).not.toContain(label);
    }
  });

  it("adds authenticated destinations when signed in", () => {
    authState.status = "authenticated";
    const html = renderToStaticMarkup(
      createElement(NavRailContainer, { activeTab: "foryou" }),
    );
    for (const label of ["Following", "Saved", "Messages", "Notifications"]) {
      expect(html).toContain(label);
    }
    // Capabilities unresolved under SSR → gated items stay hidden.
    expect(html).not.toContain("Vendor Dashboard");
    expect(html).not.toContain("Creator Tools");
  });

  it("marks the active feed tab with aria-current", () => {
    const html = rail("products");
    expect(html).toMatch(/aria-current="page"[^>]*>[\s\S]*?Products|Products[\s\S]*?aria-current="page"/);
  });
});
